import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createUserClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const sessionClient = await createUserClient();
    const { data: { user }, error: userError } = await sessionClient.auth.getUser();
    if (userError || !user || user.app_metadata?.role !== "admin") {
      return NextResponse.json({ error: "Sessão administrativa inválida." }, { status: 401 });
    }

    const body = await request.json();
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const password = typeof body.password === "string" ? body.password : "";
    const mustChangePassword = user.app_metadata?.must_change_password === true;
    if (!mustChangePassword && !currentPassword) return NextResponse.json({ error: "Informe a senha atual." }, { status: 400 });
    if (password.length < 12 || password.length > 128) {
      return NextResponse.json({ error: "A nova senha deve ter entre 12 e 128 caracteres." }, { status: 400 });
    }
    if (currentPassword === password) {
      return NextResponse.json({ error: "A nova senha deve ser diferente da senha atual." }, { status: 400 });
    }

    if (!mustChangePassword) {
      const verifier = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } }
      );
      const { data: verified, error: verifyError } = await verifier.auth.signInWithPassword({ email: user.email!, password: currentPassword });
      if (verifyError || verified.user?.id !== user.id) {
        return NextResponse.json({ error: "A senha atual está incorreta." }, { status: 400 });
      }
    }

    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      password,
      app_metadata: { ...user.app_metadata, role: "admin", must_change_password: false, password_changed_at: new Date().toISOString() },
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, message: "Senha alterada com sucesso." }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Falha ao trocar senha administrativa:", error);
    return NextResponse.json({ error: "Não foi possível trocar a senha. Verifique a configuração do servidor." }, { status: 500 });
  }
}
