"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SecurityPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (password.length < 12) { setError("A nova senha precisa ter pelo menos 12 caracteres."); return; }
    if (password !== confirmation) { setError("As senhas novas não coincidem."); return; }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? "Não foi possível atualizar a senha.");
      const supabase = createClient();
      await supabase.auth.signOut();
      const { error: loginError } = await supabase.auth.signInWithPassword({ email: "admin@cryptoai.local", password });
      if (loginError) {
        setSuccess("Senha alterada. Entre novamente com a nova senha.");
        router.replace("/login");
        return;
      }
      setSuccess("Senha alterada com sucesso.");
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao alterar a senha.");
    } finally { setLoading(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-7 shadow-2xl shadow-black/30">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-300"><ArrowLeft size={16}/> Voltar ao painel</Link>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><ShieldCheck size={25}/></div>
        <h1 className="text-2xl font-bold">Segurança da conta</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">Altere a senha do usuário administrativo. A senha atual será validada antes da atualização.</p>
        <div className="mt-5 rounded-xl border border-[#29364a] bg-[#0b111c] px-4 py-3 text-sm text-slate-300">Usuário: <strong className="text-emerald-300">admin</strong></div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div><label htmlFor="current-password" className="mb-2 block text-xs font-medium text-slate-300">Senha atual</label><input id="current-password" type="password" required value={currentPassword} onChange={(e)=>setCurrentPassword(e.target.value)} autoComplete="current-password" placeholder="Digite a senha atual" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
          <div><label htmlFor="new-password" className="mb-2 block text-xs font-medium text-slate-300">Nova senha</label><input id="new-password" type="password" required minLength={12} value={password} onChange={(e)=>setPassword(e.target.value)} autoComplete="new-password" placeholder="Mínimo de 12 caracteres" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
          <div><label htmlFor="confirm-password" className="mb-2 block text-xs font-medium text-slate-300">Confirme a nova senha</label><input id="confirm-password" type="password" required minLength={12} value={confirmation} onChange={(e)=>setConfirmation(e.target.value)} autoComplete="new-password" placeholder="Repita a nova senha" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
          {success && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200">{success}</p>}
          <button disabled={loading || !currentPassword || !password || !confirmation} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50"><KeyRound size={16}/>{loading ? "Atualizando..." : "Alterar senha"}</button>
        </form>
      </section>
    </main>
  );
}
