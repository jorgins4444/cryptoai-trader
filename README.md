# CryptoAI Trader

Multi-chain cryptocurrency market intelligence platform. The first release focuses on market discovery, risk analysis and paper trading. **No live trading or wallet signing is enabled.**

## Current scope

- Solana, Sui and Base network registry
- Market-pair discovery through the public DexScreener API
- Liquidity, volume and price-movement overview
- Initial risk flags and research workflow
- Paper-trading foundation
- Supabase/PostgreSQL persistence planned
- NVIDIA GLM-5.3-Flash integration endpoint (NVIDIA NIM, API key required)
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

This project is research software. Market data may be delayed or incomplete. Contract checks are heuristic and are not security audits. Paper-trading results do not guarantee live performance. Live trading, wallet connections and transaction signing are intentionally disabled.

## License

Private project ownership remains with the repository owner. Add a license only after deciding the intended distribution model.
