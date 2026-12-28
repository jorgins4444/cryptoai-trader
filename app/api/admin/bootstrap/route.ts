import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validToken(request: Request) {
  const expectedToken = process.env.ADMIN_BOOTSTRAP_TOKEN ?? "";
  const url = new URL(request.url);
  const providedToken = request.method === "GET"
    ? url.searchParams.get("token") ?? ""
    : request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "") ?? "";
  if (!expectedToken || !providedToken || expectedToken.length !== providedToken.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expectedToken.length; i++) mismatch |= expectedToken.charCodeAt(i) ^ providedToken.charCodeAt(i);
  return mismatch === 0;
}

async function provisionAdmin(password: string) {
  const admin = createAdminClient();
  const email = "admin@cryptoai.local";
  const { data: users, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
  if (listError) throw listError;
  if (users.users.some((user) => user.email?.toLowerCase() === email)) {
    return { status: 409, body: { error: "A conta admin já existe. O provisionamento não pode ser repetido." } };
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin", must_change_password: true },
    user_metadata: { username: "admin" },
  });
  if (error) throw error;
  return { status: 200, body: { ok: true, userId: data.user.id, username: "admin", message: "Conta administrativa criada. A senha temporária deverá ser alterada no primeiro acesso." } };
}

export async function GET(request: Request) {
  if (!validToken(request)) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  try {
    const result = await provisionAdmin("123456");
    return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Falha ao provisionar administrador inicial:", error);
    return NextResponse.json({ error: "Não foi possível criar o administrador. Confira a configuração do servidor." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!validToken(request)) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  try {
    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json({ error: "A senha inicial deve ter entre 6 e 128 caracteres." }, { status: 400 });
    }
    const result = await provisionAdmin(password);
    return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Falha ao provisionar administrador inicial:", error);
    return NextResponse.json({ error: "Não foi possível criar o administrador. Confira a chave secreta do Supabase." }, { status: 500 });
  }
}
