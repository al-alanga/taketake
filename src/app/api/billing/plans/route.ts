import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

export async function GET(request: Request) {
  const tenantId = new URL(request.url).searchParams.get("tenantId") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) return noStoreJson({ error: "tenant_permission_required" }, { status: 403 });
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("user_id", user.id).eq("tenant_id", tenantId).in("role", ["owner", "manager"]).maybeSingle();
  if (membershipError || !membership) return noStoreJson({ error: "tenant_permission_required" }, { status: 403 });
  if (!(await isTenantOperational(tenantId))) return noStoreJson({ error: "tenant_not_operational" }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  let plansResult: { data: unknown[] | null; error: { code?: string } | null };
  try {
    plansResult = await admin.from("subscription_plans")
      .select("code,name,amount_minor,currency,interval_months,features").eq("is_active", true).order("amount_minor");
  } catch (error) {
    console.error("Billing plans query threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({ error: "billing_plans_unavailable" }, { status: 503 });
  }
  const { data, error } = plansResult;
  if (error) return noStoreJson({ error: "billing_plans_unavailable" }, { status: 503 });
  return noStoreJson({ tenantId: membership.tenant_id, plans: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
