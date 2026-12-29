import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { auditToken } from "@/lib/security/token-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_USD = 5000;
const CHAINS = new Set(["solana","sui","base","ethereum","bsc","polygon","arbitrum","optimism","avalanche"]);
type DexPair = {
  chainId?: string; pairAddress?: string; url?: string; priceUsd?: string; priceNative?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { symbol?: string };
  liquidity?: { usd?: number };
};
async function latestPair(chainId: string, tokenAddress: string, pairAddress?: string) {
  const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(tokenAddress)}`, { cache:"no-store", signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Não foi possível atualizar a cotação no DEX Screener.");
  const data = await response.json() as { pairs?: DexPair[] };
  const pairs = (data.pairs ?? []).filter(p => p.chainId?.toLowerCase()===chainId.toLowerCase() && p.baseToken?.address?.toLowerCase()===tokenAddress.toLowerCase() && Number(p.priceUsd)>0);
  const chosen = (pairAddress ? pairs.find(p=>p.pairAddress?.toLowerCase()===pairAddress.toLowerCase()) : undefined) ?? pairs.sort((a,b)=>(b.liquidity?.usd??0)-(a.liquidity?.usd??0))[0];
  if (!chosen) throw new Error("Par não encontrado ou sem cotação válida para esse token/rede.");
  return chosen;
}
export async function GET() {
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) return NextResponse.json({error:"Autenticação necessária."},{status:401});
  const {data: trades,error} = await supabase.from("paper_trades").select("*").order("opened_at",{ascending:false}).limit(100);
  if (error) return NextResponse.json({error:error.message},{status:500});
  const rows = trades ?? [];
  const open = rows.filter(t=>t.status==="open");
  const prices = new Map<string,number>();
  await Promise.all(open.map(async t=>{
    const key = `${t.chain_id}:${t.token_address}`;
    if(prices.has(key)) return;
    try { const p=await latestPair(t.chain_id,t.token_address,t.pair_address??undefined); const price=Number(p.priceUsd); if(Number.isFinite(price)&&price>0) prices.set(key,price); } catch {}
  }));
  const refreshed = await Promise.all(rows.map(async t=>{
    const price=prices.get(`${t.chain_id}:${t.token_address}`);
    if(t.status==="open" && price) {
      const metadata = (t.metadata ?? {}) as Record<string, unknown>;
      const risk = (metadata.aiTrader ?? {}) as { stopLossPct?: number; takeProfitPct?: number; maxDurationHours?: number };
      const changePct = (price / Number(t.entry_price_usd) - 1) * 100;
      const ageHours = (Date.now() - new Date(t.opened_at).getTime()) / 3600000;
      const exitReason = typeof risk.stopLossPct === "number" && changePct <= -risk.stopLossPct
        ? "STOP_LOSS"
        : typeof risk.takeProfitPct === "number" && changePct >= risk.takeProfitPct
          ? "TAKE_PROFIT"
          : typeof risk.maxDurationHours === "number" && ageHours >= risk.maxDurationHours
            ? "MAX_DURATION" : null;
      const pnl = Number(t.quantity) * price - Number(t.invested_amount_usd);
      const updatePayload = exitReason
        ? {status:"closed",current_price_usd:price,realized_pnl_usd:pnl,closed_at:new Date().toISOString(),last_price_at:new Date().toISOString(),updated_at:new Date().toISOString(),metadata:{...metadata,aiTrader:{...risk,exitReason,closedAutomatically:true}}}
        : {current_price_usd:price,last_price_at:new Date().toISOString(),updated_at:new Date().toISOString()};
      const {data:updated}=await supabase.from("paper_trades").update(updatePayload).eq("id",t.id).eq("status","open").select("*").maybeSingle();
      if(updated) t=updated;
      else t.current_price_usd=price;
    }
    const current = t.status==="closed" ? Number(t.current_price_usd??t.entry_price_usd) : Number(price??t.current_price_usd??t.entry_price_usd);
    const pnl = t.status==="closed" ? Number(t.realized_pnl_usd??0) : Number(t.quantity)*current-Number(t.invested_amount_usd);
    const pnlPct = Number(t.invested_amount_usd)>0 ? pnl/Number(t.invested_amount_usd)*100 : 0;
    return {...t, current_price_usd:current, unrealized_pnl_usd:t.status==="open"?pnl:null, pnl_usd:pnl, pnl_percent:pnlPct};
  }));
  return NextResponse.json({trades:refreshed,updatedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest) {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return NextResponse.json({error:"Autenticação necessária."},{status:401});
  if(user.app_metadata?.role!=="admin" || user.app_metadata?.must_change_password===true) return NextResponse.json({error:"Sessão administrativa necessária."},{status:403});
  let body:{chainId?:string;tokenAddress?:string;pairAddress?:string;amountUsd?:number;stopLossPct?:number;takeProfitPct?:number;maxDurationHours?:number;approvalToken?:string};
  try{body=await request.json() as typeof body;}catch{return NextResponse.json({error:"JSON inválido."},{status:400});}
  const chainId=String(body.chainId??"").toLowerCase();
  const tokenAddress=String(body.tokenAddress??"").trim();
  const amountUsd=Number(body.amountUsd);
  const stopLossPct=Number(body.stopLossPct), takeProfitPct=Number(body.takeProfitPct), maxDurationHours=Number(body.maxDurationHours);
  if(!CHAINS.has(chainId)||!tokenAddress||tokenAddress.length>128||!Number.isFinite(amountUsd)||amountUsd<1||amountUsd>MAX_USD)
    return NextResponse.json({error:"Rede, token ou montante inválido. Limite: US$ 1 a US$ 5.000."},{status:400});
  if(!Number.isFinite(stopLossPct)||stopLossPct<1||stopLossPct>50||!Number.isFinite(takeProfitPct)||takeProfitPct<1||takeProfitPct>100||!Number.isFinite(maxDurationHours)||maxDurationHours<1||maxDurationHours>168)
    return NextResponse.json({error:"Defina stop-loss entre 1% e 50%, meta de lucro entre 1% e 100% e duração entre 1 e 168 horas."},{status:400});
  try {
    const secret=process.env.SUPABASE_SECRET_KEY;
    const [payload,signature,...extra]=String(body.approvalToken??"").split(".");
    if(!secret||!payload||!signature||extra.length) throw new Error("missing");
    const expected=createHmac("sha256",secret).update(payload).digest();
    const supplied=Buffer.from(signature,"base64url");
    if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)) throw new Error("signature");
    const approval=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")) as {userId:string;chainId:string;tokenAddress:string;pairAddress:string;amountUsd:number;exp:number};
    if(approval.userId!==user.id||approval.chainId!==chainId||approval.tokenAddress.toLowerCase()!==tokenAddress.toLowerCase()||String(approval.pairAddress).toLowerCase()!==String(body.pairAddress??"").toLowerCase()||approval.amountUsd!==amountUsd||!Number.isFinite(approval.exp)||approval.exp<Date.now()) throw new Error("expired");
  } catch {
    return NextResponse.json({error:"A aprovação da IA não é válida ou expirou. Execute uma nova análise com consenso GLM + Nemotron."},{status:403});
  }
  try{
    const pair=await latestPair(chainId,tokenAddress,body.pairAddress);
    const audit=await auditToken({chainId,tokenAddress,pairAddress:body.pairAddress});
    if(audit.status!=="approved") return NextResponse.json({error:"Operação bloqueada pela auditoria de segurança. Consulte o relatório antes de continuar.",audit},{status:400});
    const price=Number(pair.priceUsd), nativePrice=Number(pair.priceNative);
    const liquidity=Number(pair.liquidity?.usd??0);
    const quoteSymbol=String(pair.quoteToken?.symbol??"USD").toUpperCase();
    const isStableQuote=["USDC","USDT","DAI","USDE","USD"].includes(quoteSymbol);
    if(!Number.isFinite(price)||price<=0||liquidity<25000) return NextResponse.json({error:"A posição não foi aberta: preço inválido ou liquidez abaixo de US$ 25 mil."},{status:400});
    if(!isStableQuote&&(!Number.isFinite(nativePrice)||nativePrice<=0)) return NextResponse.json({error:"Não foi possível converter com segurança o valor da moeda de cotação para USD."},{status:400});
    const quantity=amountUsd/price;
    const quotePriceUsd=isStableQuote?1:price/nativePrice;
    const quoteAmount=amountUsd/quotePriceUsd;
    const {data,error}=await supabase.from("paper_trades").insert({
      user_id:user.id,symbol:String(pair.baseToken?.symbol??"TOKEN").slice(0,30),token_name:String(pair.baseToken?.name??"").slice(0,100),
      chain_id:chainId,token_address:tokenAddress,pair_address:pair.pairAddress??null,quote_symbol:String(pair.quoteToken?.symbol??"USD").slice(0,20),
      entry_price_usd:price,quantity,invested_amount_usd:amountUsd,invested_amount_quote:quoteAmount,quote_price_usd:quotePriceUsd,
      current_price_usd:price,status:"open",strategy:"NVIDIA AI managed paper trade",metadata:{source:"DEX Screener",pairUrl:pair.url??null,liquidityUsd:liquidity,securityAudit:audit,aiTrader:{enabled:true,mode:"paper",stopLossPct,takeProfitPct,maxDurationHours,exitReason:null,openedBy:"user-confirmed-ai-consensus"}},
      last_price_at:new Date().toISOString()
    }).select("*").single();
    if(error) return NextResponse.json({error:error.message},{status:500});
    return NextResponse.json({trade:data,message:"Posição simulada aberta."},{status:201});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Falha ao abrir posição simulada."},{status:502});}
}
