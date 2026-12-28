import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUPPORTED = new Set(["solana", "sui", "base", "ethereum", "bsc", "polygon", "arbitrum", "optimism", "avalanche"]);
type Profile = { chainId?: string; tokenAddress?: string; url?: string; description?: string; icon?: string };
type Pair = {
  chainId?: string; dexId?: string; url?: string; pairAddress?: string; priceUsd?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { symbol?: string };
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  volume?: { m5?: number; h1?: number; h6?: number; h24?: number };
  txns?: { m5?: { buys?: number; sells?: number }; h1?: { buys?: number; sells?: number }; h24?: { buys?: number; sells?: number } };
  liquidity?: { usd?: number }; fdv?: number; marketCap?: number; pairCreatedAt?: number;
};

function score(pair: Pair) {
  const liquidity = pair.liquidity?.usd ?? 0;
  const volume = pair.volume?.h1 ?? 0;
  const buys = pair.txns?.h1?.buys ?? 0;
  const sells = pair.txns?.h1?.sells ?? 0;
  const change = pair.priceChange?.h1 ?? 0;
  const volumeRatio = liquidity > 0 ? volume / liquidity : 0;
  const buyRatio = buys + sells > 0 ? buys / (buys + sells) : 0.5;
  let points = 0;
  if (liquidity >= 100000) points += 25; else if (liquidity >= 25000) points += 18; else if (liquidity >= 5000) points += 10;
  if (volumeRatio >= 0.5) points += 20; else if (volumeRatio >= 0.15) points += 14; else if (volumeRatio >= 0.05) points += 8;
  if (buyRatio >= 0.65) points += 20; else if (buyRatio >= 0.55) points += 12;
  if (change > 0 && change <= 20) points += 15; else if (change > 20 && change <= 50) points += 8;
  if ((pair.txns?.h1?.buys ?? 0) + (pair.txns?.h1?.sells ?? 0) >= 30) points += 10;
  if (liquidity < 5000 || sells > buys * 2 || change > 100) points -= 20;
  return Math.max(0, Math.min(100, points));
}

export async function GET() {
  try {
    const response = await fetch("https://api.dexscreener.com/token-profiles/latest/v1", {
      headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`DEX Screener HTTP ${response.status}`);
    const profiles = await response.json() as Profile[];
    const selected = (Array.isArray(profiles) ? profiles : [])
      .filter((p) => p.chainId && SUPPORTED.has(p.chainId.toLowerCase()) && p.tokenAddress)
      .slice(0, 30);
    const byChain = new Map<string, string[]>();
    for (const p of selected) {
      const chain = p.chainId!.toLowerCase();
      const list = byChain.get(chain) ?? [];
      if (list.length < 8) list.push(p.tokenAddress!);
      byChain.set(chain, list);
    }
    const batches = await Promise.all([...byChain.entries()].map(async ([chain, addresses]) => {
      const url = `https://api.dexscreener.com/tokens/v1/${encodeURIComponent(chain)}/${addresses.map(encodeURIComponent).join(",")}`;
      const result = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!result.ok) return [] as Pair[];
      const data = await result.json();
      return Array.isArray(data) ? data as Pair[] : [];
    }));
    const pairs = batches.flat().filter((p) => (p.liquidity?.usd ?? 0) >= 3000);
    const unique = new Map<string, Pair>();
    for (const pair of pairs) {
      const key = pair.pairAddress ?? pair.baseToken?.address ?? "";
      if (!key) continue;
      const old = unique.get(key);
      if (!old || (pair.liquidity?.usd ?? 0) > (old.liquidity?.usd ?? 0)) unique.set(key, pair);
    }
    const opportunities = [...unique.values()].map((pair) => ({
      ...pair, opportunityScore: score(pair),
      signals: [
        (pair.volume?.h1 ?? 0) / Math.max(pair.liquidity?.usd ?? 0, 1) >= 0.15 ? "Volume acelerando" : null,
        (pair.txns?.h1?.buys ?? 0) > (pair.txns?.h1?.sells ?? 0) ? "Compras acima das vendas" : null,
        (pair.priceChange?.h1 ?? 0) > 0 ? "Momentum positivo" : null,
        (pair.liquidity?.usd ?? 0) < 10000 ? "Liquidez baixa" : null,
      ].filter(Boolean),
    })).sort((a, b) => b.opportunityScore - a.opportunityScore).slice(0, 25);
    return NextResponse.json({ opportunities, count: opportunities.length, source: "DEX Screener", fetchedAt: new Date().toISOString(), mode: "heuristic-screening" }, {
      headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=30" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao monitorar oportunidades.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
