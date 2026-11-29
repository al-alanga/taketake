"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedStatuses = new Set(["trial", "active", "suspended", "closed"]);

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase
    .from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");
  return supabase;
}

export async function changeTenantStatusAction(formData: FormData) {
  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  if (!uuidPattern.test(tenantId) || !allowedStatuses.has(status)) {
    redirect("/admin/estabelecimentos?erro=dados");
  }

  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.rpc("admin_set_tenant_status", {
    p_tenant_id: tenantId,
    p_status: status,
  });
  if (error) {
    const code = error.code === "42501" ? "permissao" : error.code === "P0002" ? "nao-encontrado" : "actualizar";
    redirect(`/admin/estabelecimentos?erro=${code}`);
  }
  redirect("/admin/estabelecimentos?actualizado=1");
}
