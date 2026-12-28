import { NextRequest, NextResponse } from "next/server";
import { searchPairs } from "@/lib/market";
import { CHAINS, type ChainId } from "@/lib/chains";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "SOL";
  const chain = (request.nextUrl.searchParams.get("chain") ?? "solana") as ChainId;

  if (!CHAINS.some((item) => item.id === chain)) {
    return NextResponse.json({ error: "Unsupported chain." }, { status: 400 });
  }
  if (query.length > 80) {
    return NextResponse.json({ error: "Search query is too long." }, { status: 400 });
  }

  try {
    const pairs = await searchPairs(chain, query);
    return NextResponse.json({
      chain,
      query,
      count: pairs.length,
      pairs,
      source: "DexScreener",
      fetchedAt: new Date().toISOString(),
    }, {
      headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Market data unavailable.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
