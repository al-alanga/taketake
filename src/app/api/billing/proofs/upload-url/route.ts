import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}
const extensions: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export async function POST(request: Request) {
  const userClient = await createClient();
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const rateUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rateKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!rateUrl || !rateKey) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const rateClient = createSupabaseClient(rateUrl, rateKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const rateHash = createHash("sha256").update("tekateka-proof-upload-v1:").update(user.id).digest("hex");
  let allowed: unknown = false;
  let rateError: { code?: string } | null = null;
  try {
    const rateResult = await rateClient.rpc("consume_public_rate_limit", {
      p_key_hash: rateHash, p_limit: 10, p_window_seconds: 60,
    });
    allowed = rateResult.data;
    rateError = rateResult.error;
  } catch (error) {
    console.error("Billing proof upload rate limit threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "proof_upload_temporarily_unavailable" }, { status: 503 });
  }
  if (rateError) {
    console.error("Billing proof upload rate limit failed:", rateError.code);
    return noStoreJson({ error: "proof_upload_temporarily_unavailable" }, { status: 503 });
  }
  if (allowed !== true) return noStoreJson({ error: "proof_upload_rate_limited" }, { status: 429 });
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return noStoreJson({ error: "invalid_content_type" }, { status: 415 });
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > 16 * 1024) return noStoreJson({ error: "request_too_large" }, { status: 413 });
  let rawBody: string;
  try { rawBody = await request.text(); } catch { return noStoreJson({ error: "invalid_request" }, { status: 400 }); }
  if (new TextEncoder().encode(rawBody).byteLength > 16 * 1024) return noStoreJson({ error: "request_too_large" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return noStoreJson({ error: "invalid_json" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return noStoreJson({ error: "invalid_request" }, { status: 400 });
  const input = body as Record<string, unknown>;
  const tenantId = typeof input.tenantId === "string" ? input.tenantId : "";
  const proofContentType = typeof input.contentType === "string" ? input.contentType : "";
  const size = typeof input.size === "number" ? input.size : 0;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)
    || !extensions[proofContentType] || !Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) return noStoreJson({ error: "invalid_proof_metadata" }, { status: 400 });
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle();
  if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) return noStoreJson({ error: "tenant_permission_required" }, { status: 403 });
  if (!(await isTenantOperational(tenantId))) return noStoreJson({ error: "tenant_not_operational" }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const path = `${tenantId}/${randomUUID()}.${extensions[proofContentType]}`;
  let data: { token: string; signedUrl: string } | null = null;
  let uploadError: unknown = null;
  try {
    const uploadResult = await admin.storage.from("billing-proofs").createSignedUploadUrl(path, { upsert: false });
    data = uploadResult.data;
    uploadError = uploadResult.error;
  } catch (error) {
    console.error("Billing proof signed URL creation threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "proof_upload_unavailable" }, { status: 503 });
  }
  if (uploadError || !data) return noStoreJson({ error: "proof_upload_unavailable" }, { status: 503 });
  return noStoreJson({ path, token: data.token, signedUrl: data.signedUrl, bucket: "billing-proofs" }, { headers: { "Cache-Control": "no-store, private" } });
}