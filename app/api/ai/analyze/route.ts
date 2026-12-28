import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type AnalysisRequest = {
  asset?: unknown;
  marketData?: unknown;
  contractData?: unknown;
};

const MAX_EVIDENCE_LENGTH = 20_000;

export async function POST(request: NextRequest) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Análise de IA indisponível: configure NVIDIA_API_KEY no ambiente do servidor." },
      { status: 503 },
    );
  }

  let body: AnalysisRequest;
  try {
    body = (await request.json()) as AnalysisRequest;
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  if (typeof body.asset !== "string" || body.asset.trim().length === 0 || body.asset.length > 120) {
    return NextResponse.json({ error: "Informe um ativo válido no campo asset." }, { status: 400 });
  }

  const evidence = JSON.stringify({
    asset: body.asset.trim(),
    marketData: body.marketData ?? null,
    contractData: body.contractData ?? null,
  });

  if (evidence.length > MAX_EVIDENCE_LENGTH) {
    return NextResponse.json({ error: "Dados de análise excedem o limite permitido." }, { status: 413 });
  }

  const baseUrl = (process.env.NVIDIA_NIM_BASE_URL ?? "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
  const model = process.env.NVIDIA_GLM_MODEL ?? "z-ai/glm-5.3-flash";

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1400,
        messages: [
          {
            role: "system",
            content: [
              "Você é um analista de pesquisa de criptoativos do CryptoAI Trader.",
              "Analise somente as evidências fornecidas; não invente preços, indicadores, auditorias ou fatos.",
              "Diferencie fatos, inferências e dados ausentes. Aponte riscos, incertezas, liquidez, volatilidade e possíveis sinais de fraude quando houver evidência.",
              "Não prometa lucro, não dê garantias e não trate sua resposta como recomendação financeira.",
              "Finalize com: cenário, fatores favoráveis, riscos, dados que faltam e nível de confiança (baixo, médio ou alto).",
              "Nunca solicite nem processe chaves privadas, seed phrases ou credenciais.",
              "Esta análise é informativa e não pode autorizar ou executar operações.",
            ].join(" "),
          },
          {
            role: "user",
            content: `Analise este ativo com base exclusivamente nestes dados:\n${evidence}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error?.message ?? "O provedor NVIDIA NIM não conseguiu concluir a análise." },
        { status: response.status >= 500 ? 502 : response.status },
      );
    }

    const analysis = data.choices?.[0]?.message?.content;
    if (!analysis) {
      return NextResponse.json({ error: "O modelo não retornou conteúdo de análise." }, { status: 502 });
    }

    return NextResponse.json({
      provider: "NVIDIA NIM",
      model,
      asset: body.asset.trim(),
      analysis,
      disclaimer: "Análise informativa; não é recomendação financeira nem autorização para executar ordens.",
      analyzedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "A análise excedeu o tempo limite."
      : "Falha ao conectar ao provedor NVIDIA NIM.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
