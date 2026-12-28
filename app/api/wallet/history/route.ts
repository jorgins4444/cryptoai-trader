import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPLORERS = [
  { chainId: 1, name: "Ethereum", symbol: "ETH", base: "https://eth.blockscout.com" },
  { chainId: 137, name: "Polygon", symbol: "POL", base: "https://polygon.blockscout.com" },
  { chainId: 42161, name: "Arbitrum One", symbol: "ETH", base: "https://arbitrum.blockscout.com" },
  { chainId: 10, name: "Optimism", symbol: "ETH", base: "https://optimism.blockscout.com" },
  { chainId: 8453, name: "Base", symbol: "ETH", base: "https://base.blockscout.com" },
];

type ExplorerItem = {
  transaction_hash?: string;
  hash?: string;
  timestamp?: string;
  from?: { hash?: string };
  to?: { hash?: string };
  value?: string;
  total?: { value?: string };
  token?: { symbol?: string; name?: string; decimals?: string };
  type?: string;
};

async function readItems(url: string): Promise<ExplorerItem[]> {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!response.ok) return [];
    const payload = await response.json() as { items?: ExplorerItem[] };
    return Array.isArray(payload.items) ? payload.items : [];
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
    const [nativeItems, tokenItems] = await Promise.all([
      readItems(`${network.base}/api/v2/addresses/${address}/transactions`),
      readItems(`${network.base}/api/v2/addresses/${address}/token-transfers`),
    ]);
    const native = nativeItems.map((item) => ({
      chainId: network.chainId, network: network.name, kind: "native",
      hash: item.hash ?? item.transaction_hash ?? "", timestamp: item.timestamp ?? null,
      from: item.from?.hash ?? "", to: item.to?.hash ?? "",
      value: item.value ?? "0", symbol: network.symbol, decimals: 18,
    }));
    const tokens = tokenItems.map((item) => ({
      chainId: network.chainId, network: network.name, kind: "token",
      hash: item.transaction_hash ?? item.hash ?? "", timestamp: item.timestamp ?? null,
      from: item.from?.hash ?? "", to: item.to?.hash ?? "",
      value: item.total?.value ?? item.value ?? "0",
      symbol: item.token?.symbol ?? "TOKEN", tokenName: item.token?.name ?? "Token",
      decimals: Number(item.token?.decimals ?? 18),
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
    unsupportedNetworks: [{ chainId: 56, network: "BNB Smart Chain", reason: "Explorador compatível ainda não configurado" }, { chainId: 43114, network: "Avalanche C-Chain", reason: "Explorador compatível ainda não configurado" }],
    updatedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
