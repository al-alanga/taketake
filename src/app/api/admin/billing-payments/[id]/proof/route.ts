import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, private");
  return NextResponse.json(body, { ...init, headers });
}
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const userClient = await createClient();
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) return noStoreJson({ error: "authentication_required" }, { status: 401 });
  const { data: platformAdmin, error: roleError } = await userClient.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !platformAdmin) return noStoreJson({ error: "platform_admin_required" }, { status: 403 });
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return noStoreJson({ error: "invalid_payment_id" }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return noStoreJson({ error: "billing_not_configured" }, { status: 503 });
  const admin = createSupabaseClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  try {
    const { data: payment, error: paymentError } = await admin.from("billing_payments")
      .select("proof_storage_path").eq("id", id).maybeSingle();
    if (paymentError) {
      console.error("Billing proof lookup failed:", paymentError.code);
      return noStoreJson({ error: "payment_proof_unavailable" }, { status: 503 });
    }
    if (!payment?.proof_storage_path) return noStoreJson({ error: "payment_proof_not_found" }, { status: 404 });
    const { data, error: signError } = await admin.storage.from("billing-proofs")
      .createSignedUrl(payment.proof_storage_path, 60);
    if (signError || !data?.signedUrl) {
      console.error("Billing proof signing failed:", signError?.name ?? "unknown");
      return noStoreJson({ error: "payment_proof_unavailable" }, { status: 503 });
    }
    return noStoreJson({ url: data.signedUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    console.error("Billing proof retrieval threw:", cause instanceof Error ? cause.name : "unknown");
    return noStoreJson({ error: "payment_proof_unavailable" }, { status: 503 });
  }
}