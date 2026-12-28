"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BrainCircuit, Eye, EyeOff, LockKeyhole, UserRound, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: "admin@cryptoai.local",
      password,
    });
    setLoading(false);
    if (authError) {
      setError("Usuário ou senha inválidos.");
      return;
    }
    router.replace("/");
    router.refresh();
  }



  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-7 shadow-2xl shadow-black/30">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><BrainCircuit size={29}/></div>
          <h1 className="text-2xl font-bold">CryptoAI <span className="text-emerald-300">Trader</span></h1>
          <p className="mt-2 text-sm text-slate-400">Acesso restrito à plataforma</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">Usuário</label>
            <div className="flex items-center gap-3 rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm text-slate-300"><UserRound size={17} className="text-slate-500"/> admin</div>
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-xs font-medium text-slate-300">Senha</label>
            <div className="flex items-center gap-2 rounded-xl border border-[#29364a] bg-[#0b111c] px-3 focus-within:border-emerald-400">
              <LockKeyhole size={17} className="text-slate-500"/>
              <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-transparent py-3 text-sm outline-none" placeholder="Digite sua senha"/>
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="text-slate-500 hover:text-slate-200" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-200">{notice}</p>}
          <button disabled={loading || !password} className="w-full rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50">{loading ? "Validando..." : "Entrar com usuário e senha"}</button>
        </form>
        <div className="mt-5 flex gap-2 rounded-xl border border-emerald-400/10 bg-emerald-400/[0.03] p-3 text-[11px] leading-relaxed text-slate-400"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-300"/> Entre com sua conta administrativa. Depois, em Segurança, conecte a MetaMask e assine uma mensagem para vincular a carteira sem movimentar ativos.</div>
        <p className="mt-5 text-center text-[11px] text-slate-500">Autenticação protegida pelo Supabase.</p>
      </section>
    </main>
  );
}
