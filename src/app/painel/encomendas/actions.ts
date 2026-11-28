"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const transitions: Record<string, string[]> = {
  received: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
};

async function authorizedTenant(allowedRoles: string[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/encomendas");
  const { data: memberships, error } = await supabase.from("memberships")
    .select("tenant_id,role,tenants(slug,name)")
    .eq("user_id", user.id);
  if (error || !memberships?.length) redirect("/acesso?erro=permissao");
  const membership = memberships.find((row) => allowedRoles.includes(row.role));
  if (!membership) redirect("/painel?erro=permissao");
  return { supabase, membership };
}

export async function updateOrderStatus(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const nextStatus = String(formData.get("nextStatus") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) redirect("/painel/encomendas?erro=dados");
  const { supabase, membership } = await authorizedTenant(["owner", "manager", "staff", "kitchen"]);
  const { data: order, error: orderError } = await supabase.from("orders")
    .select("id,status,tenant_id").eq("id", orderId).eq("tenant_id", membership.tenant_id).maybeSingle();
  if (orderError || !order) redirect("/painel/encomendas?erro=nao-encontrada");
  const allowed = transitions[order.status] ?? [];
  if (!allowed.includes(nextStatus)) redirect("/painel/encomendas?erro=transicao");
  if (membership.role === "kitchen" && !["preparing", "ready"].includes(nextStatus)) redirect("/cozinha?erro=permissao");
  const { data: updatedOrder, error } = await supabase.from("orders").update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", orderId).eq("tenant_id", membership.tenant_id).eq("status", order.status).select("id").maybeSingle();
  if (error || !updatedOrder) redirect("/painel/encomendas?erro=actualizar");
  revalidatePath("/painel/encomendas");
  revalidatePath("/cozinha");
  redirect(membership.role === "kitchen" ? "/cozinha?actualizada=1" : "/painel/encomendas?actualizada=1");
}
