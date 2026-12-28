import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "admin" || user.app_metadata?.must_change_password === true) {
    return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  }
  const admin = createAdminClient();
  const { data, error } = await admin.from("admin_wallets")
    .select("id,address,chain_id,label,created_at")
    .eq("user_id", user.id).is("revoked_at", null).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Não foi possível carregar as carteiras." }, { status: 500 });
  return NextResponse.json({ wallets: data ?? [] });
}
