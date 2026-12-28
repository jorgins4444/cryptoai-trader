"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createPublicClient, defineChain, formatEther, http } from "viem";
import { Activity, ExternalLink, RefreshCw, ShieldCheck, Wallet } from "lucide-react";

declare global {
  interface Window {
    ethereum?: { request(args: { method: string; params?: unknown[] }): Promise<unknown> };
  }
}

const NETWORKS = [
  { id: 11155111, name: "Ethereum Sepolia", symbol: "ETH", rpc: "https://ethereum-sepolia-rpc.publicnode.com", explorer: "https://sepolia.etherscan.io", faucet: "https://faucets.chain.link/sepolia" },
  { id: 97, name: "BNB Smart Chain Testnet", symbol: "tBNB", rpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545", explorer: "https://testnet.bscscan.com", faucet: "https://www.bnbchain.org/en/testnet-faucet" },
  { id: 80002, name: "Polygon Amoy", symbol: "POL", rpc: "https://rpc-amoy.polygon.technology", explorer: "https://amoy.polygonscan.com", faucet: "https://faucets.chain.link/polygon-amoy" },
  { id: 421614, name: "Arbitrum Sepolia", symbol: "ETH", rpc: "https://sepolia-rollup.arbitrum.io/rpc", explorer: "https://sepolia.arbiscan.io", faucet: "https://faucets.chain.link/" },
  { id: 11155420, name: "Optimism Sepolia", symbol: "ETH", rpc: "https://sepolia.optimism.io", explorer: "https://sepolia-optimism.etherscan.io", faucet: "https://faucets.chain.link/" },
  { id: 43113, name: "Avalanche Fuji", symbol: "AVAX", rpc: "https://api.avax-test.network/ext/bc/C/rpc", explorer: "https://testnet.snowtrace.io", faucet: "https://faucets.chain.link/" },
  { id: 84532, name: "Base Sepolia", symbol: "ETH", rpc: "https://sepolia.base.org", explorer: "https://sepolia.basescan.org", faucet: "https://faucets.chain.link/base-sepolia" },
] as const;

type Balances = Record<number, string>;

export default function TestnetPage() {
  const [address, setAddress] = useState("");
  const [balances, setBalances] = useState<Balances>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedAddress, setCopiedAddress] = useState(false);

  const connect = useCallback(async () => {
    setError(""); setNotice("");
    if (!window.ethereum) { setError("MetaMask não encontrada. Instale ou habilite a extensão."); return; }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      if (!accounts?.[0]) throw new Error("Nenhuma conta foi selecionada.");
      setAddress(accounts[0]);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao conectar a carteira."); }
  }, []);

  const refresh = useCallback(async () => {
    if (!address) return;
    setLoading(true); setError("");
    const results = await Promise.all(NETWORKS.map(async (network) => {
      try {
        const chain = defineChain({ id: network.id, name: network.name, nativeCurrency: { name: network.symbol, symbol: network.symbol, decimals: 18 }, rpcUrls: { default: { http: [network.rpc] } }, blockExplorers: { default: { name: "Explorer", url: network.explorer } } });
        const client = createPublicClient({ chain, transport: http(network.rpc, { timeout: 8000 }) });
        const value = await client.getBalance({ address: address as `0x${string}` });
        return [network.id, formatEther(value)] as const;
      } catch { return [network.id, "indisponível"] as const; }
    }));
    setBalances(Object.fromEntries(results));
    setLoading(false);
  }, [address]);

  useEffect(() => { if (address) void refresh(); }, [address, refresh]);

  async function addNetwork(network: typeof NETWORKS[number]) {
    if (!window.ethereum) return;
    setError(""); setNotice("");
    const params = { chainId: `0x${network.id.toString(16)}`, chainName: network.name, nativeCurrency: { name: network.symbol, symbol: network.symbol, decimals: 18 }, rpcUrls: [network.rpc], blockExplorerUrls: [network.explorer] };
    try {
      try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: params.chainId }] }); }
      catch (switchError) {
        const code = (switchError as { code?: number }).code;
        if (code !== 4902) throw switchError;
        await window.ethereum.request({ method: "wallet_addEthereumChain", params: [params] });
      }
      setNotice(`MetaMask conectada à rede ${network.name}. Atualize os saldos para conferir o recebimento.`);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível adicionar ou trocar a rede."); }
  }

  return (
    <main className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div><p className="text-xs font-bold tracking-[.2em] text-emerald-300">CRYPTOAI TRADER</p><h1 className="mt-2 text-2xl font-bold">Laboratório Testnet</h1><p className="mt-1 text-sm text-slate-400">Carteira real · tokens de teste · sem valor financeiro</p></div>
          <Link href="/" className="rounded-xl border border-slate-700 px-4 py-2 text-sm hover:bg-white/5">Voltar ao painel</Link>
        </header>
        <div className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <div className="flex items-center gap-2 font-semibold text-emerald-200"><ShieldCheck size={18}/> Modo simulação protegido</div>
          <p className="mt-2 text-sm leading-6 text-slate-300">Esta área consulta saldos nativos exclusivamente nas sete redes EVM de teste abaixo. Os tokens recebidos em faucets não podem ser resgatados por dinheiro. O painel não envia swaps nem transações de transferência. Mainnets não são usadas nesta área.</p>
        </div>
        <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="flex items-center gap-2 font-semibold"><Wallet size={18}/> Carteira MetaMask</div><p className="mt-1 text-xs text-slate-400">{address ? `${address.slice(0, 8)}…${address.slice(-6)}` : "Conecte a carteira que usaremos apenas nas redes de teste."}</p></div>
            <div className="flex gap-2"><button onClick={connect} className="rounded-xl bg-emerald-400 px-4 py-2 text-sm font-bold text-slate-950">{address ? "Reconectar" : "Conectar MetaMask"}</button><button onClick={() => void refresh()} disabled={!address || loading} className="rounded-xl border border-slate-700 p-2 disabled:opacity-40" aria-label="Atualizar saldos"><RefreshCw size={17} className={loading ? "animate-spin" : ""}/></button></div>
          </div>
          {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}{notice && <p className="mt-3 text-sm text-emerald-300">{notice}</p>}
        </section>
        <section className="mb-6 rounded-2xl border border-blue-400/30 bg-blue-400/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold tracking-wider text-blue-300">CIRCLE · TESTNET USDC</p><h2 className="mt-1 text-lg font-semibold">Solicitar USDC de teste</h2><p className="mt-1 text-sm text-slate-300">Use sua carteira conectada para receber USDC fictício diretamente na testnet.</p></div>
            <div className="flex flex-wrap gap-2">
              <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-blue-400 px-4 py-2 text-sm font-bold text-slate-950">USDC · Circle <ExternalLink size={14}/></a>
              <a href="https://faucets.chain.link/polygon-amoy" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100">POL / LINK · Chainlink <ExternalLink size={14}/></a>
              <a href="https://www.alchemy.com/faucets/polygon-amoy" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100">POL · Alchemy <ExternalLink size={14}/></a>
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-slate-950/70 p-3">
            <p className="text-xs text-slate-400">Endereço público para colar no faucet</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="break-all text-xs text-slate-200">{address || "Conecte a MetaMask acima para exibir seu endereço."}</code>
              <button disabled={!address} onClick={async () => { try { await navigator.clipboard.writeText(address); setCopiedAddress(true); window.setTimeout(() => setCopiedAddress(false), 1800); } catch { setError("Não foi possível copiar. Selecione o endereço e copie manualmente."); } }} className="rounded-lg border border-slate-700 px-3 py-2 text-xs disabled:opacity-40">{copiedAddress ? "Copiado!" : "Copiar endereço"}</button>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-400">No Circle Faucet: selecione USDC, escolha uma rede compatível (Ethereum Sepolia, Arbitrum Sepolia, Avalanche Fuji, Base Sepolia, OP Sepolia ou Polygon Amoy), cole o endereço acima e solicite. A Circle informa limite de 20 USDC por endereço e por blockchain a cada 2 horas. BNB Testnet não está entre as redes de USDC confirmadas nesta integração. O faucet não exige conectar a carteira nem compartilhar sua frase-semente.</p>
          <p className="mt-2 text-xs text-amber-200">O envio é concluído no site da Circle, após a sua confirmação. O CryptoAI não solicita nem envia tokens em seu nome.</p>
          <p className="mt-2 text-xs leading-5 text-slate-400">Alternativas para o token de gás: Chainlink Faucet informa distribuição de 0,5 POL por solicitação na Amoy; Alchemy informa 0,1 POL a cada 24 horas, com critérios de elegibilidade. Esses faucets fornecem POL (e, no caso da Chainlink, LINK), não USDC. A disponibilidade depende do saldo e das regras de cada provedor.</p>
        </section>
        <div className="mb-3 flex items-center gap-2"><Activity size={18} className="text-emerald-300"/><h2 className="font-semibold">Redes testnet EVM</h2></div>
        <div className="grid gap-3 md:grid-cols-2">
          {NETWORKS.map((network) => (
            <article key={network.id} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{network.name}</h3><p className="mt-1 text-xs text-slate-400">Chain ID: {network.id} · Token de gás: {network.symbol}</p></div><span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[10px] font-bold text-emerald-300">TESTNET</span></div>
              <div className="my-4 rounded-xl bg-slate-950/70 p-3"><p className="text-xs text-slate-500">Saldo nativo da carteira</p><p className="mt-1 text-xl font-semibold tabular-nums">{address ? (balances[network.id] ?? "consultando…") : "Conecte a carteira"} <span className="text-sm text-slate-400">{balances[network.id] && balances[network.id] !== "indisponível" ? network.symbol : ""}</span></p></div>
              <div className="flex flex-wrap gap-2"><button onClick={() => void addNetwork(network)} disabled={!address} className="rounded-lg border border-slate-700 px-3 py-2 text-xs hover:bg-white/5 disabled:opacity-40">Adicionar / trocar rede</button><a href={network.faucet} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950">Obter saldo de teste <ExternalLink size={12}/></a><a href={network.explorer} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs hover:bg-white/5">Explorer <ExternalLink size={12}/></a></div>
            </article>
          ))}
        </div>
        <div className="mt-6 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6 text-amber-100"><b>Importante:</b> nunca informe seed phrase ou chave privada em faucets, sites ou no CryptoAI. Use apenas a conexão da carteira. Recomendamos criar uma conta MetaMask separada para testes. Os faucets podem exigir verificação, saldo mínimo em mainnet ou impor limites diários.</div>
      </div>
    </main>
  );
}
