"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createTenantAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const ownerUserId = String(formData.get("ownerUserId") ?? "").trim();

  if (name.length < 2 || name.length > 120 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 63 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
    redirect("/admin?erro=dados");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/acesso");

  const { data: admin, error: adminError } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (adminError || !admin) redirect("/acesso?erro=sem-permissao");

  const { error } = await supabase.rpc("admin_create_tenant", {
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
