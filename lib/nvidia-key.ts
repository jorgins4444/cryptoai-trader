import "server-only";
import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const SECRET_NAME = "nvidia_api_key";
const ZAI_SECRET_NAME = "zai_api_key";
function encryptionKey() {
  const master = process.env.SUPABASE_SECRET_KEY;
  if (!master) throw new Error("SUPABASE_SECRET_KEY não configurada.");
  return createHash("sha256").update(master).digest();
}
export function encryptSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptSecret(value: string) {
  const [iv, tag, payload] = value.split(".");
  if (!iv || !tag || !payload) throw new Error("Segredo armazenado em formato inválido.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(payload, "base64")), decipher.final()]).toString("utf8");
}
export async function getZaiApiKey() {
  const admin = createAdminClient();
  const { data, error } = await admin.from("app_secrets").select("encrypted_value").eq("key", ZAI_SECRET_NAME).maybeSingle();
  if (error) throw new Error("Não foi possível ler as configurações seguras da Z.ai.");
  if (data?.encrypted_value) return decryptSecret(data.encrypted_value);
  return process.env.ZAI_API_KEY ?? null;
}
export async function getNvidiaApiKey() {
  const admin = createAdminClient();
  const { data, error } = await admin.from("app_secrets").select("encrypted_value").eq("key", SECRET_NAME).maybeSingle();
  if (error) throw new Error("Não foi possível ler as configurações seguras da NVIDIA.");
  if (data?.encrypted_value) return decryptSecret(data.encrypted_value);
  return process.env.NVIDIA_API_KEY ?? null;
}
