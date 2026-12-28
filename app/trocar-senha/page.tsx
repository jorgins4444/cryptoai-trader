"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 12) {
      setError("A nova senha precisa ter pelo menos 12 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    const response = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(result.error ?? "Não foi possível atualizar a senha.");
      setLoading(false);
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: "admin@cryptoai.local", password });
    setLoading(false);
    if (loginError) {
      setError("Senha alterada. Entre novamente com a nova senha.");
      router.replace("/login");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-7 shadow-2xl shadow-black/30">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/20 bg-amber-400/10 text-amber-300"><ShieldCheck size={25}/></div>
        <h1 className="text-2xl font-bold">Crie sua nova senha</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">Este é o primeiro acesso. Por segurança, a senha temporária precisa ser substituída antes de abrir o painel.</p>
        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div><label htmlFor="new-password" className="mb-2 block text-xs font-medium text-slate-300">Nova senha</label><div className="flex items-center gap-3 rounded-xl border border-[#29364a] bg-[#0b111c] px-3"><KeyRound size={17} className="text-slate-500"/><input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e)=>setPassword(e.target.value)} className="w-full bg-transparent py-3 text-sm outline-none" placeholder="Mínimo de 12 caracteres"/></div></div>
          <div><label htmlFor="confirm-password" className="mb-2 block text-xs font-medium text-slate-300">Confirme a nova senha</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(e)=>setConfirmation(e.target.value)} className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400" placeholder="Repita a nova senha"/></div>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
          <button disabled={loading || !password || !confirmation} className="w-full rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50">{loading ? "Atualizando..." : "Salvar nova senha e acessar"}</button>
        </form>
        <p className="mt-5 text-xs text-slate-500">Use uma senha exclusiva, longa e que não seja reutilizada em outros serviços.</p>
      </section>
    </main>
  );
}
