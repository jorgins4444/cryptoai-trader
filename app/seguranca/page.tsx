"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, KeyRound, ShieldCheck, Wallet, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

declare global {
  interface Window {
    ethereum?: {
      request(args: { method: string; params?: unknown[] }): Promise<unknown>;
    };
  }
}

type LinkedWallet = { id: string; address: string; chain_id: number; label: string; created_at: string };

export default function SecurityPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [walletSuccess, setWalletSuccess] = useState("");
  const [wallets, setWallets] = useState<LinkedWallet[]>([]);

  async function loadWallets() {
    const response = await fetch("/api/wallet/list", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (response.ok) setWallets(result.wallets ?? []);
    else setWalletError(result.error ?? "Não foi possível consultar as carteiras.");
  }

  useEffect(() => { void loadWallets(); }, []);

  async function connectMetaMask() {
    setWalletLoading(true);
    setWalletError("");
    setWalletSuccess("");
    try {
      if (!window.ethereum) throw new Error("MetaMask não encontrada. Instale ou habilite a extensão no navegador.");
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const address = accounts?.[0];
      if (!address) throw new Error("Nenhuma conta foi selecionada na MetaMask.");
      const chainHex = await window.ethereum.request({ method: "eth_chainId" }) as string;
      const chainId = Number.parseInt(chainHex, 16);
      if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("Não foi possível identificar a rede EVM.");

      const challengeResponse = await fetch("/api/wallet/challenge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chainId }) });
      const challenge = await challengeResponse.json();
      if (!challengeResponse.ok) throw new Error(challenge.error ?? "Falha ao iniciar verificação.");
      const signature = await window.ethereum.request({
        method: "personal_sign",
        params: [challenge.message, address]
      }) as string;

      const verifyResponse = await fetch("/api/wallet/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          address,
          chainId,
          message: challenge.message,
          signature
        })
      });
      const verified = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verified.error ?? "Não foi possível validar a assinatura.");
      setWalletSuccess(`Carteira ${verified.address} vinculada à conta administrativa.`);
      await loadWallets();
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Falha ao conectar a carteira.");
    } finally {
      setWalletLoading(false);
    }
  }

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
      <section className="w-full max-w-2xl rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-7 shadow-2xl shadow-black/30">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-300"><ArrowLeft size={16}/> Voltar ao painel</Link>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><ShieldCheck size={25}/></div>
        <h1 className="text-2xl font-bold">Segurança da conta</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">Gerencie a senha administrativa e vincule uma carteira EVM comprovando sua posse por assinatura criptográfica.</p>

        <section className="mt-6 rounded-2xl border border-[#29364a] bg-[#0b111c] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">Carteira administrativa</h2><p className="mt-1 text-xs text-slate-400">MetaMask e carteiras compatíveis com EVM</p></div>
            <button type="button" onClick={() => void connectMetaMask()} disabled={walletLoading} className="flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50"><Wallet size={16}/>{walletLoading ? "Aguardando assinatura..." : "Conectar MetaMask"}</button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">A MetaMask solicitará acesso à conta e uma assinatura de mensagem. A assinatura não paga gas, não movimenta tokens e não concede aprovações de contratos.</p>
          {walletError && <p role="alert" className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{walletError}</p>}
          {walletSuccess && <p role="status" className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200">{walletSuccess}</p>}
          <div className="mt-4 border-t border-[#29364a] pt-4">
            <div className="mb-3 flex items-center justify-between"><span className="text-xs font-medium text-slate-300">Carteiras vinculadas</span><button type="button" onClick={() => void loadWallets()} className="text-slate-400 hover:text-emerald-300" aria-label="Atualizar carteiras"><RefreshCw size={14}/></button></div>
            {wallets.length ? <div className="space-y-2">{wallets.map((wallet) => <div key={wallet.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#29364a] px-3 py-2 text-xs"><span className="font-mono text-slate-200">{wallet.address}</span><span className="text-emerald-300">EVM · chain {wallet.chain_id}</span></div>)}</div> : <p className="text-xs text-slate-500">Nenhuma carteira vinculada ainda.</p>}
          </div>
        </section>

        <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-200">A carteira vinculada comprova identidade administrativa e pode ser usada para assinar operações futuras. Compras, vendas e transferências reais continuam bloqueadas nesta versão; qualquer execução futura deverá exigir confirmação na carteira. Nunca informe seed phrase ou chave privada.</div>

        <div className="mt-8 border-t border-[#202b3c] pt-6">
          <h2 className="font-semibold">Alterar senha administrativa</h2>
          <div className="mt-3 rounded-xl border border-[#29364a] bg-[#0b111c] px-4 py-3 text-sm text-slate-300">Usuário: <strong className="text-emerald-300">admin</strong></div>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <div><label htmlFor="current-password" className="mb-2 block text-xs font-medium text-slate-300">Senha atual</label><input id="current-password" type="password" required value={currentPassword} onChange={(e)=>setCurrentPassword(e.target.value)} autoComplete="current-password" placeholder="Digite a senha atual" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
            <div><label htmlFor="new-password" className="mb-2 block text-xs font-medium text-slate-300">Nova senha</label><input id="new-password" type="password" required minLength={12} value={password} onChange={(e)=>setPassword(e.target.value)} autoComplete="new-password" placeholder="Mínimo de 12 caracteres" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
            <div><label htmlFor="confirm-password" className="mb-2 block text-xs font-medium text-slate-300">Confirme a nova senha</label><input id="confirm-password" type="password" required minLength={12} value={confirmation} onChange={(e)=>setConfirmation(e.target.value)} autoComplete="new-password" placeholder="Repita a nova senha" className="w-full rounded-xl border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm outline-none focus:border-emerald-400"/></div>
            {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{error}</p>}
            {success && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200">{success}</p>}
            <button disabled={loading || !currentPassword || !password || !confirmation} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50"><KeyRound size={16}/>{loading ? "Atualizando..." : "Alterar senha"}</button>
          </form>
        </div>
      </section>
    </main>
  );
}
