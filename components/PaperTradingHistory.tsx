"use client";
import { useCallback,useEffect,useMemo,useState } from "react";
import { Activity,Clock3,RefreshCw,TrendingDown,TrendingUp,Wallet,XCircle } from "lucide-react";
type Trade={
 id:string;symbol:string;token_name?:string;chain_id:string;quote_symbol:string;entry_price_usd:number|string;current_price_usd:number|string;
 quantity:number|string;invested_amount_usd:number|string;invested_amount_quote:number|string;status:"open"|"closed"|"cancelled";
 opened_at:string;closed_at?:string|null;unrealized_pnl_usd?:number|null;pnl_usd:number;pnl_percent:number;
};
type Payload={trades?:Trade[];error?:string;updatedAt?:string};
const usd=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const qty=(n:number)=>new Intl.NumberFormat("pt-BR",{maximumFractionDigits:8}).format(n);
const date=(s?:string|null)=>s?new Date(s).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"—";
export default function PaperTradingHistory(){
 const [trades,setTrades]=useState<Trade[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [busy,setBusy]=useState("");
 const load=useCallback(async()=>{setLoading(true);setError("");try{const r=await fetch("/api/paper-trades",{cache:"no-store"});const d=await r.json() as Payload;if(!r.ok)throw new Error(d.error??"Não foi possível carregar o histórico.");setTrades(d.trades??[]);}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar histórico.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),60000);const onUpdate=()=>void load();window.addEventListener("paper-trades-updated",onUpdate);return()=>{window.clearInterval(timer);window.removeEventListener("paper-trades-updated",onUpdate);};},[load]);
 const close=async(id:string)=>{if(!window.confirm("Deseja encerrar esta posição simulada pelo preço de mercado atual?"))return;setBusy(id);setError("");try{const r=await fetch("/api/paper-trades/"+id,{method:"PATCH"});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error??"Não foi possível encerrar.");await load();}catch(e){setError(e instanceof Error?e.message:"Falha ao encerrar posição.");}finally{setBusy("");}};
 const open=useMemo(()=>trades.filter(t=>t.status==="open"),[trades]);
 const closed=useMemo(()=>trades.filter(t=>t.status==="closed"),[trades]);
 const invested=open.reduce((s,t)=>s+Number(t.invested_amount_usd),0);
 const floating=open.reduce((s,t)=>s+Number(t.unrealized_pnl_usd??0),0);
 const realized=closed.reduce((s,t)=>s+Number(t.pnl_usd??0),0);
 return <section className="mb-6 overflow-hidden rounded-2xl border border-[#202b3c] bg-[#101622]/90">
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202b3c] px-5 py-4"><div><div className="flex items-center gap-2"><Activity size={18} className="text-emerald-300"/><h2 className="font-semibold">Histórico de negociações</h2><span className="rounded-full bg-sky-400/10 px-2 py-1 text-[10px] text-sky-200">PAPER TRADING</span></div><p className="mt-1 text-xs text-slate-400">Posições abertas, encerradas e resultado atualizado por cotação pública.</p></div><button onClick={()=>void load()} disabled={loading} className="flex items-center gap-2 rounded-lg border border-[#29364a] px-3 py-2 text-xs text-slate-300 disabled:opacity-50"><RefreshCw size={14} className={loading?"animate-spin":""}/> Atualizar</button></div>
  <div className="grid gap-3 border-b border-[#202b3c] p-4 sm:grid-cols-2 xl:grid-cols-4">
   <Metric label="Posições abertas" value={String(open.length)} detail="Em andamento"/>
   <Metric label="Capital investido" value={usd(invested)} detail="Soma das posições abertas"/>
   <Metric label="Lucro / perda flutuante" value={usd(floating)} detail="Nas posições abertas" pnl={floating}/>
   <Metric label="Resultado realizado" value={usd(realized)} detail="Posições encerradas" pnl={realized}/>
  </div>
  {error&&<p className="m-4 rounded-lg border border-rose-400/20 p-3 text-sm text-rose-200">{error}</p>}
  <div className="border-b border-[#202b3c] px-5 py-3"><h3 className="text-sm font-semibold text-emerald-200">Posições abertas ({open.length})</h3></div>
  <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-xs"><thead className="bg-white/[0.02] text-slate-400"><tr>{["Ativo / rede","Montante (moeda)","Preço de entrada","Preço atual","Quantidade","Montante USD","Lucro / perda","Abertura","Ação"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y divide-[#202b3c]">
   {open.map(t=><TradeRow key={t.id} trade={t} onClose={close} busy={busy===t.id}/>)}
   {!loading&&open.length===0&&<tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">Nenhuma posição aberta. Quando você abrir uma operação simulada pelo radar de IA, ela aparecerá aqui.</td></tr>}
  </tbody></table></div>
  <div className="border-y border-[#202b3c] px-5 py-3"><h3 className="text-sm font-semibold text-slate-200">Operações encerradas ({closed.length})</h3></div>
  <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-xs"><thead className="bg-white/[0.02] text-slate-400"><tr>{["Ativo / rede","Valor comprado","Valor em USD","Preço de entrada","Preço de saída","Resultado","Variação","Abertura","Encerramento"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y divide-[#202b3c]">
   {closed.map(t=><tr key={t.id}><td className="px-4 py-3"><b className="text-slate-100">{t.symbol}</b><div className="mt-1 text-slate-500">{t.chain_id}</div></td><td className="px-4 py-3 font-mono">{qty(Number(t.invested_amount_quote))} {t.quote_symbol}</td><td className="px-4 py-3 font-mono">{usd(Number(t.invested_amount_usd))}</td><td className="px-4 py-3 font-mono">{usd(Number(t.entry_price_usd))}</td><td className="px-4 py-3 font-mono">{usd(Number(t.current_price_usd))}</td><td className={`px-4 py-3 font-semibold ${t.pnl_usd>=0?"text-emerald-300":"text-rose-300"}`}>{usd(t.pnl_usd)}</td><td className={`px-4 py-3 ${t.pnl_percent>=0?"text-emerald-300":"text-rose-300"}`}>{t.pnl_percent>=0?"+":""}{t.pnl_percent.toFixed(2)}%</td><td className="px-4 py-3 text-slate-400">{date(t.opened_at)}</td><td className="px-4 py-3 text-slate-400">{date(t.closed_at)}</td></tr>)}
   {!loading&&closed.length===0&&<tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">Ainda não há operações encerradas.</td></tr>}
  </tbody></table></div>
  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11px] text-slate-500"><span className="flex items-center gap-1"><Clock3 size={12}/> Cotações consultadas a cada 60 segundos.</span><span>Resultados estimados, sem taxas, slippage ou custos de rede.</span></div>
 </section>;
}
function Metric({label,value,detail,pnl}:{label:string;value:string;detail:string;pnl?:number}){return <div className="rounded-xl border border-[#263247] bg-[#0b111b] p-3"><p className="text-[11px] text-slate-400">{label}</p><p className={`mt-2 text-xl font-semibold ${pnl==null?"text-white":pnl>=0?"text-emerald-300":"text-rose-300"}`}>{value}</p><p className="mt-1 text-[10px] text-slate-500">{detail}</p></div>}
function TradeRow({trade:t,onClose,busy}:{trade:Trade;onClose:(id:string)=>void;busy:boolean}){
 const pnl=Number(t.unrealized_pnl_usd??0);
 return <tr className="hover:bg-white/[0.02]"><td className="px-4 py-3"><b className="text-slate-100">{t.symbol}</b><div className="mt-1 text-slate-500">{t.chain_id}</div></td><td className="px-4 py-3 font-mono">{qty(Number(t.invested_amount_quote))} {t.quote_symbol}</td><td className="px-4 py-3 font-mono">{usd(Number(t.entry_price_usd))}</td><td className="px-4 py-3 font-mono">{usd(Number(t.current_price_usd))}</td><td className="px-4 py-3 font-mono">{qty(Number(t.quantity))} {t.symbol}</td><td className="px-4 py-3 font-mono font-semibold">{usd(Number(t.invested_amount_usd))}</td><td className={`px-4 py-3 font-semibold ${pnl>=0?"text-emerald-300":"text-rose-300"}`}>{pnl>=0?"+":""}{usd(pnl)}<div className="text-[10px]">{t.pnl_percent>=0?"+":""}{Number(t.pnl_percent).toFixed(2)}%</div></td><td className="px-4 py-3 text-slate-400">{date(t.opened_at)}</td><td className="px-4 py-3"><button onClick={()=>onClose(t.id)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 px-2 py-1.5 text-rose-200 hover:bg-rose-400/10 disabled:opacity-50"><XCircle size={13}/>{busy?"Fechando...":"Encerrar"}</button></td></tr>;
}
