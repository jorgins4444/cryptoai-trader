import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/nvidia-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user && user.app_metadata?.role === "admin" && user.app_metadata?.must_change_password !== true ? user : null;
}
export async function GET() {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("app_secrets").select("updated_at").eq("key", "nvidia_api_key").maybeSingle();
    if (error) throw error;
    const fromDatabase = Boolean(data);
    const fromEnvironment = Boolean(process.env.NVIDIA_API_KEY);
    return NextResponse.json({
      configured: fromDatabase || fromEnvironment,
      source: fromDatabase ? "settings" : fromEnvironment ? "environment" : null,
      updatedAt: data?.updated_at ?? null,
      environmentOverride: fromEnvironment,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("NVIDIA settings read failed:", error);
    return NextResponse.json({ error: "Não foi possível consultar a configuração segura." }, { status: 500 });
  }
}
export async function PUT(request: NextRequest) {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  try {
    const body = await request.json() as { apiKey?: unknown };
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (apiKey.length < 20 || apiKey.length > 500) {
      return NextResponse.json({ error: "Informe uma chave NVIDIA válida (entre 20 e 500 caracteres)." }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.from("app_secrets").upsert({
      key: "nvidia_api_key",
      encrypted_value: encryptSecret(apiKey),
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "key" });
    if (error) throw error;
    return NextResponse.json({ ok: true, configured: true, source: "settings" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("NVIDIA settings save failed:", error);
    return NextResponse.json({ error: "Não foi possível salvar a chave. Verifique a configuração do banco." }, { status: 500 });
  }
}
export async function DELETE() {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("app_secrets").delete().eq("key", "nvidia_api_key");
    if (error) throw error;
    return NextResponse.json({
      ok: true,
      configured: Boolean(process.env.NVIDIA_API_KEY),
      source: process.env.NVIDIA_API_KEY ? "environment" : null,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("NVIDIA settings delete failed:", error);
    return NextResponse.json({ error: "Não foi possível remover a chave salva." }, { status: 500 });
  }
}
