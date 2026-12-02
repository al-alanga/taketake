"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

function field(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

function maputoDate(value: string) {
  if (!value) return new Date(Date.now() - 60_000);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?$/i.test(value)) return new Date(Number.NaN);
  const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(explicitZone ? value : value + "+02:00");
}

function parseMoney(value: string, fallback = 0) {
  if (!value) return fallback;
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return Number.NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

async function getManager(requestedTenantId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/fidelizacao");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedTenantId)) {
    redirect("/painel/fidelizacao?erro=sem-permissao");
  }
  const { data: memberships, error } = await supabase
    .from("memberships").select("tenant_id,role").eq("user_id", user.id)
    .in("role", ["owner", "manager"]);
  const membership = memberships?.find((item) => item.tenant_id === requestedTenantId);
  if (error || !membership) redirect("/painel/fidelizacao?erro=sem-permissao");
  if (!(await isTenantOperational(membership.tenant_id))) {
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(membership.tenant_id) + "&erro=estabelecimento-suspenso");
  }
  return { supabase, tenantId: membership.tenant_id as string };
}

export async function createPromotionAction(formData: FormData) {
  const code = field(formData, "code", 40).toUpperCase();
  const name = field(formData, "name", 120);
  const description = field(formData, "description", 500);
  const type = field(formData, "discountType", 16);
  const valueText = field(formData, "discountValue", 12);
  const minimumText = field(formData, "minimumSubtotal", 12);
  // Keep numeric input intact until validation; truncating before validation can turn
  // an invalid value such as "1000" into a valid per-customer limit of 100.
  const limitText = String(formData.get("usageLimit") ?? "").trim();
  const perCustomerText = String(formData.get("perCustomerLimit") ?? "").trim();
  const startsAtText = field(formData, "startsAt", 40);
  const endsAtText = field(formData, "endsAt", 40);
  const requestedTenantId = field(formData, "tenantId", 36);
  const value = parseMoney(valueText, Number.NaN);
  const minimum = parseMoney(minimumText, 0);
  const usageLimit = limitText ? (/^\d{1,10}$/.test(limitText) ? Number(limitText) : Number.NaN) : null;
  const perCustomer = perCustomerText ? (/^\d{1,3}$/.test(perCustomerText) ? Number(perCustomerText) : Number.NaN) : 1;
  const startsAt = maputoDate(startsAtText);
  const endsAt = endsAtText ? maputoDate(endsAtText) : null;
  const moneyToMinor = (amount: number) => Math.round(amount * 100);
  const backToForm = (reason: string) => redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(requestedTenantId) + "&erro=" + reason);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) || name.length < 2 ||
      !["fixed", "percentage"].includes(type) || (type === "percentage" ? (!Number.isInteger(value) || value < 1 || value > 100) : (!Number.isFinite(value) || value <= 0 || Math.round(value * 100) / 100 !== value || !Number.isSafeInteger(moneyToMinor(value)) || moneyToMinor(value) > 2147483647)) || !Number.isFinite(minimum) || minimum < 0 || Math.round(minimum * 100) / 100 !== minimum || !Number.isSafeInteger(moneyToMinor(minimum)) || moneyToMinor(minimum) > 2147483647 ||
      (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1 || usageLimit > 2147483647)) ||
      !Number.isInteger(perCustomer) || perCustomer < 1 || perCustomer > 100 ||
      Number.isNaN(startsAt.getTime()) || (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt))) {
    backToForm("promocao");
  }
  const { supabase, tenantId } = await getManager(requestedTenantId);
  let insertError: { code?: string } | null = null;
  try {
    const result = await supabase.from("promotions").insert({
      tenant_id: tenantId, code, name, description, discount_type: type,
      discount_value: type === "fixed" ? moneyToMinor(value) : value,
      minimum_subtotal_minor: moneyToMinor(minimum),
      usage_limit: usageLimit, per_customer_limit: perCustomer,
      starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() ?? null,
      is_active: false,
    });
    insertError = result.error;
  } catch (cause) {
    console.error("Promotion creation threw:", cause instanceof Error ? cause.name : "unknown");
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=guardar");
  }
  if (insertError) redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=" + (insertError.code === "23505" ? "codigo-duplicado" : "guardar"));
  revalidatePath("/painel/fidelizacao");
  redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&sucesso=promocao");
}

export async function setPromotionStatusAction(formData: FormData) {
  const id = field(formData, "promotionId", 36);
  const active = field(formData, "active", 5);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || !["true", "false"].includes(active)) {
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(field(formData, "tenantId", 36)) + "&erro=promocao");
  }
  const requestedTenantId = field(formData, "tenantId", 36);
  const { supabase, tenantId } = await getManager(requestedTenantId);
  let promotion: { id: string; is_active: boolean; starts_at: string; ends_at: string | null; usage_limit: number | null; usage_count: number } | null = null;
  let promotionError: { code?: string } | null = null;
  try {
    const result = await supabase.from("promotions")
      .select("id,is_active,starts_at,ends_at,usage_limit,usage_count")
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    promotion = result.data;
    promotionError = result.error;
  } catch (cause) {
    console.error("Promotion lookup threw:", cause instanceof Error ? cause.name : "unknown");
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=guardar");
  }
  if (promotionError || !promotion) redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=guardar");
  const shouldActivate = active === "true";
  const now = Date.now();
  const startsAtMs = Date.parse(promotion.starts_at);
  const endsAtMs = promotion.ends_at === null ? null : Date.parse(promotion.ends_at);
  const usageCountValid = Number.isSafeInteger(promotion.usage_count) && promotion.usage_count >= 0;
  const usageLimitValid = promotion.usage_limit === null || (Number.isSafeInteger(promotion.usage_limit) && promotion.usage_limit >= 1);
  if (shouldActivate && (!Number.isFinite(startsAtMs) || (endsAtMs !== null && !Number.isFinite(endsAtMs)) || !usageCountValid || !usageLimitValid || startsAtMs > now || (endsAtMs !== null && endsAtMs <= now) || (promotion.usage_limit !== null && promotion.usage_count >= promotion.usage_limit))) {
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=promocao-fora-validade");
  }
  if (shouldActivate === promotion.is_active) redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&sucesso=estado");
  let updated: { id: string } | null = null;
  let updateError: { code?: string } | null = null;
  try {
    const result = await supabase.from("promotions").update({ is_active: shouldActivate, updated_at: new Date().toISOString() })
      .eq("id", id).eq("tenant_id", tenantId).eq("is_active", promotion.is_active)
      .eq("usage_count", promotion.usage_count).select("id").maybeSingle();
    updated = result.data;
    updateError = result.error;
  } catch (cause) {
    console.error("Promotion status update threw:", cause instanceof Error ? cause.name : "unknown");
    redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=guardar");
  }
  if (updateError || !updated) redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&erro=guardar");
  revalidatePath("/painel/fidelizacao");
  redirect("/painel/fidelizacao?tenant=" + encodeURIComponent(tenantId) + "&sucesso=estado");
}
