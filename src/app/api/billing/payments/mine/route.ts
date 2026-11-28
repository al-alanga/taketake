import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "authentication_required" }, { status: 401 });
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("user_id", user.id).limit(1).maybeSingle();
  if (membershipError || !membership) return NextResponse.json({ error: "tenant_permission_required" }, { status: 403 });
  if (!["owner", "manager"].includes(membership.role)) return NextResponse.json({ error: "billing_view_permission_required" }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const [{data:payments,error:paymentsError},{data:subscriptions,error:subscriptionsError}] = await Promise.all([
    admin.from("billing_payments").select("id,amount_minor,currency,requested_plan_code,requested_interval_months,method,status,provider_reference,created_at,reviewed_at").eq("tenant_id",membership.tenant_id).order("created_at",{ascending:false}).limit(50),
    admin.from("tenant_subscriptions").select("id,plan_code,status,billing_interval_months,current_period_start,current_period_end,trial_ends_at,created_at").eq("tenant_id",membership.tenant_id).order("created_at",{ascending:false}).limit(5),
  ]);
  if (paymentsError || subscriptionsError) return NextResponse.json({error:"billing_history_unavailable"},{status:500});
  return NextResponse.json({payments:payments??[],subscriptions:subscriptions??[]},{headers:{"Cache-Control":"no-store"}});
}