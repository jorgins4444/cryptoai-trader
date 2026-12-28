import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "admin" || user.app_metadata?.must_change_password === true) {
    return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as { chainId?: number };
  if (!Number.isSafeInteger(body.chainId) || Number(body.chainId) <= 0) {
    return NextResponse.json({ error: "Informe uma rede EVM válida." }, { status: 400 });
  }
  const nonce = randomBytes(24).toString("hex");
  const url = new URL(request.url);
  const domain = url.host;
  const origin = url.origin;
  const issuedAt = new Date().toISOString();
  const expirationTime = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const message = [
    `${domain} deseja vincular sua carteira ao CryptoAI Trader:`,
    user.id,
    "",
    "Ação: Vincular carteira EVM à conta administrativa",
    `URI: ${origin}/seguranca`,
    "Versão: 1",
    `Chain ID: ${body.chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expirationTime}`,
    "",
    "Esta assinatura comprova controle da carteira. Não autoriza compras, vendas, transferências ou gastos."
  ].join("\n");

  const admin = createAdminClient();
  const { data, error } = await admin.from("admin_wallet_challenges").insert({
    user_id: user.id, nonce, message, expires_at: expirationTime
  }).select("id").single();

  if (error || !data) {
    return NextResponse.json({ error: "Não foi possível iniciar a verificação da carteira." }, { status: 500 });
  }

  return NextResponse.json({ challengeId: data.id, nonce, message, expiresAt: expirationTime });
}
