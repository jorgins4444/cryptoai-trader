import { NextResponse } from "next/server";
import { getAddress, isAddress, verifyMessage } from "viem";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== "admin" || user.app_metadata?.must_change_password === true) {
    return NextResponse.json({ error: "Sessão administrativa necessária." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as {
    challengeId?: string; address?: string; chainId?: number; message?: string; signature?: `0x${string}`;
  } | null;
  if (!body?.challengeId || !body.address || !body.message || !body.signature ||
      !Number.isSafeInteger(body.chainId) || !isAddress(body.address) ||
      !/^0x[0-9a-fA-F]{130}$/.test(body.signature)) {
    return NextResponse.json({ error: "Dados de assinatura inválidos." }, { status: 400 });
  }

  const address = getAddress(body.address);
  const chainId = Number(body.chainId);
  if (chainId <= 0) return NextResponse.json({ error: "Rede EVM inválida." }, { status: 400 });

  const admin = createAdminClient();
  const { data: challenge, error: challengeError } = await admin
    .from("admin_wallet_challenges")
    .select("id, nonce, message, expires_at, used_at")
    .eq("id", body.challengeId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (challengeError || !challenge || challenge.used_at ||
      new Date(challenge.expires_at).getTime() <= Date.now() ||
      challenge.message !== body.message || !challenge.message.includes(`Nonce: ${challenge.nonce}`)) {
    return NextResponse.json({ error: "Desafio expirado, inválido ou já utilizado. Tente novamente." }, { status: 400 });
  }

  let valid = false;
  try {
    valid = await verifyMessage({ address, message: challenge.message, signature: body.signature });
  } catch {
    valid = false;
  }
  if (!valid) return NextResponse.json({ error: "A assinatura não corresponde ao endereço informado." }, { status: 401 });

  const { data: consumed, error: consumeError } = await admin
    .from("admin_wallet_challenges")
    .update({ used_at: new Date().toISOString() })
    .eq("id", challenge.id)
    .is("used_at", null)
    .select("id")
    .maybeSingle();

  if (consumeError || !consumed) {
    return NextResponse.json({ error: "Este desafio já foi utilizado. Gere uma nova assinatura." }, { status: 409 });
  }

  const normalized = address.toLowerCase();
  const { data: existing, error: lookupError } = await admin
    .from("admin_wallets")
    .select("id, user_id")
    .eq("chain_id", chainId)
    .eq("address", normalized)
    .is("revoked_at", null)
    .maybeSingle();

  if (lookupError) return NextResponse.json({ error: "Falha ao consultar autorização existente." }, { status: 500 });
  if (existing && existing.user_id !== user.id) {
    return NextResponse.json({ error: "Esta carteira já está vinculada a outra conta." }, { status: 409 });
  }

  const { error: saveError } = await admin.from("admin_wallets").upsert({
    user_id: user.id,
    address: normalized,
    chain_id: chainId,
    label: "MetaMask / EVM",
    revoked_at: null
  }, { onConflict: "chain_id,address" });

  if (saveError) return NextResponse.json({ error: "Assinatura validada, mas não foi possível salvar o vínculo." }, { status: 500 });

  return NextResponse.json({
    success: true,
    address,
    chainId,
    permissions: {
      administrator: true,
      viewWallet: true,
      prepareTrades: true,
      executeTransactions: "requires_wallet_signature",
      transfers: "requires_explicit_wallet_signature",
      unlimitedApprovals: false
    }
  });
}
