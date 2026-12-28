import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime="nodejs";
type Pair={chainId?:string;pairAddress?:string;priceUsd?:string;baseToken?:{address?:string};liquidity?:{usd?:number}};
export async function PATCH(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Autenticação necessária."},{status:401});
  const {data:trade,error}=await supabase.from("paper_trades").select("*").eq("id",id).eq("status","open").single();
  if(error||!trade)return NextResponse.json({error:"Posição aberta não encontrada."},{status:404});
  try{
    const response=await fetch(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(trade.token_address)}`,{cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error("Cotação indisponível para encerrar a posição.");
    const data=await response.json() as {pairs?:Pair[]};
    const pair=(data.pairs??[]).filter(p=>p.chainId?.toLowerCase()===trade.chain_id&&p.baseToken?.address?.toLowerCase()===trade.token_address.toLowerCase()).find(p=>p.pairAddress?.toLowerCase()===String(trade.pair_address??"").toLowerCase())??(data.pairs??[]).find(p=>p.chainId?.toLowerCase()===trade.chain_id&&p.baseToken?.address?.toLowerCase()===trade.token_address.toLowerCase());
    const price=Number(pair?.priceUsd);
    if(!Number.isFinite(price)||price<=0)throw new Error("Não há preço válido para encerrar esta posição.");
    const pnl=Number(trade.quantity)*price-Number(trade.invested_amount_usd);
    const {data:closed,error:saveError}=await supabase.from("paper_trades").update({status:"closed",current_price_usd:price,realized_pnl_usd:pnl,closed_at:new Date().toISOString(),last_price_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",user.id).eq("status","open").select("*").single();
    if(saveError)throw saveError;
    return NextResponse.json({trade:closed,message:"Posição simulada encerrada."});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Falha ao encerrar posição."},{status:502});}
}
