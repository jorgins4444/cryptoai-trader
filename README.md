# CryptoAI Trader

Multi-chain cryptocurrency market intelligence platform. The first release focuses on market discovery, risk analysis and paper trading. **Automated trading is not enabled. Wallet transactions require explicit approval in MetaMask.**

## Current scope

- Solana, Sui and Base network registry
- Market-pair discovery through the public DexScreener API
- Liquidity, volume and price-movement overview
- Initial risk flags and research workflow
- Paper-trading foundation
- Supabase/PostgreSQL persistence planned
- NVIDIA GLM-5.3-Flash integration endpoint (NVIDIA NIM, API key required)
- MetaMask wallet linking with signed nonce challenge and server-side verification
- EVM native balances across Ethereum, BNB Chain, Polygon, Arbitrum, Optimism, Base and Avalanche
- Initial ERC-20 stablecoin balance watchlist (USDT/USDT0, USDC and DAI)
- Consolidated token quantities and indicative BRL/USD valuation when public prices are available
- On-chain transaction history from supported public explorers
- Deposit address display and native-asset withdrawals submitted for explicit MetaMask confirmation
- AI analysis designed as an explainable research assistant, not an execution authority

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

See `.env.example`. To enable NVIDIA GLM analysis, configure `NVIDIA_API_KEY` in the server environment (Vercel Project Settings → Environment Variables). The default model is `z-ai/glm-5.3-flash`; `NVIDIA_GLM_MODEL` can select another model published in NVIDIA's NIM API catalog. `NVIDIA_NIM_BASE_URL` defaults to `https://integrate.api.nvidia.com/v1`. The key is server-side only and must never use a `NEXT_PUBLIC_` prefix. Never commit secrets, private keys, seed phrases, service-role keys or exchange credentials.

### AI analysis endpoint

`POST /api/ai/analyze` accepts JSON with an `asset` string and optional `marketData` and `contractData` objects. It sends the supplied evidence to NVIDIA NIM using an OpenAI-compatible chat-completions request and returns the model's research analysis. It does not execute trades or create orders. The endpoint returns `503` until `NVIDIA_API_KEY` is configured.

## Safety

This project is research software. Market data may be delayed or incomplete. Contract checks are heuristic and are not security audits. Paper-trading results do not guarantee live performance. Automated trading and token transfers are not enabled. MetaMask linking signs an authentication message only. Native-asset withdrawals can be initiated from the wallet panel and are broadcast only after explicit wallet confirmation. The app never stores private keys or seed phrases.

## License

Private project ownership remains with the repository owner. Add a license only after deciding the intended distribution model.
