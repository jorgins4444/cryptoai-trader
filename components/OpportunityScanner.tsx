"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, ExternalLink, RefreshCw, ShieldAlert, TrendingUp, BrainCircuit } from "lucide-react";

type Opportunity = {
  chainId?: string; dexId?: string; url?: string; pairAddress?: string; priceUsd?: string;
  baseToken?: { address?: string; name?: string; symbol?: string }; quoteToken?: { symbol?: string };
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  volume?: { h1?: number; h24?: number }; txns?: { h1?: { buys?: number; sells?: number } };
  liquidity?: { usd?: number }; opportunityScore: number; signals: string[];
};
type ResponseData = { opportunities?: Opportunity[]; error?: string; fetchedAt?: string };
type AuditReport = { status: "approved" | "blocked" | "inconclusive"; score: number | null; riskLevel: string; summary: string; providers: string[]; metrics?: Record<string,string|number|boolean|null>; findings: {level:string;code:string;message:string}[] };
type AiPlan = {
  provider?: string; model?: string; decision?: string; error?: string; summary?: string;
  confidence?: number; reasons?: string[]; risks?: string[]; missingData?: string[];
  selected?: { pairAddress?: string; symbol?: string; name?: string; quote?: string; chainId?: string; priceUsd?: number; amountUsd?: number; estimatedQuantity?: number; liquidityUsd?: number; volume1hUsd?: number; opportunityScore?: number; url?: string; tokenAddress?: string; approvalToken?: string | null };
  guardrails?: { liveTradingEnabled?: boolean; transactionExecuted?: boolean; humanApprovalRequired?: boolean };
  consensus?: { bothAvailable?: boolean; agreement?: boolean; disagreement?: boolean; status?: string };
  analyses?: { provider: string; model: string; available: boolean; decision?: string | null; confidence?: number | null; summary?: string | null; reasons?: string[]; risks?: string[]; error?: string | null }[];
};
const usd = (v?: number) => v == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }).format(v);
const change = (v?: number) => v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(2) + "%";

export default function OpportunityScanner() {
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");
  const [auto, setAuto] = useState(true);
  const [amountUsd, setAmountUsd] = useState("25");
  const [stopLossPct, setStopLossPct] = useState("5");
  const [takeProfitPct, setTakeProfitPct] = useState("10");
  const [maxDurationHours, setMaxDurationHours] = useState("24");
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState("");
  const [plan, setPlan] = useState<AiPlan | null>(null);
  const [opening, setOpening] = useState(false);
  const [autoStartPaper, setAutoStartPaper] = useState(false);
  const [openMessage, setOpenMessage] = useState("");
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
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

  const openPaperTrade = async (tradePlan: AiPlan | null = plan) => {
    const selected = tradePlan?.selected;
    if (!selected?.tokenAddress || !selected.chainId || !selected.approvalToken) {
      setOpenMessage("A análise não forneceu uma aprovação válida para esse par. Faça uma nova análise.");
      return;
    }
    setOpening(true); setOpenMessage(""); setAuditReport(null);
    try {
      const auditResponse = await fetch("/api/security/audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chainId: selected.chainId, tokenAddress: selected.tokenAddress, pairAddress: selected.pairAddress }) });
      const auditData = await auditResponse.json() as { audit?: AuditReport; error?: string };
      setAuditReport(auditData.audit ?? null);
      if (!auditResponse.ok || auditData.audit?.status !== "approved") throw new Error(auditData.audit?.summary ?? auditData.error ?? "Auditoria inconclusiva: operação bloqueada.");
      const response = await fetch("/api/paper-trades", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chainId: selected.chainId, tokenAddress: selected.tokenAddress, pairAddress: selected.pairAddress, approvalToken: selected.approvalToken, amountUsd: Number(amountUsd), stopLossPct: Number(stopLossPct), takeProfitPct: Number(takeProfitPct), maxDurationHours: Number(maxDurationHours) }) });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error ?? "Não foi possível abrir a posição simulada.");
      setOpenMessage(data.message ?? "Posição simulada aberta. Atualize o histórico abaixo.");
      window.dispatchEvent(new Event("paper-trades-updated"));
    } catch (e) { setOpenMessage(e instanceof Error ? e.message : "Falha ao abrir posição."); }
    finally { setOpening(false); }
  };

  const analyzeBest = async () => {
    const amount = Number(amountUsd);
    if (!Number.isFinite(amount) || amount < 1 || amount > 5000) { setAiError("Informe um montante entre US$ 1 e US$ 5.000."); return; }
    if (!items.length) { setAiError("Atualize o radar antes de solicitar a análise."); return; }
    setAnalyzing(true); setAiError(""); setPlan(null);
    try {
      const response = await fetch("/api/ai/opportunity", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opportunities: items.slice(0, 25), amountUsd: amount }),
      });
      const data = await response.json() as AiPlan;
      if (!response.ok) throw new Error(data.error ?? "Não foi possível analisar as oportunidades.");
      setPlan(data);
      if (autoStartPaper && data.decision === "BUY_CANDIDATE" && data.consensus?.status === "confirmed_candidate" && data.selected?.approvalToken) {
        await openPaperTrade(data);
      } else if (autoStartPaper) {
        setOpenMessage("Nenhuma ordem foi aberta: a IA não confirmou um único par em consenso entre GLM e Nemotron.");
      }
    } catch (e) { setAiError(e instanceof Error ? e.message : "Falha na análise da IA."); }
    finally { setAnalyzing(false); }
  };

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
      <div className="border-t border-[#202b3c] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><div className="flex items-center gap-2 font-semibold text-emerald-200"><BrainCircuit size={17}/> Análise multi-modelo NVIDIA NIM</div><p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">GLM e Nemotron analisam os mesmos pares de forma independente. Só há candidato quando ambos concordam no mesmo ativo; divergência ou falha significa aguardar.</p></div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-400">Montante simulado (USD)<input type="number" min="1" max="5000" step="1" value={amountUsd} onChange={(e)=>setAmountUsd(e.target.value)} className="mt-1 block w-36 rounded-lg border border-[#344155] bg-[#0b111b] px-3 py-2 text-sm text-white"/></label>
            <button onClick={()=>void analyzeBest()} disabled={analyzing || loading || items.length===0} className="flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"><BrainCircuit size={16}/>{analyzing ? "Analisando..." : "Encontrar melhor oportunidade"}</button>
          </div>
        </div>
        {aiError && <p className="mt-3 rounded-lg border border-rose-400/20 p-3 text-sm text-rose-200">{aiError}</p>}
        {plan && <div className="mt-4 rounded-xl border border-emerald-400/20 bg-[#0b111b] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-semibold text-white">Resultado da análise: {plan.decision === "BUY_CANDIDATE" ? "Candidato para revisão" : plan.decision === "AVOID" ? "Evitar" : plan.decision === "NO_TRADE" ? "Nenhuma operação" : "Aguardar"}</div><span className="rounded-full border border-slate-700 px-2 py-1 text-xs text-slate-300">Confiança informada pela IA: {plan.confidence ?? 0}%</span></div>
          <p className="mt-2 text-sm leading-6 text-slate-300">{plan.summary}</p>
          {plan.analyses && <div className="mt-3 grid gap-3 md:grid-cols-2">{plan.analyses.map((a,i)=><div key={a.model} className="rounded-lg border border-[#29364a] bg-black/20 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-emerald-200">{a.provider}</p><span className={`rounded-full px-2 py-1 text-[10px] ${a.available ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"}`}>{a.available ? "Resposta recebida" : "Indisponível"}</span></div><p className="mt-1 break-all text-[10px] text-slate-500">{a.model}</p><p className="mt-2 text-xs text-slate-200">Decisão: {a.decision ?? "Sem decisão"} · Confiança: {a.confidence ?? "—"}{a.confidence != null ? "%" : ""}</p><p className="mt-2 text-xs leading-5 text-slate-300">{a.summary ?? a.error ?? "Sem resposta."}</p>{a.risks?.length ? <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-amber-200">{a.risks.slice(0,3).map((v,j)=><li key={j}>{v}</li>)}</ul> : null}</div>)}</div>}
          {plan.consensus && <p className="mt-3 text-xs text-slate-400">Consenso: {plan.consensus.status === "confirmed_candidate" ? "os dois modelos selecionaram o mesmo ativo" : plan.consensus.status === "partial" ? "análise incompleta — recomendação bloqueada" : "sem consenso — nenhuma operação liberada"}.</p>}
          {plan.selected && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="text-[11px] text-slate-500">Ativo escolhido</p><p className="font-semibold text-emerald-200">{plan.selected.symbol} · {plan.selected.chainId}</p></div>
            <div><p className="text-[11px] text-slate-500">Preço observado</p><p className="font-mono text-sm">{usd(plan.selected.priceUsd)}</p></div>
            <div><p className="text-[11px] text-slate-500">Valor estimado</p><p className="font-mono text-sm">{usd(plan.selected.amountUsd)}</p></div>
            <div><p className="text-[11px] text-slate-500">Quantidade estimada</p><p className="font-mono text-sm">{plan.selected.estimatedQuantity?.toLocaleString("en-US",{maximumSignificantDigits:8}) ?? "—"} {plan.selected.symbol}</p></div>
          </div>}
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div><p className="mb-1 text-xs font-semibold text-emerald-200">Fatores favoráveis</p><ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">{(plan.reasons??[]).map((v,i)=><li key={i}>{v}</li>)}</ul></div>
            <div><p className="mb-1 text-xs font-semibold text-amber-200">Riscos</p><ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">{(plan.risks??[]).map((v,i)=><li key={i}>{v}</li>)}</ul></div>
            <div><p className="mb-1 text-xs font-semibold text-slate-300">Dados ainda necessários</p><ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">{(plan.missingData??[]).map((v,i)=><li key={i}>{v}</li>)}</ul></div>
          </div>
          {plan.decision === "BUY_CANDIDATE" && plan.selected && <div className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.03] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-emerald-200">Configurar trader com IA</p><p className="mt-1 text-xs text-slate-400">Par selecionado após consenso GLM + Nemotron e sujeito a nova auditoria antes da abertura.</p></div><span className="rounded-full bg-sky-400/10 px-2 py-1 text-[10px] text-sky-200">SOMENTE SIMULAÇÃO</span></div>
            <div className="mb-3 rounded-lg border border-[#29364a] bg-[#0b111b] p-3 text-sm"><span className="text-slate-400">Par escolhido: </span><b className="text-white">{plan.selected.symbol}/{plan.selected.quote ?? "?"}</b><span className="ml-2 text-xs text-slate-500" >{plan.selected.chainId}</span></div>
            <label className="mb-3 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-amber-100">
              <input type="checkbox" checked={autoStartPaper} onChange={(e)=>setAutoStartPaper(e.target.checked)} className="mt-0.5"/>
              <span><b>Iniciar paper trade automaticamente após a análise.</b> Ao ativar, você autoriza previamente a abertura simulada quando GLM e Nemotron concordarem no mesmo par e a auditoria do servidor aprovar. Nenhuma ordem real será enviada.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-slate-300">Capital em USD<input type="number" min="1" max="5000" step="1" value={amountUsd} onChange={e=>setAmountUsd(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#344155] bg-[#0b111b] px-3 py-2 text-sm text-white"/></label>
              <label className="text-xs text-slate-300">Stop-loss (%)<input type="number" min="1" max="50" step="0.5" value={stopLossPct} onChange={e=>setStopLossPct(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#344155] bg-[#0b111b] px-3 py-2 text-sm text-white"/></label>
              <label className="text-xs text-slate-300">Meta de lucro (%)<input type="number" min="1" max="100" step="0.5" value={takeProfitPct} onChange={e=>setTakeProfitPct(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#344155] bg-[#0b111b] px-3 py-2 text-sm text-white"/></label>
              <label className="text-xs text-slate-300">Duração máxima (horas)<input type="number" min="1" max="168" step="1" value={maxDurationHours} onChange={e=>setMaxDurationHours(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#344155] bg-[#0b111b] px-3 py-2 text-sm text-white"/></label>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-slate-400">O monitor de paper trading encerra a posição quando atingir a meta, o stop-loss ou a duração máxima. Ele não garante lucro e só verifica os limites quando o histórico é atualizado no painel.</p>
            <button onClick={() => { if(!window.confirm("Confirmar início do trader SIMULADO para "+plan.selected!.symbol+" com US$ "+amountUsd+"? Stop-loss: "+stopLossPct+"%. Meta: "+takeProfitPct+"%. Duração máxima: "+maxDurationHours+" horas.")) return; void openPaperTrade(); }} disabled={opening || Number(amountUsd)<1 || Number(amountUsd)>5000 || Number(stopLossPct)<1 || Number(stopLossPct)>50 || Number(takeProfitPct)<1 || Number(takeProfitPct)>100 || Number(maxDurationHours)<1 || Number(maxDurationHours)>168} className="mt-4 rounded-lg bg-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-50">{opening ? "Auditando e iniciando..." : "Confirmar e iniciar trader com IA (simulação)"}</button>
          </div>}
          {auditReport && <div className={`mt-3 rounded-lg border p-3 text-xs ${auditReport.status === "approved" ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-100" : "border-rose-400/30 bg-rose-400/5 text-rose-100"}`}><div className="font-semibold">Auditoria: {auditReport.status === "approved" ? "Aprovada para simulação" : auditReport.status === "blocked" ? "Reprovada — operação bloqueada" : "Inconclusiva — operação bloqueada"} · Score {auditReport.score ?? "N/D"}/100</div><p className="mt-1">{auditReport.summary}</p><p className="mt-1 text-slate-300">Fontes: {auditReport.providers.join(", ") || "Nenhuma"}</p>{auditReport.metrics && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-md bg-black/20 p-2"> <p className="text-slate-400">Top 10 holders</p><p className="font-semibold">{typeof auditReport.metrics.top10_holder_concentration_pct==="number"?auditReport.metrics.top10_holder_concentration_pct.toFixed(1)+"%":"Sem dados"}</p></div><div className="rounded-md bg-black/20 p-2"><p className="text-slate-400">Maior carteira</p><p className="font-semibold">{typeof auditReport.metrics.largest_holder_pct==="number"?auditReport.metrics.largest_holder_pct.toFixed(1)+"%":"Sem dados"}</p></div><div className="rounded-md bg-black/20 p-2"><p className="text-slate-400">LP bloqueada/queimada (top 10)</p><p className="font-semibold">{typeof auditReport.metrics.lp_top10_locked_pct==="number"?auditReport.metrics.lp_top10_locked_pct.toFixed(1)+"%":"Sem dados"}</p></div><div className="rounded-md bg-black/20 p-2"><p className="text-slate-400">Contratos maliciosos do criador</p><p className="font-semibold">{typeof auditReport.metrics.creator_malicious_contracts_created==="number"?auditReport.metrics.creator_malicious_contracts_created:"Não informado"}</p></div></div>}{auditReport.findings.map((f,i)=><p key={i} className="mt-1">• [{f.level.toUpperCase()}] {f.message}</p>)}</div>}{openMessage && <p className="mt-3 text-xs text-emerald-200">{openMessage}</p>}
          {plan.selected?.url && <a href={plan.selected.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">Abrir par no DEX Screener <ExternalLink size={12}/></a>}
          <div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100"><ShieldAlert size={14} className="mr-1 inline"/> A auditoria automática é uma triagem baseada em provedores externos, não uma auditoria formal de código. A aprovação não garante que o token possa ser vendido nem valida slippage/MEV. A abertura de posições reais permanece bloqueada.</div>
        </div>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#202b3c] px-5 py-3 text-[11px] text-slate-500"><span className="flex items-center gap-1"><Activity size={12}/> Score heurístico experimental; não é recomendação de compra.</span><span>{updated ? "Última leitura " + new Date(updated).toLocaleTimeString("pt-BR") : "Sem leitura"} · {auto ? "atualização automática ativa" : "atualização manual"}</span></div>
      <div className="flex items-start gap-2 px-5 pb-4 text-[11px] leading-relaxed text-amber-200/80"><ShieldAlert size={14} className="mt-0.5 shrink-0"/> Tokens com pouca liquidez, concentração, honeypot ou risco de contrato podem aparecer no radar. O score apenas ordena sinais públicos e não substitui auditoria nem garante que uma operação possa ser executada.</div>
    </section>
  );
}
