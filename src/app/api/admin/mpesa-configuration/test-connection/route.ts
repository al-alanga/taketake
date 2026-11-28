import { constants, publicEncrypt } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

async function requireAdmin() {
  const userClient = await createClient();
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return { response: noStoreJson({ error: "authentication_required" }, { status: 401 }) };
  const { data: admin, error: adminError } = await userClient.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (adminError || !admin) return { response: noStoreJson({ error: "platform_admin_required" }, { status: 403 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { response: noStoreJson({ error: "server_configuration_unavailable" }, { status: 503 }) };
  return { admin: createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) };
}

function toPublicKey(value: string) {
  if (value.includes("-----BEGIN PUBLIC KEY-----")) return value;
  const body = value.replace(/\s+/g, "");
  return `-----BEGIN PUBLIC KEY-----\n${body.match(/.{1,64}/g)?.join("\n") ?? body}\n-----END PUBLIC KEY-----`;
}

export async function POST() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { data: config, error } = await auth.admin.rpc("admin_get_mpesa_runtime_credentials");
  if (error || !config?.credentials?.api_key || !config?.credentials?.public_key) {
    return noStoreJson({ error: "mpesa_not_configured", message: "Guarde as credenciais e active a integração antes de testar." }, { status: 409 });
  }
  try {
    const encryptedKey = publicEncrypt({
      key: toPublicKey(config.credentials.public_key),
      padding: constants.RSA_PKCS1_PADDING,
    }, Buffer.from(config.credentials.api_key, "utf8")).toString("base64");
    const prefix = config.environment === "sandbox" ? "/sandbox" : "/openapi";
    const endpoint = `https://${config.api_host}:18352${prefix}/ipg/v2/vodacomMZ/getSession/`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${encryptedKey}`,
        Origin: config.api_origin,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({}),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const raw = await response.text();
    let providerResponse: Record<string, unknown> = {};
    try { providerResponse = JSON.parse(raw) as Record<string, unknown>; } catch { /* provider may return text */ }
    const providerCode = String(providerResponse.output_ResponseCode ?? providerResponse.responseCode ?? "");
    const sessionPresent = Boolean(providerResponse.output_SessionID ?? providerResponse.sessionId ?? providerResponse.SessionID);
    const successful = response.ok && (sessionPresent || providerCode === "INS-0" || providerCode === "0");
    return noStoreJson({
      success: successful,
      environment: config.environment,
      httpStatus: response.status,
      message: successful
        ? "Ligação à API M-Pesa estabelecida. Nenhum pagamento foi iniciado."
        : "A API respondeu, mas não confirmou a criação de sessão. Confirme credenciais, host, Origin e permissões no portal M-Pesa.",
      providerCode: providerCode || undefined,
    }, { status: successful ? 200 : 502, headers: { "Cache-Control": "no-store" } });
  } catch {
    return noStoreJson({
      success: false,
      environment: config.environment,
      message: "Não foi possível estabelecer a ligação à API M-Pesa. Verifique host, credenciais e acesso de rede.",
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}