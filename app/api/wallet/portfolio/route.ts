import { NextRequest, NextResponse } from "next/server";
import { decodeFunctionResult, encodeFunctionData, formatUnits, isAddress } from "viem";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
] as const;

const NETWORKS = [
  { chainId: 1, name: "Ethereum", symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com", explorer: "https://etherscan.io", nativeDecimals: 18 },
  { chainId: 56, name: "BNB Smart Chain", symbol: "BNB", rpc: "https://bsc-rpc.publicnode.com", explorer: "https://bscscan.com", nativeDecimals: 18 },
  { chainId: 137, name: "Polygon", symbol: "POL", rpc: "https://polygon-bor-rpc.publicnode.com", explorer: "https://polygonscan.com", nativeDecimals: 18 },
  { chainId: 42161, name: "Arbitrum One", symbol: "ETH", rpc: "https://arbitrum-one-rpc.publicnode.com", explorer: "https://arbiscan.io", nativeDecimals: 18 },
  { chainId: 10, name: "Optimism", symbol: "ETH", rpc: "https://mainnet.optimism.io", explorer: "https://optimistic.etherscan.io", nativeDecimals: 18 },
  { chainId: 8453, name: "Base", symbol: "ETH", rpc: "https://mainnet.base.org", explorer: "https://basescan.org", nativeDecimals: 18 },
  { chainId: 43114, name: "Avalanche C-Chain", symbol: "AVAX", rpc: "https://avalanche-c-chain-rpc.publicnode.com", explorer: "https://snowtrace.io", nativeDecimals: 18 },
] as const;

const TOKENS: Record<number, { symbol: string; name: string; address: `0x${string}`; decimals: number }[]> = {
  1: [
    { symbol: "USDT", name: "Tether USD", address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    { symbol: "USDC", name: "USD Coin", address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
  ],
  56: [
    { symbol: "USDT", name: "Tether USD", address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18 },
    { symbol: "USDC", name: "USD Coin (BSC)", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18 },
    { symbol: "DAI", name: "Dai", address: "0x1AF3F329e8BE154074D8769D1FFa4eE058B1DBc3", decimals: 18 },
  ],
  137: [
    { symbol: "USDT0", name: "Tether USDT0", address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    { symbol: "USDC", name: "USD Coin", address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063", decimals: 18 },
  ],
  42161: [
    { symbol: "USDT", name: "Tether USD", address: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", decimals: 6 },
    { symbol: "USDC", name: "USD Coin", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0xda10009cbd5d07dd0cecc66161fc93d7c9000da1", decimals: 18 },
  ],
  10: [
    { symbol: "USDT0", name: "Tether USDT0", address: "0x01bFF41798a0BcF287b996046Ca68b395DbC1071", decimals: 6 },
    { symbol: "USDC", name: "USD Coin", address: "0x0b2c639c533813f4aa9d7837caf62653d097ff85", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0xda10009cbd5d07dd0cecc66161fc93d7c9000da1", decimals: 18 },
  ],
  8453: [
    { symbol: "USDC", name: "USD Coin", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb", decimals: 18 },
  ],
  43114: [
    { symbol: "USDT", name: "Tether USD", address: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7", decimals: 6 },
    { symbol: "USDC", name: "USD Coin", address: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", decimals: 6 },
    { symbol: "DAI", name: "Dai", address: "0xd586E7F844cEa2F87f50152665BCbc2C279D8d70", decimals: 18 },
  ],
};

async function rpcCall(rpc: string, chainId: number, method: string, params: unknown[]) {
  const response = await fetch(rpc, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: chainId, method, params }),
    cache: "no-store", signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("RPC indisponível");
  const payload = await response.json() as { result?: string; error?: { message?: string } };
  if (payload.error || payload.result === undefined) throw new Error(payload.error?.message ?? "Resposta RPC inválida");
  return payload.result;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "admin" || user.app_metadata?.must_change_password === true) {
    return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  }

  const address = request.nextUrl.searchParams.get("address") ?? "";
  if (!isAddress(address)) return NextResponse.json({ error: "Endereço EVM inválido." }, { status: 400 });

  const admin = createAdminClient();
  const { data: linked, error: linkedError } = await admin.from("admin_wallets")
    .select("id").eq("user_id", user.id).ilike("address", address).is("revoked_at", null).maybeSingle();
  if (linkedError || !linked) return NextResponse.json({ error: "Carteira não vinculada a esta conta." }, { status: 403 });

  const networks = await Promise.all(NETWORKS.map(async (network) => {
    try {
      const nativeRaw = await rpcCall(network.rpc, network.chainId, "eth_getBalance", [address, "latest"]);
      const native = { symbol: network.symbol, name: network.name, balance: formatUnits(BigInt(nativeRaw), network.nativeDecimals), kind: "native" as const };
      const tokens = await Promise.all((TOKENS[network.chainId] ?? []).map(async (token) => {
        try {
          const data = encodeFunctionData({ abi: ABI, functionName: "balanceOf", args: [address as `0x${string}`] });
          const raw = await rpcCall(network.rpc, network.chainId, "eth_call", [{ to: token.address, data }, "latest"]);
          const decoded = decodeFunctionResult({ abi: ABI, functionName: "balanceOf", data: raw as `0x${string}` });
          return { symbol: token.symbol, name: token.name, address: token.address, balance: formatUnits(decoded, token.decimals), decimals: token.decimals, kind: "token" as const, status: "ok" as const };
        } catch {
          return { symbol: token.symbol, name: token.name, address: token.address, balance: null, decimals: token.decimals, kind: "token" as const, status: "unavailable" as const };
        }
      }));
      return { chainId: network.chainId, name: network.name, explorer: network.explorer, native, tokens, status: "ok" as const };
    } catch {
      return { chainId: network.chainId, name: network.name, explorer: network.explorer, native: { symbol: network.symbol, name: network.name, balance: null, kind: "native" as const }, tokens: [], status: "unavailable" as const };
    }
  }));

  const totals: Record<string, number> = {};
  for (const network of networks) {
    if (network.native.balance !== null) totals[network.native.symbol] = (totals[network.native.symbol] ?? 0) + Number(network.native.balance);
    for (const token of network.tokens) if (token.balance !== null) totals[token.symbol] = (totals[token.symbol] ?? 0) + Number(token.balance);
  }

  const coinIds = "ethereum,binancecoin,polygon-ecosystem-token,avalanche-2,tether,usd-coin,dai";
  let prices: Record<string, { usd?: number; brl?: number }> = {};
  try {
    const priceResponse = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coinIds}&vs_currencies=usd,brl`, {
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (priceResponse.ok) prices = await priceResponse.json() as typeof prices;
  } catch {
    prices = {};
  }

  const priceIds: Record<string, string> = {
    ETH: "ethereum", BNB: "binancecoin", POL: "polygon-ecosystem-token",
    AVAX: "avalanche-2", USDT: "tether", USDT0: "tether", USDC: "usd-coin", DAI: "dai",
  };
  let estimatedUsd = 0;
  let estimatedBrl = 0;
  let pricedAssets = 0;
  for (const [symbol, quantity] of Object.entries(totals)) {
    const price = prices[priceIds[symbol]];
    if (price?.usd !== undefined && price?.brl !== undefined) {
      estimatedUsd += quantity * price.usd;
      estimatedBrl += quantity * price.brl;
      pricedAssets += 1;
    }
  }

  return NextResponse.json({
    address, networks, totals,
    valuation: pricedAssets ? { usd: estimatedUsd, brl: estimatedBrl, pricedAssets, updatedAt: new Date().toISOString() } : null,
    updatedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
