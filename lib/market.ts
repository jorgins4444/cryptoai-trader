import { DEXSCREENER_CHAIN_IDS, type ChainId } from "./chains";

export type MarketPair = {
  chainId: string;
  dexId: string;
  pairAddress: string;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  priceChange?: { h1?: number; h6?: number; h24?: number };
  volume?: { h24?: number; h6?: number; h1?: number };
  liquidity?: { usd?: number };
  fdv?: number;
  pairCreatedAt?: number;
  url?: string;
};

export async function searchPairs(chain: ChainId, query: string): Promise<MarketPair[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const endpoint = `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(cleanQuery)}`;
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    next: { revalidate: 20 },
  });

  if (!response.ok) throw new Error(`Market provider returned HTTP ${response.status}`);
  const payload = (await response.json()) as { pairs?: MarketPair[] };
  const expectedChain = DEXSCREENER_CHAIN_IDS[chain];

  return (payload.pairs ?? [])
    .filter((pair) => pair.chainId?.toLowerCase() === expectedChain)
    .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))
    .slice(0, 30);
}
