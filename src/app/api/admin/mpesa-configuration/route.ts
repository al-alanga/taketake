import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

function logRpcFailure(operation: "read" | "read-fallback" | "save", requestId: string, error: { code?: string; status?: number; message?: string }) {
  // Never log request bodies, API keys, public keys, or raw database error details.
  // The short generic message helps distinguish missing RPC/schema-cache issues
  // from Vault permission failures without including SQL parameters.
  const safeMessage = (error.message ?? "unknown").replace(/[^a-zA-Z0-9 _.:/-]/g, "").slice(0, 180);
  console.error("[mpesa-configuration] RPC failed", {
    operation,
    requestId,
    code: error.code ?? "unknown",
    status: error.status ?? null,
    message: safeMessage,
  });
}

async function requireAdmin() {
  const userClient = await createClient();
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return { response: noStoreJson({ error: "authentication_required" }, { status: 401 }) };
  const { data: admin, error: adminError } = await userClient.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (adminError || !admin) return { response: noStoreJson({ error: "platform_admin_required" }, { status: 403 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { response: noStoreJson({ error: "server_configuration_unavailable" }, { status: 503 }) };
  return { user, admin: createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) };
}

export async function GET() {
  const requestId = randomUUID();
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.admin.rpc("admin_get_mpesa_configuration");
  if (!error) {
    return noStoreJson(data ?? { configured: false, enabled: false }, { headers: { "Cache-Control": "no-store" } });
  }

  // Fallback to a direct, allow-listed read. This avoids a stale PostgREST
  // function cache from making the admin panel unusable, while never selecting
  // the Vault secret or credentials_secret_id.
  logRpcFailure("read", requestId, error);
  const { data: row, error: tableError } = await auth.admin
    .from("mpesa_configuration")
    .select("environment,service_provider_code,api_host,api_origin,country,currency,enabled,updated_at,credentials_secret_id")
    .eq("id", true)
    .maybeSingle();
  if (tableError) {
    logRpcFailure("read-fallback", requestId, tableError);
    return noStoreJson({ error: "configuration_read_failed", requestId }, { status: 500 });
  }
  return noStoreJson(row ? {
    configured: Boolean(row.credentials_secret_id),
    environment: row.environment,
    service_provider_code: row.service_provider_code,
    api_host: row.api_host,
    api_origin: row.api_origin,
    country: row.country,
    currency: row.currency,
    enabled: row.enabled,
    updated_at: row.updated_at,
  } : { configured: false, enabled: false }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const requestId = randomUUID();
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "invalid_json" }, { status: 400 }); }
  if (!body || typeof body !== "object") return noStoreJson({ error: "invalid_configuration" }, { status: 400 });
  const input = body as Record<string, unknown>;
  const environment = input.environment;
  const serviceProviderCode = typeof input.serviceProviderCode === "string" ? input.serviceProviderCode.trim() : "";
  const apiHost = typeof input.apiHost === "string" ? input.apiHost.trim() : "";
  const apiOrigin = typeof input.apiOrigin === "string" ? input.apiOrigin.trim() : "";
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  const publicKey = typeof input.publicKey === "string" ? input.publicKey.trim() : "";
  const enabled = input.enabled === true;
  if ((environment !== "sandbox" && environment !== "production") || !/^[a-zA-Z0-9_-]{1,40}$/.test(serviceProviderCode)
    || !["api.sandbox.vm.co.mz", "api.vm.co.mz"].includes(apiHost) || !/^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(apiOrigin)
    || (apiKey.length > 0 && apiKey.length > 4096) || (publicKey.length > 0 && publicKey.length > 12000)) return noStoreJson({ error: "invalid_configuration" }, { status: 400 });
  if (environment === "sandbox" && apiHost !== "api.sandbox.vm.co.mz") return noStoreJson({ error: "sandbox_host_required" }, { status: 400 });
  if (environment === "production" && apiHost !== "api.vm.co.mz") return noStoreJson({ error: "production_host_required" }, { status: 400 });
  if ((apiKey.length === 0) !== (publicKey.length === 0)) return noStoreJson({ error: "provide_both_credentials_or_leave_both_blank" }, { status: 400 });
  const { data, error } = await auth.admin.rpc("admin_save_mpesa_configuration", {
    p_environment: environment, p_service_provider_code: serviceProviderCode, p_api_host: apiHost, p_api_origin: apiOrigin,
    p_country: "MZ", p_currency: "MZN", p_api_key: apiKey, p_public_key: publicKey, p_enable: enabled, p_updated_by: auth.user.id,
  });
  if (error) {
    logRpcFailure("save", requestId, error);
    return noStoreJson({ error: error.code === "22023" ? "invalid_configuration" : "configuration_save_failed", requestId }, { status: error.code === "22023" ? 400 : 500 });
  }
  return noStoreJson(data, { headers: { "Cache-Control": "no-store" } });
}
