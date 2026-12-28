"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowDownToLine, ArrowUpFromLine, Copy, ExternalLink, KeyRound, RefreshCw, ShieldCheck, Wallet, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isAddress, parseEther } from "viem";

declare global {
  interface Window {
    ethereum?: {
      request(args: { method: string; params?: unknown[] }): Promise<unknown>;
    };
  }
}

type LinkedWallet = { id: string; address: string; chain_id: number; label: string; created_at: string };
type PortfolioNetwork = { chainId: number; name: string; explorer: string; status: "ok" | "unavailable"; native: { symbol: string; name: string; balance: string | null }; tokens: { symbol: string; name: string; address: string; balance: string | null; decimals: number; status: "ok" | "unavailable" }[] };
type HistoryItem = { chainId: number; network: string; kind: "native" | "token"; hash: string; timestamp: string | null; from: string; to: string; value: string; symbol: string; tokenName?: string; decimals?: number };
type NetworkConfig = {
  chainId: number; name: string; symbol: string; rpc: string; explorer: string;
  decimals: number;
};

const NETWORKS: NetworkConfig[] = [
  { chainId: 1, name: "Ethereum", symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com", explorer: "https://etherscan.io", decimals: 18 },
  { chainId: 56, name: "BNB Smart Chain", symbol: "BNB", rpc: "https://bsc-rpc.publicnode.com", explorer: "https://bscscan.com", decimals: 18 },
  { chainId: 137, name: "Polygon", symbol: "POL", rpc: "https://polygon-bor-rpc.publicnode.com", explorer: "https://polygonscan.com", decimals: 18 },
  { chainId: 42161, name: "Arbitrum One", symbol: "ETH", rpc: "https://arbitrum-one-rpc.publicnode.com", explorer: "https://arbiscan.io", decimals: 18 },
  { chainId: 10, name: "Optimism", symbol: "ETH", rpc: "https://mainnet.optimism.io", explorer: "https://optimistic.etherscan.io", decimals: 18 },
  { chainId: 8453, name: "Base", symbol: "ETH", rpc: "https://mainnet.base.org", explorer: "https://basescan.org", decimals: 18 },
  { chainId: 43114, name: "Avalanche C-Chain", symbol: "AVAX", rpc: "https://avalanche-c-chain-rpc.publicnode.com", explorer: "https://snowtrace.io", decimals: 18 },
];

const numberFormat = (value: string, symbol: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(parsed)} ${symbol}` : `— ${symbol}`;
};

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
  const [selectedAddress, setSelectedAddress] = useState("");
  const [portfolioNetworks, setPortfolioNetworks] = useState<PortfolioNetwork[]>([]);
  const [portfolioTotals, setPortfolioTotals] = useState<Record<string, number>>({});
  const [portfolioValuation, setPortfolioValuation] = useState<{ usd: number; brl: number; pricedAssets: number; updatedAt: string } | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyUnsupported, setHistoryUnsupported] = useState<{ chainId: number; network: string; reason: string }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceUpdated, setBalanceUpdated] = useState("");
  const [walletAction, setWalletAction] = useState<"deposit" | "withdraw" | null>(null);
  const [withdrawNetwork, setWithdrawNetwork] = useState("1");
  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferSuccess, setTransferSuccess] = useState("");

  async function loadBalances(address: string) {
    if (!address) return;
    setBalanceLoading(true);
    setWalletError("");
    try {
      const response = await fetch(`/api/wallet/portfolio?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Não foi possível consultar o portfólio.");
      setPortfolioNetworks(result.networks ?? []);
      setPortfolioTotals(result.totals ?? {});
      setPortfolioValuation(result.valuation ?? null);
      setBalanceUpdated(result.updatedAt ?? new Date().toISOString());
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Falha ao consultar saldos.");
    } finally {
      setBalanceLoading(false);
    }
  }

  async function loadHistory(address: string) {
    if (!address) return;
    setHistoryLoading(true);
    try {
      const response = await fetch(`/api/wallet/history?address=${encodeURIComponent(address)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Não foi possível carregar o histórico.");
      setHistoryItems(result.items ?? []);
      setHistoryUnsupported(result.unsupportedNetworks ?? []);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Falha ao carregar histórico.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function loadWallets() {
    const response = await fetch("/api/wallet/list", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (response.ok) {
      const items = (result.wallets ?? []) as LinkedWallet[];
      setWallets(items);
      if (items.length) {
        const address = selectedAddress || items[0].address;
        setSelectedAddress(address);
        await Promise.all([loadBalances(address), loadHistory(address)]);
      } else {
        setSelectedAddress("");
        setPortfolioNetworks([]);
        setPortfolioTotals({});
        setPortfolioValuation(null);
        setHistoryItems([]);
      }
    } else {
      setWalletError(result.error ?? "Não foi possível consultar as carteiras.");
    }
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
      const signature = await window.ethereum.request({ method: "personal_sign", params: [challenge.message, address] }) as string;

      const verifyResponse = await fetch("/api/wallet/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: challenge.challengeId, address, chainId, message: challenge.message, signature })
      });
      const verified = await verifyResponse.json();
      if (!verifyResponse.ok) throw new Error(verified.error ?? "Não foi possível validar a assinatura.");
      setSelectedAddress(verified.address);
      setWalletSuccess(`Carteira ${verified.address} vinculada à conta administrativa.`);
      await loadWallets();
      await Promise.all([loadBalances(verified.address), loadHistory(verified.address)]);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : "Falha ao conectar a carteira.");
    } finally {
      setWalletLoading(false);
    }
  }

  async function copyAddress(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setWalletSuccess("Endereço copiado.");
    } catch {
      setWalletError("Não foi possível copiar automaticamente. Selecione e copie o endereço manualmente.");
    }
  }

  async function submitWithdraw(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTransferError("");
    setTransferSuccess("");
    if (!window.ethereum) { setTransferError("MetaMask não encontrada."); return; }
    if (!selectedAddress || !isAddress(selectedAddress)) { setTransferError("Conecte uma carteira válida primeiro."); return; }
    if (!isAddress(destination)) { setTransferError("Informe um endereço EVM de destino válido."); return; }
    if (destination.toLowerCase() === selectedAddress.toLowerCase()) { setTransferError("O endereço de destino não pode ser igual ao endereço de origem."); return; }

    const network = NETWORKS.find((item) => item.chainId === Number(withdrawNetwork));
    if (!network) { setTransferError("Selecione uma rede válida."); return; }

    let value: bigint;
    try {
      value = parseEther(amount);
      if (value <= BigInt(0)) throw new Error("Valor precisa ser maior que zero.");
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : "Valor inválido.");
      return;
    }

    const selectedBalance = portfolioNetworks.find((item) => item.chainId === network.chainId)?.native;
    if (selectedBalance?.balance && value > parseEther(selectedBalance.balance)) {
      setTransferError(`Saldo insuficiente em ${network.name}. Lembre-se de reservar saldo para a taxa de rede.`);
      return;
    }

    setTransferLoading(true);
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const activeAddress = accounts?.[0];
      if (!activeAddress || activeAddress.toLowerCase() !== selectedAddress.toLowerCase()) {
        throw new Error("A conta ativa na MetaMask não corresponde à carteira vinculada. Selecione a conta correta.");
      }

      const targetChain = `0x${network.chainId.toString(16)}`;
      const currentChain = await window.ethereum.request({ method: "eth_chainId" }) as string;
      if (Number.parseInt(currentChain, 16) !== network.chainId) {
        try {
          await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: targetChain }] });
        } catch (switchError) {
          const code = (switchError as { code?: number }).code;
          if (code !== 4902) throw switchError;
          const currency = { name: network.symbol, symbol: network.symbol, decimals: network.decimals };
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{ chainId: targetChain, chainName: network.name, nativeCurrency: currency, rpcUrls: [network.rpc], blockExplorerUrls: [network.explorer] }]
          });
          await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: targetChain }] });
        }
      }

      const hash = await window.ethereum.request({
        method: "eth_sendTransaction",
        params: [{ from: selectedAddress, to: destination, value: `0x${value.toString(16)}` }]
      }) as string;
      setTransferSuccess(`Transação enviada à rede. Hash: ${hash}`);
      setAmount("");
      setDestination("");
      await Promise.all([loadBalances(selectedAddress), loadHistory(selectedAddress)]);
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : "A MetaMask não concluiu a transação.");
    } finally {
      setTransferLoading(false);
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
        method: "POST", headers: { "Content-Type": "application/json" },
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

  const selectedNetwork = useMemo(() => NETWORKS.find((item) => item.chainId === Number(withdrawNetwork)) ?? NETWORKS[0], [withdrawNetwork]);

  return (
    <main className="min-h-screen px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-300"><ArrowLeft size={16}/> Voltar ao painel</Link>
        <section className="rounded-3xl border border-[#202b3c] bg-[#101622]/95 p-6 shadow-2xl shadow-black/30 md:p-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><ShieldCheck size={25}/></div>
          <h1 className="text-2xl font-bold">Segurança e carteiras</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">Gerencie sua conta administrativa, consulte ativos nativos em redes EVM e prepare recebimentos e transferências assinadas pela sua carteira.</p>

          <section className="mt-6 rounded-2xl border border-[#29364a] bg-[#0b111c] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-semibold">Central de carteiras</h2><p className="mt-1 text-xs text-slate-400">MetaMask e carteiras compatíveis com EVM</p></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void connectMetaMask()} disabled={walletLoading} className="flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-[#062015] hover:bg-emerald-300 disabled:opacity-50"><Wallet size={16}/>{walletLoading ? "Aguardando assinatura..." : "Conectar MetaMask"}</button>
                <button type="button" onClick={() => selectedAddress && void Promise.all([loadBalances(selectedAddress), loadHistory(selectedAddress)])} disabled={balanceLoading || !selectedAddress} className="flex items-center gap-2 rounded-xl border border-[#29364a] px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15} className={balanceLoading ? "animate-spin" : ""}/> Atualizar saldos</button>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">A assinatura de vínculo apenas comprova a posse da carteira. Ela não movimenta ativos nem concede aprovações a contratos.</p>
            {walletError && <p role="alert" className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{walletError}</p>}
            {walletSuccess && <p role="status" className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200">{walletSuccess}</p>}

            <div className="mt-5 border-t border-[#29364a] pt-4">
              <div className="mb-3 flex items-center justify-between"><span className="text-xs font-medium text-slate-300">Endereços vinculados</span><span className="text-xs text-slate-500">{wallets.length} carteira(s)</span></div>
              {wallets.length ? <div className="space-y-2">{wallets.map((wallet) => <div key={wallet.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-3 ${selectedAddress === wallet.address ? "border-emerald-400/30 bg-emerald-400/5" : "border-[#29364a]"}`}>
                <button type="button" onClick={() => { setSelectedAddress(wallet.address); void Promise.all([loadBalances(wallet.address), loadHistory(wallet.address)]); }} className="min-w-0 text-left"><span className="block break-all font-mono text-xs text-slate-200">{wallet.address}</span><span className="mt-1 block text-[11px] text-slate-500">Vinculada na chain {wallet.chain_id} · {new Date(wallet.created_at).toLocaleString("pt-BR")}</span></button>
                <div className="flex items-center gap-2"><button type="button" onClick={() => void copyAddress(wallet.address)} className="rounded-lg border border-[#29364a] p-2 text-slate-300 hover:text-emerald-300" aria-label="Copiar endereço"><Copy size={14}/></button><span className="text-xs text-emerald-300">Ativa</span></div>
              </div>)}</div> : <p className="text-xs text-slate-500">Nenhuma carteira vinculada ainda.</p>}
            </div>

            {selectedAddress && <>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-2 border-t border-[#29364a] pt-4">
                <div><h3 className="font-semibold">Redes e saldos</h3><p className="mt-1 text-xs text-slate-500">Saldo da moeda nativa em cada rede compatível com EVM.</p></div>
                <span className="text-[11px] text-slate-500">{balanceUpdated ? `Atualizado ${new Date(balanceUpdated).toLocaleTimeString("pt-BR")}` : "Aguardando consulta"}</span>
              </div>
              <div className="mt-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-200">Patrimônio consolidado por ativo</div>
                <p className="mt-1 text-[11px] text-slate-400">Estimativa de mercado baseada em cotações públicas; pode variar e não representa preço garantido de venda.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#29364a] bg-[#0b111c] p-3"><div className="text-[10px] text-slate-500">Valor estimado em BRL</div><div className="mt-1 text-xl font-bold tabular-nums">{portfolioValuation ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(portfolioValuation.brl) : "Cotação indisponível"}</div></div>
                  <div className="rounded-lg border border-[#29364a] bg-[#0b111c] p-3"><div className="text-[10px] text-slate-500">Valor estimado em USD</div><div className="mt-1 text-xl font-bold tabular-nums">{portfolioValuation ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(portfolioValuation.usd) : "Cotação indisponível"}</div></div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {Object.entries(portfolioTotals).map(([symbol, total]) => <div key={symbol} className="rounded-lg border border-[#29364a] bg-[#0b111c] p-3"><div className="text-[10px] text-slate-500">{symbol}</div><div className="mt-1 break-all text-sm font-semibold tabular-nums">{new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(total)}</div></div>)}
                  {!Object.keys(portfolioTotals).length && <span className="text-xs text-slate-500">{balanceLoading ? "Consultando ativos..." : "Nenhum saldo encontrado nos ativos monitorados."}</span>}
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {NETWORKS.map((network) => {
                  const item = portfolioNetworks.find((balance) => balance.chainId === network.chainId);
                  return <div key={network.chainId} className="rounded-xl border border-[#29364a] bg-[#101622] p-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{network.name}</span><span className="text-[10px] text-slate-500">Chain {network.chainId}</span></div>
                    <div className="mt-3 text-base font-semibold tabular-nums">{balanceLoading && !item ? "Consultando..." : item?.native.balance !== null && item?.native.balance !== undefined ? numberFormat(item.native.balance, item.native.symbol) : "Indisponível"}</div>
                    <div className="mt-2 space-y-1.5 border-t border-[#29364a] pt-2">
                      {(item?.tokens ?? []).map((token) => <div key={token.address} className="flex items-center justify-between gap-2 text-xs"><span className="text-slate-400">{token.symbol}</span><span className="font-medium tabular-nums">{token.balance !== null ? numberFormat(token.balance, token.symbol) : "—"}</span></div>)}
                      {!item?.tokens?.length && <div className="text-[10px] text-slate-500">{item?.status === "unavailable" ? "RPC indisponível" : "Tokens ainda não consultados"}</div>}
                    </div>
                    <div className="mt-2 text-[10px] text-slate-500">{item?.status === "ok" ? "Consulta on-chain" : "Falha ou consulta pendente"}</div>
                  </div>;
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => { setWalletAction("deposit"); setTransferError(""); setTransferSuccess(""); }} className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/15"><ArrowDownToLine size={16}/> Depositar / Receber</button>
                <button type="button" onClick={() => { setWalletAction("withdraw"); setTransferError(""); setTransferSuccess(""); }} className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-400/15"><ArrowUpFromLine size={16}/> Withdraw / Enviar</button>
              </div>

              {walletAction === "deposit" && <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4">
                <div className="flex items-center gap-2 font-semibold text-emerald-200"><ArrowDownToLine size={17}/> Receber depósito</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">Use este endereço para receber ativos em redes EVM. O endereço é o mesmo nas redes listadas, mas selecione exatamente a mesma rede na plataforma de origem. Não envie Solana, Sui ou ativos de redes não listadas para este endereço.</p>
                <div className="mt-3 break-all rounded-lg border border-[#29364a] bg-[#0b111c] p-3 font-mono text-xs text-slate-100">{selectedAddress}</div>
                <button type="button" onClick={() => void copyAddress(selectedAddress)} className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-bold text-[#062015]"><Copy size={14}/> Copiar endereço de recebimento</button>
              </div>}

              {walletAction === "withdraw" && <form onSubmit={submitWithdraw} className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
                <div className="flex items-center gap-2 font-semibold text-amber-200"><ArrowUpFromLine size={17}/> Enviar / Withdraw</div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">Transferência de moeda nativa. A MetaMask exibirá a transação e a taxa de rede; nada será enviado sem sua confirmação na extensão.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-slate-300">Rede<select value={withdrawNetwork} onChange={(event) => setWithdrawNetwork(event.target.value)} className="mt-2 w-full rounded-lg border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm text-white">{NETWORKS.map((network) => <option key={network.chainId} value={network.chainId}>{network.name} · {network.symbol}</option>)}</select></label>
                  <label className="text-xs text-slate-300">Valor ({selectedNetwork.symbol})<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.01" className="mt-2 w-full rounded-lg border border-[#29364a] bg-[#0b111c] px-3 py-3 text-sm text-white outline-none focus:border-emerald-400"/></label>
                </div>
                <label className="mt-3 block text-xs text-slate-300">Endereço de destino<input required value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="0x..." className="mt-2 w-full rounded-lg border border-[#29364a] bg-[#0b111c] px-3 py-3 font-mono text-xs text-white outline-none focus:border-emerald-400"/></label>
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/20 bg-[#0b111c] p-3 text-[11px] leading-relaxed text-amber-100"><AlertTriangle size={15} className="mt-0.5 shrink-0"/> Confira rede, endereço e valor. Transferências confirmadas são geralmente irreversíveis. Reserve saldo para gas.</div>
                {transferError && <p role="alert" className="mt-3 break-words rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200">{transferError}</p>}
                {transferSuccess && <p role="status" className="mt-3 break-all rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs text-emerald-200">{transferSuccess}</p>}
                <div className="mt-4 flex flex-wrap gap-2"><button disabled={transferLoading || !amount || !destination} className="rounded-lg bg-amber-300 px-4 py-2.5 text-sm font-bold text-[#241600] disabled:opacity-50">{transferLoading ? "Aguardando MetaMask..." : "Continuar para MetaMask"}</button><button type="button" onClick={() => setWalletAction(null)} className="rounded-lg border border-[#29364a] px-4 py-2.5 text-sm text-slate-300">Fechar</button></div>
                {transferSuccess && <a href={`${selectedNetwork.explorer}/tx/${transferSuccess.split("Hash: ")[1] ?? ""}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline">Ver transação no explorador <ExternalLink size={12}/></a>}
              </form>}
              <div className="mt-5 border-t border-[#29364a] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Histórico de depósitos e movimentações</h3><span className="text-[11px] text-slate-500">{historyLoading ? "Atualizando..." : `${historyItems.length} movimentação(ões)`}</span></div>
                <p className="mt-1 text-[11px] text-slate-500">Atividade on-chain identificada pelos exploradores compatíveis. O histórico pode não incluir todas as redes e transações internas.</p>
                <div className="mt-3 space-y-2">
                  {historyItems.map((item, index) => {
                    const inbound = item.to.toLowerCase() === selectedAddress.toLowerCase();
                    const amountValue = Number(item.value) / (10 ** (item.decimals ?? 18));
                    const txNetwork = NETWORKS.find((network) => network.chainId === item.chainId);
                    return <div key={`${item.chainId}-${item.hash}-${index}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#29364a] bg-[#101622] p-3">
                      <div className="min-w-0"><div className="flex items-center gap-2 text-xs font-semibold"><span className={inbound ? "text-emerald-300" : "text-amber-200"}>{inbound ? "Recebido" : "Enviado"}</span><span className="text-slate-500">· {item.network}</span><span className="text-slate-500">· {item.symbol}</span></div><div className="mt-1 break-all font-mono text-[10px] text-slate-500">{item.hash}</div><div className="mt-1 text-[10px] text-slate-500">{item.timestamp ? new Date(item.timestamp).toLocaleString("pt-BR") : "Data indisponível"}</div></div>
                      <div className="text-right"><div className="text-sm font-semibold tabular-nums">{Number.isFinite(amountValue) ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(amountValue) : "—"} {item.symbol}</div><a href={`${txNetwork?.explorer ?? "https://eth.blockscout.com"}/tx/${item.hash}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-300 hover:underline">Ver transação <ExternalLink size={10}/></a></div>
                    </div>;
                  })}
                  {!historyLoading && !historyItems.length && <p className="rounded-lg border border-[#29364a] p-3 text-xs text-slate-500">Nenhuma movimentação localizada nos exploradores consultados.</p>}
                </div>
                {historyUnsupported.length > 0 && <p className="mt-3 text-[10px] leading-relaxed text-slate-500">Histórico ainda não integrado: {historyUnsupported.map((item) => item.network).join(", ")}. Os saldos dessas redes continuam disponíveis.</p>}
              </div>
            </>}
          </section>

          <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">A consulta inclui moedas nativas e uma seleção inicial de stablecoins ERC-20 (USDT/USDT0, USDC e DAI) por rede. O patrimônio consolidado apresenta quantidades por símbolo e estimativa em BRL/USD quando há cotação disponível. O histórico depende dos exploradores integrados e pode não cobrir todas as redes. Saques ainda enviam somente moedas nativas; tokens ERC-20 não podem ser enviados por este formulário.</div>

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
      </div>
    </main>
  );
}
