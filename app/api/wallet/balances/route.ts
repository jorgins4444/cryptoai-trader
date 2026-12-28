import { NextRequest, NextResponse } from "next/server";
import { formatEther, isAddress } from "viem";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NETWORKS = [
  { chainId: 1, name: "Ethereum", symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com" },
  { chainId: 56, name: "BNB Smart Chain", symbol: "BNB", rpc: "https://bsc-rpc.publicnode.com" },
  { chainId: 137, name: "Polygon", symbol: "POL", rpc: "https://polygon-bor-rpc.publicnode.com" },
  { chainId: 42161, name: "Arbitrum One", symbol: "ETH", rpc: "https://arbitrum-one-rpc.publicnode.com" },
  { chainId: 10, name: "Optimism", symbol: "ETH", rpc: "https://mainnet.optimism.io" },
  { chainId: 8453, name: "Base", symbol: "ETH", rpc: "https://mainnet.base.org" },
  { chainId: 43114, name: "Avalanche C-Chain", symbol: "AVAX", rpc: "https://avalanche-c-chain-rpc.publicnode.com" },
] as const;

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
  if (linkedError || !linked) return NextResponse.json({ error: "Esta carteira não está vinculada à conta administrativa." }, { status: 403 });

  const balances = await Promise.all(NETWORKS.map(async (network) => {
    try {
      const response = await fetch(network.rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: network.chainId, method: "eth_getBalance", params: [address, "latest"] }),
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) throw new Error("RPC indisponível");
      const payload = await response.json() as { result?: string; error?: { message?: string } };
      if (!payload.result || payload.error) throw new Error(payload.error?.message ?? "Resposta inválida da rede");
      return { chainId: network.chainId, name: network.name, symbol: network.symbol, balance: formatEther(BigInt(payload.result)), status: "ok" as const };
    } catch {
      return { chainId: network.chainId, name: network.name, symbol: network.symbol, balance: null, status: "unavailable" as const };
    }
  }));

  return NextResponse.json({ address, balances, updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
