export type ChainId = "solana" | "sui" | "base" | "ethereum" | "bsc" | "polygon" | "arbitrum" | "optimism" | "avalanche";

export const CHAINS: { id: ChainId; name: string; ticker: string; status: "active" | "planned"; feeNote: string }[] = [
  { id: "solana", name: "Solana", ticker: "SOL", status: "active", feeNote: "Low network fees; priority fees may apply." },
  { id: "bsc", name: "BNB Smart Chain", ticker: "BNB", status: "active", feeNote: "BSC gas fees apply." },
  { id: "polygon", name: "Polygon PoS", ticker: "POL", status: "active", feeNote: "Polygon gas fees apply." },
  { id: "ethereum", name: "Ethereum", ticker: "ETH", status: "active", feeNote: "Ethereum gas fees vary." },
  { id: "arbitrum", name: "Arbitrum One", ticker: "ETH", status: "active", feeNote: "Layer-2 fees vary." },
  { id: "optimism", name: "Optimism", ticker: "ETH", status: "active", feeNote: "Layer-2 fees vary." },
  { id: "avalanche", name: "Avalanche C-Chain", ticker: "AVAX", status: "active", feeNote: "Avalanche gas fees apply." },
  { id: "base", name: "Base", ticker: "ETH", status: "active", feeNote: "Layer-2 fees vary." },
  { id: "sui", name: "Sui", ticker: "SUI", status: "planned", feeNote: "Sui market scanner integration pending." },
];

export const DEXSCREENER_CHAIN_IDS: Record<ChainId, string> = {
  solana: "solana", sui: "sui", base: "base", ethereum: "ethereum", bsc: "bsc",
  polygon: "polygon", arbitrum: "arbitrum", optimism: "optimism", avalanche: "avax",
};
