"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

const transitions: Record<string, string[]> = {
  received: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
};

async function authorizedTenant(allowedRoles: string[], requestedTenantId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/encomendas");
  const { data: memberships, error } = await supabase.from("memberships")
    .select("tenant_id,role,tenants(slug,name,status)")
    .eq("user_id", user.id);
  if (error || !memberships?.length) redirect("/acesso?erro=permissao");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedTenantId)) redirect("/painel/encomendas?erro=dados");
  const eligible = memberships.filter((row) => row.tenant_id === requestedTenantId && allowedRoles.includes(row.role));
  if (!eligible.length) redirect(`/painel/encomendas?tenant=${encodeURIComponent(requestedTenantId)}&erro=permissao`);
  const membership = eligible[0];
  if (!(await isTenantOperational(membership.tenant_id))) redirect(`/painel/encomendas?tenant=${membership.tenant_id}&erro=estabelecimento-suspenso`);
  return { supabase, membership };
}

export async function updateOrderStatus(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const nextStatus = String(formData.get("nextStatus") ?? "");
  const tenantId = String(formData.get("tenantId") ?? "");
  const requestedReturnPage = Number.parseInt(String(formData.get("returnPage") ?? "1"), 10);
  const returnPage = Number.isInteger(requestedReturnPage) && requestedReturnPage > 0 ? Math.min(requestedReturnPage, 10000) : 1;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) redirect(`/painel/encomendas?tenant=${encodeURIComponent(tenantId)}&erro=dados`);
  const { supabase, membership } = await authorizedTenant(["owner", "manager", "staff", "kitchen"], tenantId);
  if (!Object.values(transitions).some((statuses) => statuses.includes(nextStatus))) {
    redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=transicao` : `/painel/encomendas?tenant=${membership.tenant_id}&erro=transicao`);
  }
  if (membership.role === "kitchen" && !["preparing", "ready"].includes(nextStatus)) {
    redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=permissao`);
  }
  const { data: changed, error } = await supabase.rpc("transition_order_status", {
    p_order_id: orderId,
    p_tenant_id: membership.tenant_id,
    p_next_status: nextStatus,
  });
  if (error || changed !== true) redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=actualizar` : `/painel/encomendas?tenant=${membership.tenant_id}&erro=actualizar`);
  revalidatePath("/painel/encomendas");
  revalidatePath("/cozinha");
  redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&actualizada=1` : `/painel/encomendas?tenant=${membership.tenant_id}&actualizada=1`);
}
