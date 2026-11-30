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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedTenantId)) {
    redirect("/painel/encomendas?erro=dados");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/encomendas");
  const { data: memberships, error } = await supabase.from("memberships")
    .select("tenant_id,role,tenants(slug,name,status)")
    .eq("user_id", user.id);
  if (error) redirect(`/painel/encomendas?tenant=${encodeURIComponent(requestedTenantId)}&erro=indisponivel`);
  if (!memberships?.length) redirect("/acesso?erro=permissao");
  const eligible = memberships.filter((row) => row.tenant_id === requestedTenantId && allowedRoles.includes(row.role));
  if (!eligible.length) redirect(`/painel/encomendas?tenant=${encodeURIComponent(requestedTenantId)}&erro=permissao`);
  const membership = eligible[0];
  if (!(await isTenantOperational(membership.tenant_id))) redirect(`/painel/encomendas?tenant=${membership.tenant_id}&erro=estabelecimento-suspenso`);
  return { supabase, membership };
}

function orderListUrl(tenantId: string, result: "actualizada" | "transicao" | "actualizar" | "indisponivel", returnPage: number, returnFilter: string, returnQuery: string) {
  const params = new URLSearchParams({ tenant: tenantId });
  const allowedFilters = ["activas", "todas", "concluidas", "canceladas"];
  if (allowedFilters.includes(returnFilter) && returnFilter !== "activas") params.set("estado", returnFilter);
  const query = returnQuery.trim().slice(0, 80).replace(/[^\p{L}\p{N}\s+._-]/gu, " ").replace(/\s+/g, " ").trim();
  if (query) params.set("q", query);
  if (returnPage > 1) params.set("pagina", String(returnPage));
  params.set(result === "actualizada" ? "actualizada" : "erro", result === "actualizada" ? "1" : result);
  return `/painel/encomendas?${params.toString()}`;
}

export async function updateOrderStatus(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const nextStatus = String(formData.get("nextStatus") ?? "");
  const tenantId = String(formData.get("tenantId") ?? "");
  const requestedReturnPage = Number.parseInt(String(formData.get("returnPage") ?? "1"), 10);
  const returnPage = Number.isInteger(requestedReturnPage) && requestedReturnPage > 0 ? Math.min(requestedReturnPage, 10000) : 1;
  const returnFilter = String(formData.get("returnFilter") ?? "activas");
  const returnQuery = String(formData.get("returnQuery") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) redirect(`/painel/encomendas?tenant=${encodeURIComponent(tenantId)}&erro=dados`);
  const { supabase, membership } = await authorizedTenant(["owner", "manager", "staff", "kitchen"], tenantId);
  if (!Object.values(transitions).some((statuses) => statuses.includes(nextStatus))) {
    redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=transicao` : orderListUrl(membership.tenant_id, "transicao", returnPage, returnFilter, returnQuery));
  }
  if (membership.role === "kitchen" && !["preparing", "ready"].includes(nextStatus)) {
    redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=permissao`);
  }
  const { data: changed, error } = await supabase.rpc("transition_order_status", {
    p_order_id: orderId,
    p_tenant_id: membership.tenant_id,
    p_next_status: nextStatus,
  });
  if (error) redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=indisponivel` : orderListUrl(membership.tenant_id, "indisponivel", returnPage, returnFilter, returnQuery));
  if (changed !== true) redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=actualizar` : orderListUrl(membership.tenant_id, "actualizar", returnPage, returnFilter, returnQuery));
  revalidatePath("/painel/encomendas");
  revalidatePath("/cozinha");
  if (membership.role === "kitchen") redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&actualizada=1`);
  redirect(orderListUrl(membership.tenant_id, "actualizada", returnPage, returnFilter, returnQuery));
}
