"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");
  return { supabase, user };
}

export async function createTenantAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const ownerUserId = String(formData.get("ownerUserId") ?? "").trim();

  if (name.length < 2 || name.length > 120 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 63 || !uuidPattern.test(ownerUserId)) {
    redirect("/admin?erro=dados");
  }

  await requirePlatformAdmin();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) redirect("/admin?erro=criar-config");

  const adminClient = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await adminClient.rpc("admin_create_tenant", {
    tenant_name: name,
    tenant_slug: slug,
    owner_user_id: ownerUserId,
  });
  if (error) {
    const code = error.code === "23505" ? "slug" : error.code === "42501" ? "permissao" : "criar";
    redirect(`/admin?erro=${code}`);
  }
  redirect("/admin?criado=1");
}

export async function inviteTeamMemberAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const role = String(formData.get("role") ?? "staff");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !uuidPattern.test(tenantId) || !["owner", "manager", "staff", "kitchen"].includes(role)) {
    redirect("/admin?erro=convite-dados");
  }

  await requirePlatformAdmin();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) redirect("/admin?erro=convite-config");

  const adminClient = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: tenant, error: tenantError } = await adminClient
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .maybeSingle();
  if (tenantError || !tenant) redirect("/admin?erro=convite-loja");

  const { data: invitation, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://taketake-one.vercel.app"}/auth/callback?next=/painel`,
    data: { invited_to_tenant: tenantId, invited_role: role },
  });
  if (inviteError || !invitation.user) redirect("/admin?erro=convite-envio");

  const { error: membershipError } = await adminClient.from("memberships").upsert({
    tenant_id: tenantId,
    user_id: invitation.user.id,
    role,
  }, { onConflict: "tenant_id,user_id" });
  if (membershipError) {
    redirect("/admin?erro=convite-associacao");
  }

  redirect("/admin?convite=1");
}
