"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");
  return { supabase, user };
}

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 55);
}

export async function createTenantAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("ownerEmail") ?? "").trim().toLowerCase();
  const suppliedSlug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const slug = suppliedSlug || slugify(name);
  if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
    || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 63) redirect("/admin?erro=dados");

  const { supabase } = await requirePlatformAdmin();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) redirect("/admin?erro=convite-config");
  const adminClient = createSupabaseClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: slugConflict, error: slugError } = await adminClient.from("tenants").select("id").eq("slug", slug).maybeSingle();
  if (slugError) redirect("/admin?erro=criar");
  if (slugConflict) redirect("/admin?erro=slug");

  let ownerId: string | null = null;
  let invitationSent = false;
  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL ?? "https://tekateka-bubble-shop.vercel.app"}/auth/callback?next=/painel`;
  const { data: invitation, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo, data: { onboarding_tenant_name: name, onboarding_tenant_slug: slug },
  });
  if (!inviteError && invitation.user) {
    ownerId = invitation.user.id;
    invitationSent = true;
  } else {
    const { data: users, error: usersError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existing = !usersError ? users.users.find((candidate) => candidate.email?.toLowerCase() === email) : undefined;
    if (!existing) redirect("/admin?erro=convite-envio");
    ownerId = existing.id;
  }
  if (!ownerId || !uuidPattern.test(ownerId)) redirect("/admin?erro=convite-envio");

  const { data: tenantId, error: createError } = await supabase.rpc("admin_create_tenant", {
    tenant_name: name, tenant_slug: slug, owner_user_id: ownerId,
  });
  if (createError || !tenantId) {
    // The invitation is sent before the tenant can be created because Auth
    // generates the owner UUID. Compensate on failure so no orphan invite remains.
    if (invitationSent && ownerId) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(ownerId);
      if (cleanupError) console.error("Client onboarding cleanup failed:", cleanupError.code ?? "unknown");
    }
    const code = createError?.code === "23505" ? "slug" : createError?.code === "42501" ? "permissao" : "criar";
    redirect(`/admin?erro=${code}`);
  }
  const params = new URLSearchParams({ criado: "1", onboarding: "1", email, nome: name, slug, acesso: invitationSent ? "convite" : "existente" });
  redirect(`/admin?${params.toString()}`);
}

export async function inviteTeamMemberAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const role = String(formData.get("role") ?? "staff");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !uuidPattern.test(tenantId) || !["owner", "manager", "staff", "kitchen"].includes(role)) redirect("/admin?erro=convite-dados");
  await requirePlatformAdmin();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) redirect("/admin?erro=convite-config");
  const adminClient = createSupabaseClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: tenant, error: tenantError } = await adminClient.from("tenants").select("id").eq("id", tenantId).maybeSingle();
  if (tenantError || !tenant) redirect("/admin?erro=convite-loja");
  const { data: invitation, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://tekateka-bubble-shop.vercel.app"}/auth/callback?next=/painel`,
    data: { invited_to_tenant: tenantId, invited_role: role },
  });
  if (inviteError || !invitation.user) redirect("/admin?erro=convite-envio");
  const { error: membershipError } = await adminClient.from("memberships").upsert({ tenant_id: tenantId, user_id: invitation.user.id, role }, { onConflict: "tenant_id,user_id" });
  if (membershipError) {
    // Avoid leaving a newly invited account without its requested tenant membership.
    const { error: cleanupError } = await adminClient.auth.admin.deleteUser(invitation.user.id);
    if (cleanupError) console.error("Team invitation cleanup failed:", cleanupError.code ?? "unknown");
    redirect("/admin?erro=convite-associacao");
  }
  redirect("/admin?convite=1");
}
