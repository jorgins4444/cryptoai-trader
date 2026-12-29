"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, LoaderCircle, Save, ShieldCheck, Trash2 } from "lucide-react";

type Status = { configured: boolean; source: "settings" | "environment" | null; updatedAt?: string | null; environmentOverride?: boolean };
export default function ConfiguracoesPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const response = await fetch("/api/settings/nvidia", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Falha ao carregar configurações.");
    setStatus(data);
  }
  useEffect(() => { void refresh().catch((e) => setError(e.message)); }, []);

  async function save() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/settings/nvidia", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      setApiKey(""); setVisible(false); setMessage("Chave salva com criptografia no servidor."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao salvar."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm("Remover a chave NVIDIA salva nas configurações?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/settings/nvidia", { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível remover.");
      setMessage(data.configured ? "Chave das configurações removida. A variável da Vercel continua ativa como alternativa." : "Chave removida.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao remover."); }
    finally { setBusy(false); }
  }

  const statusLabel = !status ? "Verificando configuração..." : status.configured ? "API configurada" : "API ainda não configurada";
  const StatusIcon = status?.configured ? CheckCircle2 : ShieldCheck;
  const statusIconClass = status?.configured ? "text-emerald-300" : "text-amber-300";

  return <main className="min-h-screen px-4 py-8 md:px-8">
    <div className="mx-auto max-w-3xl">
      <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-300"><ArrowLeft size={16}/> Voltar ao painel</Link>
      <div className="mb-6 flex items-center gap-3"><div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-emerald-300"><KeyRound size={24}/></div><div><h1 className="text-2xl font-bold">Configurações</h1><p className="text-sm text-slate-400">Provedores de inteligência artificial</p></div></div>
      <section className="rounded-2xl border border-[#202b3c] bg-[#101622]/90 p-5 md:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">NVIDIA API</h2><p className="mt-1 text-sm text-slate-400">Chave utilizada pelo NVIDIA NIM para as análises GLM e Nemotron.</p></div><span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1 text-xs text-emerald-300">Servidor seguro</span></div>
        <div className="mb-5 rounded-xl border border-[#29364a] bg-[#0b111c] p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><StatusIcon size={17} className={statusIconClass}/>{statusLabel}</div>
          {status?.source === "settings" && <p className="mt-2 text-xs text-slate-400">Origem: chave criptografada nas configurações do sistema.</p>}
          {status?.source === "environment" && <p className="mt-2 text-xs text-slate-400">Origem: variável de ambiente da Vercel.</p>}
          {status?.updatedAt && <p className="mt-1 text-xs text-slate-500">Última atualização: {new Date(status.updatedAt).toLocaleString("pt-BR")}</p>}
          {status?.environmentOverride && status.source === "settings" && <p className="mt-2 text-xs text-amber-200">A variável NVIDIA_API_KEY da Vercel também está definida; a chave salva aqui terá prioridade.</p>}
        </div>
        <label className="mb-2 block text-sm font-medium" htmlFor="nvidia-key">Chave API da NVIDIA</label>
        <div className="flex gap-2"><input id="nvidia-key" autoComplete="new-password" spellCheck={false} type={visible ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={status?.configured ? "Informe uma nova chave para substituir" : "Cole sua chave NVIDIA (nvapi-...)"} className="min-w-0 flex-1 rounded-xl border border-[#29364a] bg-[#0b111c] px-4 py-3 text-sm outline-none focus:border-emerald-400"/><button type="button" onClick={() => setVisible(!visible)} className="rounded-xl border border-[#29364a] px-3 text-slate-300" aria-label={visible ? "Ocultar chave" : "Mostrar chave"}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
        <p className="mt-2 text-xs text-slate-500">A chave não será exibida novamente após salvar. Nunca compartilhe sua chave em conversas ou capturas de tela.</p>
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => void save()} disabled={busy || apiKey.trim().length < 20} className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-40">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <Save size={16}/>} Salvar chave</button><button onClick={() => void remove()} disabled={busy || !status?.source || status.source !== "settings"} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 px-4 py-3 text-sm text-rose-200 hover:bg-rose-400/5 disabled:opacity-40"><Trash2 size={16}/> Remover chave salva</button></div>
        {message && <p className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200">{message}</p>}
        {error && <p className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
      </section>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">A chave é criptografada com AES-256-GCM antes de ser gravada no banco. Somente rotas administrativas do servidor podem descriptografá-la. O navegador recebe apenas o status de configuração, nunca o segredo.</p>
    </div>
  </main>;
}
