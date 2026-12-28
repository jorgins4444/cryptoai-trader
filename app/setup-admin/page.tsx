"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, ShieldCheck } from "lucide-react";

export default function SetupAdminPage() {
  const [token, setToken] = useState("");
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get("token") ?? ""); }, []);
  const [password, setPassword] = useState("123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const response = await fetch("/api/admin/bootstrap", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password }),
    });
    const result = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setError(result.error ?? "Não foi possível criar a conta.");
      return;
    }
    setSuccess(true);
    window.history.replaceState({}, "", "/setup-admin");
  }

  if (!token && !success) return <main className="flex min-h-screen items-center justify-center px-4"><div className="max-w-md rounded-2xl border border-[#202b3c] bg-[#101622] p-6 text-center"><h1 className="text-xl font-bold">Link de configuração inválido</h1><p className="mt-2 text-sm text-slate-400">Use o link único fornecido para configurar o primeiro administrador.</p></div></main>;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-7 shadow-2xl shadow-black/30">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><ShieldCheck size={25}/></div>
        {success ? <>
          <h1 className="text-2xl font-bold">Administrador criado</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">A conta <strong>admin</strong> está pronta. A senha temporária precisará ser trocada no primeiro login.</p>
          <Link href="/login" className="mt-6 block rounded-xl bg-emerald-400 px-5 py-3 text-center text-sm font-bold text-[#062015]">Ir para o login</Link>
        </> : <>
          <h1 className="text-2xl font-bold">Configuração inicial</h1>
          <p className="mt-2 text-sm text-slate-400">Crie a conta administrativa. A senha escolhida será temporária e a troca será exigida no primeiro acesso.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div><label className="mb-2 block text-xs font-medium text-slate-300">Usuário</label><div className="rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm text-slate-300">admin</div></div>
            <div><label htmlFor="initial-password" className="mb-2 block text-xs font-medium text-slate-300">Senha temporária</label><div className="flex items-center gap-3 rounded-xl border border-[#29364a] bg-[#0b111c] px-3"><KeyRound size={17} className="text-slate-500"/><input id="initial-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e)=>setPassword(e.target.value)} className="w-full bg-transparent py-3 text-sm outline-none"/></div></div>
            {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
            <button disabled={loading || !token} className="w-full rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50">{loading ? "Criando conta..." : "Criar administrador"}</button>
          </form>
          <p className="mt-5 text-[11px] leading-relaxed text-slate-500">Esta página funciona uma única vez. Depois de provisionar a conta, o link não poderá ser reutilizado.</p>
        </>}
      </section>
    </main>
  );
}
