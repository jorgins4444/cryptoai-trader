export type ChainId = "solana" | "sui" | "base";

export const CHAINS: { id: ChainId; name: string; ticker: string; status: "active" | "planned"; feeNote: string }[] = [
  { id: "solana", name: "Solana", ticker: "SOL", status: "active", feeNote: "Low network fees; priority fees may apply." },
  { id: "sui", name: "Sui", ticker: "SUI", status: "planned", feeNote: "Low fees; sponsored transactions depend on provider support." },
  { id: "base", name: "Base", ticker: "ETH", status: "planned", feeNote: "Layer-2 fees vary with network conditions." },
];

export const DEXSCREENER_CHAIN_IDS: Record<ChainId, string> = {
  solana: "solana",
  sui: "sui",
  base: "base",
};
