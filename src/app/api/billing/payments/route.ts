import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isTenantBillable } from "@/lib/tenant-lifecycle";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

function hasExpectedFileSignature(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "application/pdf") return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (mimeType === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}
const methods = new Set(["mpesa_manual", "emola_manual", "bank_transfer"]);
function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
export async function POST(request: Request) {
  const userClient = await createClient();
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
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
  const planCode = typeof input.planCode === "string" ? input.planCode : "";
  const method = typeof input.method === "string" ? input.method : "";
  const proofPath = typeof input.proofStoragePath === "string" ? input.proofStoragePath : "";
  const idempotencyKey = typeof input.idempotencyKey === "string" ? input.idempotencyKey : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)
    || !/^[a-z][a-z0-9_-]{1,39}$/.test(planCode) || !methods.has(method)
    || idempotencyKey.length < 12 || idempotencyKey.length > 200
    || proofPath.length > 500 || !proofPath.startsWith(`${tenantId}/`)) {
    return noStoreJson({ error: "invalid_billing_request" }, { status: 400 });
  }
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle();
  if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) {
    return noStoreJson({ error: "tenant_permission_required" }, { status: 403 });
  }
  if (!(await isTenantBillable(tenantId))) return noStoreJson({ error: "tenant_not_billable" }, { status: 403 });
  const admin = getAdminClient();
  if (!admin) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const objectName = proofPath.slice(tenantId.length + 1);
  // Upload URLs only create a UUID filename directly under the tenant folder.
  // Reject nested paths and alternate names before using the service-role client.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(?:pdf|jpg|png|webp)$/i.test(objectName)) {
    return noStoreJson({ error: "invalid_proof_path" }, { status: 400 });
  }
  let proofFiles: { name: string; metadata?: { mimetype?: string; size?: number } | null }[] | null = null;
  let proofError: { message?: string } | null = null;
  try {
    const proofResult = await admin.storage.from("billing-proofs").list(tenantId, { search: objectName, limit: 100 });
    proofFiles = proofResult.data;
    proofError = proofResult.error;
  } catch (error) {
    console.error("Billing proof lookup threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "payment_proof_lookup_unavailable" }, { status: 503 });
  }
  if (proofError) return noStoreJson({ error: "payment_proof_lookup_unavailable" }, { status: 503 });
  const proof = proofFiles?.find((file) => file.name === objectName);
  if (!proof) return noStoreJson({ error: "payment_proof_not_found" }, { status: 400 });
  const acceptedProofTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
  const actualMimeType = proof.metadata?.mimetype?.toLowerCase();
  const actualSize = proof.metadata?.size;
  if (!actualMimeType || !acceptedProofTypes.has(actualMimeType)
    || !Number.isSafeInteger(actualSize) || Number(actualSize) < 1 || Number(actualSize) > 10 * 1024 * 1024) {
    return noStoreJson({ error: "invalid_payment_proof_file" }, { status: 400 });
  }
  let proofBlob: Blob | null = null;
  let proofDownloadError: { message?: string } | null = null;
  try {
    const downloadedProof = await admin.storage.from("billing-proofs").download(proofPath);
    proofBlob = downloadedProof.data;
    proofDownloadError = downloadedProof.error;
  } catch (error) {
    console.error("Billing proof download threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "payment_proof_lookup_unavailable" }, { status: 503 });
  }
  if (proofDownloadError || !proofBlob) return noStoreJson({ error: "payment_proof_lookup_unavailable" }, { status: 503 });
  if (proofBlob.size !== Number(actualSize) || proofBlob.size < 1 || proofBlob.size > 10 * 1024 * 1024) {
    return noStoreJson({ error: "invalid_payment_proof_file" }, { status: 400 });
  }
  let signature: Uint8Array;
  try {
    signature = new Uint8Array(await proofBlob.slice(0, 12).arrayBuffer());
  } catch {
    return noStoreJson({ error: "payment_proof_lookup_unavailable" }, { status: 503 });
  }
  if (!hasExpectedFileSignature(actualMimeType, signature)) {
    return noStoreJson({ error: "invalid_payment_proof_file" }, { status: 400 });
  }
  let paymentId: unknown = null;
  let submitError: { message?: string; code?: string } | null = null;
  try {
    const submitted = await admin.rpc("submit_billing_payment", {
      p_tenant_id: tenantId, p_plan_code: planCode, p_method: method,
      p_idempotency_key: idempotencyKey, p_proof_storage_path: proofPath, p_submitted_by: user.id,
    });
    paymentId = submitted.data;
    submitError = submitted.error;
  } catch (error) {
    console.error("Billing payment submission RPC threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "payment_submission_unavailable" }, { status: 503 });
  }
  const error = submitError;
  if (error || !paymentId) {
    const code = error?.message?.includes("payment_already_pending") ? "payment_already_pending" : error?.code === "P0002" ? "plan_unavailable" : error?.code === "23505" ? "idempotency_conflict" : "payment_submission_failed";
    const status = code === "payment_already_pending" ? 409 : code === "plan_unavailable" ? 404 : 400;
    return noStoreJson({ error: code }, { status });
  }
  let savedPayment: { id: string; status: string; amount_minor: number; currency: string } | null = null;
  let savedPaymentError: { code?: string } | null = null;
  try {
    const savedResult = await admin.from("billing_payments")
      .select("id,status,amount_minor,currency")
      .eq("id", paymentId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    savedPayment = savedResult.data;
    savedPaymentError = savedResult.error;
  } catch (error) {
    console.error("Billing payment confirmation lookup threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "payment_submission_status_unavailable" }, { status: 503 });
  }
  if (savedPaymentError || !savedPayment) {
    return noStoreJson({ error: "payment_submission_status_unavailable" }, { status: 503 });
  }
  return noStoreJson({
    paymentId: savedPayment.id,
    status: savedPayment.status,
    amountMinor: savedPayment.amount_minor,
    currency: savedPayment.currency,
  }, { status: 200, headers: { "Cache-Control": "no-store, private" } });
}