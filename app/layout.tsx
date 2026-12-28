import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CryptoAI Trader",
  description: "Multi-chain crypto market intelligence and paper trading research platform.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
