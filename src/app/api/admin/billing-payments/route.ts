import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

async function getAdminClient() {
  const userClient = await createClient();
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return { response: noStoreJson({ error: "authentication_required" }, { status: 401 }) };
  const { data: platformAdmin, error: roleError } = await userClient.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !platformAdmin) return { response: noStoreJson({ error: "platform_admin_required" }, { status: 403 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { response: noStoreJson({ error: "billing_not_configured" }, { status: 503 }) };
  return { admin: createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) };
}

export async function GET() {
  const auth = await getAdminClient();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.admin.from("billing_payments")
    .select("id,tenant_id,subscription_id,amount_minor,currency,requested_plan_code,requested_interval_months,method,status,provider,provider_reference,proof_storage_path,created_at,reviewed_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) return noStoreJson({ error: "billing_payments_read_failed" }, { status: 500 });
  // Never expose private Storage object paths to the browser; the proof endpoint resolves them server-side.
  const payments = (data ?? []).map(({ proof_storage_path, ...payment }) => ({ ...payment, has_proof: Boolean(proof_storage_path) }));
  return noStoreJson({ payments }, { headers: { "Cache-Control": "no-store" } });
}