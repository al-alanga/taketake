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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) return noStoreJson({ error: "billing_view_permission_required" }, { status: 403 });
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("user_id", user.id).eq("tenant_id", tenantId).in("role", ["owner", "manager"]).maybeSingle();
  if (membershipError || !membership) return noStoreJson({ error: "billing_view_permission_required" }, { status: 403 });
  if (!(await isTenantOperational(tenantId))) return noStoreJson({ error: "tenant_not_operational" }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  let paymentsResult: { data: unknown[] | null; error: { code?: string } | null };
  let subscriptionsResult: { data: unknown[] | null; error: { code?: string } | null };
  try {
    [paymentsResult, subscriptionsResult] = await Promise.all([
      admin.from("billing_payments").select("id,amount_minor,currency,requested_plan_code,requested_interval_months,method,status,provider_reference,created_at,reviewed_at").eq("tenant_id",tenantId).order("created_at",{ascending:false}).limit(50),
      admin.from("tenant_subscriptions").select("id,plan_code,status,billing_interval_months,current_period_start,current_period_end,trial_ends_at,created_at").eq("tenant_id",membership.tenant_id).order("created_at",{ascending:false}).limit(5),
    ]);
  } catch (error) {
    console.error("Billing history query threw:", error instanceof Error ? error.name : "unknown");
    return noStoreJson({error:"billing_history_unavailable"},{status:503});
  }
  const {data:payments,error:paymentsError}=paymentsResult;
  const {data:subscriptions,error:subscriptionsError}=subscriptionsResult;
  if (paymentsError || subscriptionsError) return noStoreJson({error:"billing_history_unavailable"},{status:503});
  return noStoreJson({payments:payments??[],subscriptions:subscriptions??[]},{headers:{"Cache-Control":"no-store"}});
}