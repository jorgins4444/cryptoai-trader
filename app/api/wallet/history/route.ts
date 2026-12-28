import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPLORERS = [
  { chainId: 1, name: "Ethereum", symbol: "ETH", mode: "routescan", base: "https://api.routescan.io/v2/network/mainnet/evm/1/etherscan/api" },
  { chainId: 137, name: "Polygon", symbol: "POL", base: "https://polygon.blockscout.com" },
  { chainId: 42161, name: "Arbitrum One", symbol: "ETH", base: "https://arbitrum.blockscout.com" },
  { chainId: 10, name: "Optimism", symbol: "ETH", base: "https://optimism.blockscout.com" },
  { chainId: 8453, name: "Base", symbol: "ETH", base: "https://base.blockscout.com" },
  { chainId: 43114, name: "Avalanche C-Chain", symbol: "AVAX", mode: "routescan", base: "https://api.routescan.io/v2/network/mainnet/evm/43114/etherscan/api" },
];

type ExplorerItem = {
  transaction_hash?: string;
  hash?: string;
  timestamp?: string;
  from?: { hash?: string } | string;
  to?: { hash?: string } | string;
  value?: string;
  total?: { value?: string };
  token?: { symbol?: string; name?: string; decimals?: string };
  type?: string;
  timeStamp?: string;
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
};

async function readItems(url: string): Promise<ExplorerItem[]> {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!response.ok) return [];
    const payload = await response.json() as { items?: ExplorerItem[]; result?: ExplorerItem[]; status?: string };
    if (Array.isArray(payload.items)) return payload.items;
    if (payload.status === "1" && Array.isArray(payload.result)) return payload.result;
    return [];
  } catch {
    return [];
  }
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
  const { data: linked, error } = await admin.from("admin_wallets")
    .select("id").eq("user_id", user.id).ilike("address", address).is("revoked_at", null).maybeSingle();
  if (error || !linked) return NextResponse.json({ error: "Carteira não vinculada a esta conta." }, { status: 403 });

  const perNetwork = await Promise.all(EXPLORERS.map(async (network) => {
    const nativeUrl = network.mode === "routescan"
      ? `${network.base}?module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&page=1&offset=50&sort=desc`
      : `${network.base}/api/v2/addresses/${address}/transactions`;
    const tokenUrl = network.mode === "routescan"
      ? `${network.base}?module=account&action=tokentx&address=${address}&startblock=0&endblock=99999999&page=1&offset=50&sort=desc`
      : `${network.base}/api/v2/addresses/${address}/token-transfers`;
    const [nativeItems, tokenItems] = await Promise.all([readItems(nativeUrl), readItems(tokenUrl)]);
    const native = nativeItems.map((item) => ({
      chainId: network.chainId, network: network.name, kind: "native",
      hash: item.hash ?? item.transaction_hash ?? "", timestamp: item.timestamp ?? (item.timeStamp ? new Date(Number(item.timeStamp) * 1000).toISOString() : null),
      from: typeof item.from === "string" ? item.from : item.from?.hash ?? "", to: typeof item.to === "string" ? item.to : item.to?.hash ?? "",
      value: item.value ?? "0", symbol: network.symbol, decimals: 18,
    }));
    const tokens = tokenItems.map((item) => ({
      chainId: network.chainId, network: network.name, kind: "token",
      hash: item.transaction_hash ?? item.hash ?? "", timestamp: item.timestamp ?? (item.timeStamp ? new Date(Number(item.timeStamp) * 1000).toISOString() : null),
      from: typeof item.from === "string" ? item.from : item.from?.hash ?? "", to: typeof item.to === "string" ? item.to : item.to?.hash ?? "",
      value: item.total?.value ?? item.value ?? "0",
      symbol: item.token?.symbol ?? item.tokenSymbol ?? "TOKEN", tokenName: item.token?.name ?? item.tokenName ?? "Token",
      decimals: Number(item.token?.decimals ?? item.tokenDecimal ?? 18),
    }));
    return { chainId: network.chainId, network: network.name, supported: true, items: [...native, ...tokens] };
  }));

  const items = perNetwork.flatMap((network) => network.items)
    .filter((item) => item.hash)
    .sort((a, b) => new Date(b.timestamp ?? 0).getTime() - new Date(a.timestamp ?? 0).getTime())
    .slice(0, 100);
  return NextResponse.json({
    address,
    items,
    networks: perNetwork.map(({ chainId, network, supported }) => ({ chainId, network, supported })),
    unsupportedNetworks: [{ chainId: 56, network: "BNB Smart Chain", reason: "API pública compatível não disponível no momento" }],
    updatedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
