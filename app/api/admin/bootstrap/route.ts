import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const expectedToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
  const providedToken = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!expectedToken || !providedToken || expectedToken.length !== providedToken.length) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }
  let mismatch = 0;
  for (let i = 0; i < expectedToken.length; i++) mismatch |= expectedToken.charCodeAt(i) ^ providedToken.charCodeAt(i);
  if (mismatch !== 0) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });

  try {
    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json({ error: "A senha inicial deve ter entre 6 e 128 caracteres." }, { status: 400 });
    }
    const admin = createAdminClient();
    const email = "admin@cryptoai.local";
    const { data: users, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
    if (listError) throw listError;
    if (users.users.some((user) => user.email?.toLowerCase() === email)) {
      return NextResponse.json({ error: "A conta admin já foi provisionada. O link de configuração não pode ser reutilizado." }, { status: 409 });
    }

    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "admin", must_change_password: true },
      user_metadata: { username: "admin" },
    });
    if (error) throw error;

    return NextResponse.json({
      ok: true,
      message: "Administrador inicial criado. Entre com usuário admin e a senha temporária escolhida; a troca será obrigatória.",
    }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Falha ao provisionar administrador inicial:", error);
    return NextResponse.json({ error: "Não foi possível criar o administrador. Confira a chave secreta do Supabase." }, { status: 500 });
  }
}
