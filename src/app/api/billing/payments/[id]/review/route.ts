import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}
function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const userClient = await createClient();
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const { data: adminRole, error: adminRoleError } = await userClient.from("platform_admins")
    .select("user_id").eq("user_id", user.id).maybeSingle();
  if (adminRoleError || !adminRole) return noStoreJson({ error: "platform_admin_required" }, { status: 403 });
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return noStoreJson({ error: "invalid_payment_id" }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return noStoreJson({ error: "invalid_json" }, { status: 400 }); }
  if (!body || typeof body !== "object") return noStoreJson({ error: "invalid_request" }, { status: 400 });
  const input = body as Record<string, unknown>;
  const decision = input.decision;
  const rawFailureCode = typeof input.failureCode === "string" ? input.failureCode.trim() : "";
  // The admin UI accepts a human-readable rejection reason. Keep it useful for
  // audit history while rejecting control characters and oversized payloads.
  if (rawFailureCode.length > 80 || /[\\u0000-\\u001f\\u007f]/.test(rawFailureCode)) {
    return noStoreJson({ error: "invalid_failure_code" }, { status: 400 });
  }
  const failureCode = rawFailureCode || null;
  if (decision !== "confirmed" && decision !== "rejected") return noStoreJson({ error: "invalid_review_decision" }, { status: 400 });
  const admin = getAdminClient();
  if (!admin) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  let data: unknown = null;
  let error: { code?: string } | null = null;
  try {
    const result = await admin.rpc("review_billing_payment", {
      p_payment_id: id, p_decision: decision, p_failure_code: failureCode, p_reviewed_by: user.id,
    });
    data = result.data;
    error = result.error;
  } catch (cause) {
    console.error("Billing payment review RPC threw:", cause instanceof Error ? cause.name : "unknown");
    return noStoreJson({ error: "payment_review_unavailable" }, { status: 503 });
  }
  if (error || !data) {
    const status = error?.code === "P0002" ? 404
      : error?.code === "55000" ? 409
      : error?.code === "22023" ? 400
      : 503;
    const code = error?.code === "P0002" ? "payment_not_found"
      : error?.code === "55000" ? "payment_not_reviewable"
      : error?.code === "22023" ? "invalid_payment_review"
      : "payment_review_unavailable";
    if (status === 503) console.error("Billing payment review failed:", error?.code ?? "empty_result");
    return noStoreJson({ error: code }, { status });
  }
  return noStoreJson({ paymentId: id, status: decision });
}