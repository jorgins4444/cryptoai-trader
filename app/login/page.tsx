"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { BrainCircuit, Eye, EyeOff, LockKeyhole, UserRound, Wallet, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState<"ethereum" | "solana" | null>(null);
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

  async function handleWalletLogin(chain: "ethereum" | "solana") {
    setWalletLoading(chain);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const statement = "Estou autenticando minha identidade no CryptoAI Trader. Esta assinatura não autoriza transações nem movimenta ativos.";
      const result = chain === "ethereum"
        ? await supabase.auth.signInWithWeb3({ chain: "ethereum", statement })
        : await supabase.auth.signInWithWeb3({ chain: "solana", statement });
      const authError = result.error;
      if (authError) throw authError;
      // Web3 identities are deliberately not granted administrator privileges automatically.
      setNotice("Assinatura validada. Esta carteira ainda precisa ser autorizada pelo administrador antes de acessar o painel. Nenhuma transação foi enviada.");
      await supabase.auth.signOut();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível autenticar a carteira.";
      setError(message.includes("provider") || message.includes("disabled")
        ? "O provedor Web3 ainda precisa ser habilitado em Supabase → Authentication → Sign In / Providers → Web3 Wallet."
        : message);
    } finally {
      setWalletLoading(null);
    }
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
        <div className="my-6 flex items-center gap-3"><div className="h-px flex-1 bg-[#29364a]"/><span className="text-[10px] uppercase tracking-wider text-slate-500">ou carteira Web3</span><div className="h-px flex-1 bg-[#29364a]"/></div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => void handleWalletLogin("ethereum")} disabled={walletLoading !== null} className="flex items-center justify-center gap-2 rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm font-medium text-slate-200 hover:border-emerald-400/50 disabled:opacity-50">
            <Wallet size={16}/>{walletLoading === "ethereum" ? "Assinando..." : "MetaMask / EVM"}
          </button>
          <button type="button" onClick={() => void handleWalletLogin("solana")} disabled={walletLoading !== null} className="flex items-center justify-center gap-2 rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm font-medium text-slate-200 hover:border-emerald-400/50 disabled:opacity-50">
            <Wallet size={16}/>{walletLoading === "solana" ? "Assinando..." : "Solana"}
          </button>
        </div>
        <div className="mt-4 flex gap-2 rounded-xl border border-emerald-400/10 bg-emerald-400/[0.03] p-3 text-[11px] leading-relaxed text-slate-400"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-300"/> A carteira assina apenas uma mensagem de autenticação. O CryptoAI Trader nunca solicita seed phrase ou chave privada e não envia transações. Carteiras só terão acesso administrativo após autorização explícita.</div>
        <p className="mt-5 text-center text-[11px] text-slate-500">Autenticação protegida pelo Supabase.</p>
      </section>
    </main>
  );
}
