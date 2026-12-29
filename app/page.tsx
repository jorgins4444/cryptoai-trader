"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, BrainCircuit, ChartNoAxesCombined, CircleAlert, Clock3, Database, ExternalLink, KeyRound, Layers3, LogOut, RefreshCw, Search, Settings, ShieldCheck, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CHAINS, type ChainId } from "@/lib/chains";
import type { MarketPair } from "@/lib/market";
import OpportunityScanner from "@/components/OpportunityScanner";
import PaperTradingHistory from "@/components/PaperTradingHistory";

type MarketResponse = { pairs?: MarketPair[]; error?: string; count?: number; fetchedAt?: string };

const money = (value?: number) => value == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: value >= 1_000_000 ? "compact" : "standard", maximumFractionDigits: value >= 1 ? 2 : 6 }).format(value);
const pct = (value?: number) => value == null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;

export default function Home() {
  const router = useRouter();
  const [chain, setChain] = useState<ChainId>("solana");
  const [query, setQuery] = useState("SOL");
  const [pairs, setPairs] = useState<MarketPair[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/market?chain=${chain}&q=${encodeURIComponent(query)}`);
      const data = (await response.json()) as MarketResponse;
      if (!response.ok) throw new Error(data.error ?? "Não foi possível carregar o mercado.");
      setPairs(data.pairs ?? []);
      setUpdated(data.fetchedAt ?? new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao consultar dados.");
      setPairs([]);
    } finally {
      setLoading(false);
    }
  }, [chain, query]);

  useEffect(() => { void load(); }, [load]);

  const bestLiquidity = useMemo(() => pairs.reduce((max, pair) => Math.max(max, pair.liquidity?.usd ?? 0), 0), [pairs]);
  const totalVolume = useMemo(() => pairs.reduce((sum, pair) => sum + (pair.volume?.h24 ?? 0), 0), [pairs]);

  return (
    <main className="min-h-screen px-4 py-5 md:px-8 md:py-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-emerald-300"><BrainCircuit size={26}/></div>
            <div><h1 className="text-xl font-bold tracking-tight md:text-2xl">CryptoAI <span className="text-emerald-300">Trader</span></h1><p className="text-xs text-slate-400">MULTI-CHAIN MARKET INTELLIGENCE</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-300"><span className="h-2 w-2 rounded-full bg-emerald-400"/> PAPER TRADING · LIVE DATA</div>
            <a href="/configuracoes" className="flex items-center gap-2 rounded-full border border-[#29364a] px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><Settings size={14}/> Configurações</a>
            <a href="/seguranca" className="flex items-center gap-2 rounded-full border border-[#29364a] px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><KeyRound size={14}/> Segurança</a>
            <a href="/testnet" className="flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-400/10">Laboratório Testnet</a>
            <button onClick={async () => { await createClient().auth.signOut(); router.replace("/login"); router.refresh(); }} className="flex items-center gap-2 rounded-full border border-[#29364a] px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><LogOut size={14}/> Sair</button>
          </div>
        </header>

        <OpportunityScanner />
        <PaperTradingHistory />

        <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={<Activity size={18}/>} label="Pares encontrados" value={String(pairs.length)} detail="Busca atual" />
          <Metric icon={<Layers3 size={18}/>} label="Maior liquidez" value={money(bestLiquidity)} detail="Entre os pares retornados" />
          <Metric icon={<ChartNoAxesCombined size={18}/>} label="Volume 24h agregado" value={money(totalVolume)} detail="Soma dos pares encontrados" />
          <Metric icon={<Wallet size={18}/>} label="Patrimônio simulado" value="—" detail="Será habilitado no módulo paper trading" />
        </section>

        <section className="mb-6 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <div className="rounded-2xl border border-[#202b3c] bg-[#101622]/90 p-5">
            <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">Scanner de mercado</h2><p className="mt-1 text-xs text-slate-400">Pesquisa pares públicos por token, símbolo ou endereço.</p></div><button onClick={() => void load()} disabled={loading} className="rounded-lg border border-[#29364a] p-2 text-slate-300 hover:bg-white/5 disabled:opacity-50" aria-label="Atualizar"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/></button></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select value={chain} onChange={(event) => setChain(event.target.value as ChainId)} className="rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400">
                {CHAINS.map((item) => <option key={item.id} value={item.id}>{item.name}{item.status === "planned" ? " · em breve" : ""}</option>)}
              </select>
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#29364a] bg-[#0b111c] px-3"><Search size={17} className="text-slate-500"/><input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void load(); }} placeholder="Ex.: SOL, USDC ou endereço do token" className="w-full bg-transparent py-3 text-sm outline-none"/></div>
              <button onClick={() => void load()} disabled={loading || !query.trim()} className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50">{loading ? "Buscando..." : "Pesquisar"}</button>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">Rede ativa: Solana. Sui e Base aparecem no seletor, mas seus conectores serão ativados nas próximas etapas.</p>
          </div>
          <div className="rounded-2xl border border-[#202b3c] bg-[#101622]/90 p-5">
            <div className="mb-3 flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-300"/><h2 className="font-semibold">Camada de segurança</h2></div>
            <div className="space-y-3 text-sm">
              <Status label="Execução com dinheiro real" value="Desabilitada" good/>
              <Status label="Assinatura de carteiras" value="Não conectada" good/>
              <Status label="Scanner de mercado" value="Consulta pública" good/>
              <Status label="Auditoria de contratos" value="Próxima etapa" />
            </div>
            <div className="mt-4 flex gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-200"><CircleAlert size={16} className="mt-0.5 shrink-0"/> Dados de mercado não garantem liquidez executável nem segurança do token. Não use estes dados isoladamente para investir.</div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#202b3c] bg-[#101622]/90">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202b3c] px-5 py-4"><div><h2 className="font-semibold">Pares encontrados</h2><p className="mt-1 text-xs text-slate-400">Ordenados pela liquidez informada pelo provedor.</p></div><span className="text-xs text-slate-500">{updated ? `Atualizado ${new Date(updated).toLocaleTimeString("pt-BR")}` : "Aguardando consulta"}</span></div>
          {error && <div className="m-4 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</div>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-white/[0.02] text-xs text-slate-400"><tr>{["Ativo / DEX","Preço USD","Variação 1h","Variação 24h","Volume 24h","Liquidez",""].map((label) => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#202b3c]">
                {pairs.map((pair) => <tr key={pair.pairAddress} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-4"><div className="font-semibold">{pair.baseToken.symbol}/{pair.quoteToken.symbol}</div><div className="mt-1 text-xs text-slate-500">{pair.dexId} · {pair.baseToken.name}</div></td>
                  <td className="px-5 py-4 font-mono text-xs">{money(Number(pair.priceUsd))}</td>
                  <td className={`px-5 py-4 font-mono text-xs ${(pair.priceChange?.h1 ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{pct(pair.priceChange?.h1)}</td>
                  <td className={`px-5 py-4 font-mono text-xs ${(pair.priceChange?.h24 ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{pct(pair.priceChange?.h24)}</td>
                  <td className="px-5 py-4 font-mono text-xs">{money(pair.volume?.h24)}</td>
                  <td className="px-5 py-4 font-mono text-xs">{money(pair.liquidity?.usd)}</td>
                  <td className="px-5 py-4">{pair.url && <a href={pair.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-emerald-300" aria-label="Abrir par no DexScreener"><ExternalLink size={16}/></a>}</td>
                </tr>)}
                {!loading && pairs.length === 0 && !error && <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-500">Nenhum par encontrado. Pesquise outro símbolo ou endereço.</td></tr>}
                {loading && <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400">Consultando dados públicos do mercado...</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#202b3c] px-5 py-3 text-[11px] text-slate-500"><span>Fonte: DexScreener API · dados sujeitos a atraso e limitações do provedor.</span><span className="flex items-center gap-1"><Clock3 size={12}/> Atualização sob demanda</span></div>
        </section>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span className="flex items-center gap-2"><Database size={14}/> CryptoAI Trader v0.1.0</span><span>Pesquisa e simulação. Nenhuma ordem real é enviada.</span></footer>
      </div>
    </main>
  );
}

function Metric({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border border-[#202b3c] bg-[#101622]/90 p-4"><div className="mb-4 flex items-center justify-between text-slate-400"><span className="text-xs">{label}</span><span className="text-emerald-300">{icon}</span></div><div className="text-2xl font-semibold tracking-tight">{value}</div><p className="mt-1 text-[11px] text-slate-500">{detail}</p></div>;
}

function Status({ label, value, good = false }: { label: string; value: string; good?: boolean }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-slate-400">{label}</span><span className={`text-xs ${good ? "text-emerald-300" : "text-amber-300"}`}>{value}</span></div>;
}
