import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const expectedToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
  const providedToken = new URL(request.url).searchParams.get("token");
  if (!expectedToken || !providedToken || expectedToken.length !== providedToken.length) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }
  let matches = 0;
  for (let i = 0; i < expectedToken.length; i++) matches |= expectedToken.charCodeAt(i) ^ providedToken.charCodeAt(i);
  if (matches !== 0) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });

  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!initialPassword || !process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "Configuração administrativa incompleta." }, { status: 503 });
  }

  try {
    const admin = createAdminClient();
    const email = "admin@cryptoai.local";
    const { data: users, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
    if (listError) throw listError;
    const existing = users.users.find((user) => user.email?.toLowerCase() === email);
    const attributes = {
      password: initialPassword,
      email_confirm: true,
      app_metadata: { role: "admin", must_change_password: true },
      user_metadata: { username: "admin" },
    };
    const result = existing
      ? await admin.auth.admin.updateUserById(existing.id, attributes)
      : await admin.auth.admin.createUser({ email, ...attributes });
    if (result.error) throw result.error;

    return NextResponse.json({
      ok: true,
      message: "Administrador inicial configurado. Faça login com usuário admin e senha temporária 123456; a troca será obrigatória.",
    }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Falha ao provisionar administrador inicial:", error);
    return NextResponse.json({ error: "Não foi possível criar o administrador. Confira a chave secreta do Supabase." }, { status: 500 });
  }
}
