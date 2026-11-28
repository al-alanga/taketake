import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}

export async function GET() {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const { data: membership, error: membershipError } = await userClient.from("memberships")
    .select("tenant_id,role").eq("user_id", user.id).in("role", ["owner", "manager"])
    .order("tenant_id", { ascending: true }).limit(1).maybeSingle();
  if (membershipError || !membership) return NextResponse.json({ error: "tenant_permission_required" }, { status: 403 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.from("subscription_plans")
    .select("code,name,amount_minor,currency,interval_months,features").eq("is_active", true).order("amount_minor");
  if (error) return NextResponse.json({ error: "billing_plans_unavailable" }, { status: 500 });
  return NextResponse.json({ tenantId: membership.tenant_id, plans: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
