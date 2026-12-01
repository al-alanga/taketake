"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";
import { ORDER_STATUSES, canKitchenTransition, canTransitionOrder } from "@/lib/order-workflow";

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
  if (!(ORDER_STATUSES as readonly string[]).includes(nextStatus)) {
    redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=transicao` : orderListUrl(membership.tenant_id, "transicao", returnPage, returnFilter, returnQuery));
  }
  if (membership.role === "kitchen" && !canKitchenTransition(nextStatus)) {
    redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=permissao`);
  }
  // Preflight against the canonical state machine for clear feedback. The
  // database RPC remains authoritative and must repeat this check atomically.
  const { data: currentOrder, error: currentOrderError } = await supabase
    .from("orders")
    .select("status")
    .eq("id", orderId)
    .eq("tenant_id", membership.tenant_id)
    .maybeSingle();
  if (currentOrderError) redirect(membership.role === "kitchen"
    ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=indisponivel`
    : orderListUrl(membership.tenant_id, "indisponivel", returnPage, returnFilter, returnQuery));
  if (!currentOrder || !canTransitionOrder(currentOrder.status, nextStatus)) {
    redirect(membership.role === "kitchen"
      ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=transicao`
      : orderListUrl(membership.tenant_id, "transicao", returnPage, returnFilter, returnQuery));
  }
  let changed: unknown = false;
  let transitionError: { code?: string } | null = null;
  try {
    const transitionResult = await supabase.rpc("transition_order_status", {
      p_order_id: orderId,
      p_tenant_id: membership.tenant_id,
      p_next_status: nextStatus,
    });
    changed = transitionResult.data;
    transitionError = transitionResult.error;
  } catch (error) {
    console.error("Order transition RPC threw:", error instanceof Error ? error.name : "unknown");
    redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=indisponivel` : orderListUrl(membership.tenant_id, "indisponivel", returnPage, returnFilter, returnQuery));
  }
  if (transitionError) redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=indisponivel` : orderListUrl(membership.tenant_id, "indisponivel", returnPage, returnFilter, returnQuery));
  if (changed !== true) redirect(membership.role === "kitchen" ? `/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&erro=actualizar` : orderListUrl(membership.tenant_id, "actualizar", returnPage, returnFilter, returnQuery));
  revalidatePath("/painel/encomendas");
  revalidatePath("/cozinha");
  if (membership.role === "kitchen") redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${returnPage}&actualizada=1`);
  redirect(orderListUrl(membership.tenant_id, "actualizada", returnPage, returnFilter, returnQuery));
}
