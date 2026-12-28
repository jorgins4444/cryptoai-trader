"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, ExternalLink, RefreshCw, ShieldAlert, TrendingUp } from "lucide-react";

type Opportunity = {
  chainId?: string; dexId?: string; url?: string; pairAddress?: string; priceUsd?: string;
  baseToken?: { name?: string; symbol?: string }; quoteToken?: { symbol?: string };
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  volume?: { h1?: number; h24?: number }; txns?: { h1?: { buys?: number; sells?: number } };
  liquidity?: { usd?: number }; opportunityScore: number; signals: string[];
};
type ResponseData = { opportunities?: Opportunity[]; error?: string; fetchedAt?: string };
const usd = (v?: number) => v == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }).format(v);
const change = (v?: number) => v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(2) + "%";

export default function OpportunityScanner() {
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");
  const [auto, setAuto] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/market/opportunities", { cache: "no-store" });
      const data = await response.json() as ResponseData;
      if (!response.ok) throw new Error(data.error ?? "Monitoramento indisponível.");
      setItems(data.opportunities ?? []); setUpdated(data.fetchedAt ?? new Date().toISOString());
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na consulta."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!auto) return; const timer = window.setInterval(() => void load(), 60000); return () => window.clearInterval(timer); }, [auto, load]);
  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-emerald-400/20 bg-[#101622]/90">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202b3c] px-5 py-4">
        <div><div className="flex items-center gap-2"><TrendingUp size={18} className="text-emerald-300"/><h2 className="font-semibold">Radar de oportunidades</h2><span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-300">DEX SCREENER</span></div><p className="mt-1 text-xs text-slate-400">Novos perfis de tokens e pares com sinais de atividade nas redes suportadas.</p></div>
        <div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)}/> Auto 60s</label><button onClick={() => void load()} disabled={loading} className="rounded-lg border border-[#29364a] p-2 text-slate-300 disabled:opacity-50" aria-label="Atualizar radar"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/></button></div>
      </div>
      {error && <p className="m-4 rounded-lg border border-rose-400/20 p-3 text-sm text-rose-200">{error}</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs">
        <thead className="bg-white/[0.02] text-slate-400"><tr>{["Ativo / Rede","Score","Preço USD","5m","1h","24h","Volume 24h","Liquidez","Compras 1h","Sinais",""].map((h)=><th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#202b3c]">{items.map((p)=><tr key={p.pairAddress} className="hover:bg-white/[0.02]">
          <td className="px-4 py-3"><div className="font-semibold text-slate-100">{p.baseToken?.symbol ?? "TOKEN"}/{p.quoteToken?.symbol ?? "?"}</div><div className="mt-1 text-slate-500">{p.chainId} · {p.dexId}</div></td>
          <td className="px-4 py-3"><span className={p.opportunityScore >= 70 ? "font-bold text-emerald-300" : p.opportunityScore >= 45 ? "text-amber-300" : "text-slate-400"}>{p.opportunityScore}/100</span></td>
          <td className="px-4 py-3 font-mono">{usd(Number(p.priceUsd))}</td>
          {[p.priceChange?.m5,p.priceChange?.h1,p.priceChange?.h24].map((v,i)=><td key={i} className={`px-4 py-3 font-mono ${(v??0)>=0?"text-emerald-300":"text-rose-300"}`}>{change(v)}</td>)}
          <td className="px-4 py-3 font-mono">{usd(p.volume?.h24)}</td><td className="px-4 py-3 font-mono">{usd(p.liquidity?.usd)}</td>
          <td className="px-4 py-3">{p.txns?.h1?.buys ?? 0}</td><td className="max-w-[230px] px-4 py-3 text-slate-400">{p.signals.join(" · ") || "Sem sinal destacado"}</td>
          <td className="px-4 py-3">{p.url && <a href={p.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-emerald-300"><ExternalLink size={15}/></a>}</td>
        </tr>)}
        {!loading && items.length===0 && <tr><td colSpan={11} className="px-4 py-10 text-center text-slate-500">Aguardando tokens e pares elegíveis do provedor.</td></tr>}
        {loading && items.length===0 && <tr><td colSpan={11} className="px-4 py-10 text-center text-slate-400">Buscando novos perfis e liquidez...</td></tr>}
        </tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#202b3c] px-5 py-3 text-[11px] text-slate-500"><span className="flex items-center gap-1"><Activity size={12}/> Score heurístico experimental; não é recomendação de compra.</span><span>{updated ? "Última leitura " + new Date(updated).toLocaleTimeString("pt-BR") : "Sem leitura"} · {auto ? "atualização automática ativa" : "atualização manual"}</span></div>
      <div className="flex items-start gap-2 px-5 pb-4 text-[11px] leading-relaxed text-amber-200/80"><ShieldAlert size={14} className="mt-0.5 shrink-0"/> Tokens com pouca liquidez, concentração, honeypot ou risco de contrato podem aparecer no radar. O score apenas ordena sinais públicos e não substitui auditoria nem garante que uma operação possa ser executada.</div>
    </section>
  );
}
