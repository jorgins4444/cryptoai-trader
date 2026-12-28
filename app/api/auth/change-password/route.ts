import { NextResponse } from "next/server";
import { createClient as createUserClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createUserClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user || user.app_metadata?.role !== "admin" || user.app_metadata?.must_change_password !== true) {
      return NextResponse.json({ error: "Sessão administrativa inválida." }, { status: 401 });
    }

    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 12 || password.length > 128) {
      return NextResponse.json({ error: "A senha deve ter entre 12 e 128 caracteres." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      password,
      app_metadata: { ...user.app_metadata, role: "admin", must_change_password: false, password_changed_at: new Date().toISOString() },
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Falha ao trocar senha administrativa:", error);
    return NextResponse.json({ error: "Não foi possível trocar a senha. Verifique a configuração do servidor." }, { status: 500 });
  }
}
