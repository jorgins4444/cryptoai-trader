# CryptoAI Trader

Multi-chain cryptocurrency market intelligence platform. The first release focuses on market discovery, risk analysis and paper trading. **No live trading or wallet signing is enabled.**

## Current scope

- Solana, Sui and Base network registry
- Market-pair discovery through the public DexScreener API
- Liquidity, volume and price-movement overview
- Initial risk flags and research workflow
- Paper-trading foundation
- Supabase/PostgreSQL persistence planned
- AI analysis planned as an explainable research assistant, not an execution authority

## Stack

- Next.js App Router, React and TypeScript
- Tailwind CSS
- Supabase (database integration to follow)
- Public market-data endpoints

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment variables

See `.env.example`. Never commit secrets, private keys, seed phrases, service-role keys or exchange credentials.

## Safety

This project is research software. Market data may be delayed or incomplete. Contract checks are heuristic and are not security audits. Paper-trading results do not guarantee live performance. Live trading, wallet connections and transaction signing are intentionally disabled.

## License

Private project ownership remains with the repository owner. Add a license only after deciding the intended distribution model.
