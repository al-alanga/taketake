"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

function field(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function catalogUrl(tenantId: string, result: string) {
  return `/painel/catalogo?tenant=${encodeURIComponent(tenantId)}&${result}`;
}

function isSafeImageUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function getCatalogManager(requestedTenantId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/catalogo");
  if (!uuidPattern.test(requestedTenantId)) redirect("/painel/catalogo?erro=sem-permissao");
  const { data: memberships, error } = await supabase
    .from("memberships").select("tenant_id,role").eq("user_id", user.id)
    .in("role", ["owner", "manager"]);
  if (error || !memberships?.length) redirect("/painel?erro=sem-permissao");
  const membership = memberships.find((candidate) => candidate.tenant_id === requestedTenantId);
  if (!membership) redirect(catalogUrl(requestedTenantId, "erro=sem-permissao"));
  if (!(await isTenantOperational(membership.tenant_id))) redirect(catalogUrl(membership.tenant_id, "erro=estabelecimento-suspenso"));
  const { data: tenant, error: tenantError } = await supabase.from("tenants").select("slug").eq("id", membership.tenant_id).maybeSingle();
  if (tenantError || !tenant?.slug) redirect(catalogUrl(membership.tenant_id, "erro=guardar"));
  return { supabase, tenantId: membership.tenant_id as string, tenantSlug: tenant.slug as string };
}

function refreshCatalogPaths(tenantSlug: string) {
  revalidatePath("/painel/catalogo");
  revalidatePath("/");
  revalidatePath(`/loja/${tenantSlug}`);
}

export async function createCategoryAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const name = field(formData, "name", 80);
  if (name.length < 1 || /[\u0000-\u001f\u007f]/.test(name)) redirect(catalogUrl(tenantIdRequested, "erro=categoria"));
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  const { error } = await supabase.from("categories").insert({ tenant_id: tenantId, name, is_active: true });
  if (error) redirect(catalogUrl(tenantId, error.code === "23505" ? "erro=categoria-duplicada" : "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=categoria"));
}

export async function createProductAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const name = field(formData, "name", 140);
  const description = field(formData, "description", 1000);
  const categoryId = field(formData, "categoryId", 36);
  const priceText = field(formData, "price", 20).replace(",", ".");
  const imageUrl = field(formData, "imageUrl", 500);
  const status = field(formData, "status", 16);
  const price = Number(priceText);
  if (name.length < 1 || /[\u0000-\u001f\u007f]/.test(name) || /[\u0000-\u001f\u007f]/.test(description) || !/^(?:\d+)(?:\.\d{1,2})?$/.test(priceText) || !Number.isFinite(price) || price < 0 || price > 10000000 || !["draft", "published"].includes(status)) {
    redirect(catalogUrl(tenantIdRequested, "erro=produto"));
  }
  if (imageUrl && !isSafeImageUrl(imageUrl)) redirect(catalogUrl(tenantIdRequested, "erro=imagem"));
  if (categoryId && !uuidPattern.test(categoryId)) redirect(catalogUrl(tenantIdRequested, "erro=produto"));
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  if (categoryId) {
    const { data: category, error: categoryError } = await supabase.from("categories").select("id")
      .eq("id", categoryId).eq("tenant_id", tenantId).eq("is_active", true).maybeSingle();
    if (categoryError || !category) redirect(catalogUrl(tenantId, "erro=produto"));
  }
  const { error } = await supabase.from("products").insert({
    tenant_id: tenantId, category_id: categoryId || null, name, description,
    image_url: imageUrl || null, price_minor: Math.round(price * 100), status,
  });
  if (error) redirect(catalogUrl(tenantId, "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=produto"));
}

export async function updateProductAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const productId = field(formData, "productId", 36);
  const name = field(formData, "name", 140);
  const description = field(formData, "description", 1000);
  const categoryId = field(formData, "categoryId", 36);
  const priceText = field(formData, "price", 20).replace(",", ".");
  const imageUrl = field(formData, "imageUrl", 500);
  const price = Number(priceText);
  if (!uuidPattern.test(productId) || name.length < 1 || /[\u0000-\u001f\u007f]/.test(name) ||
      /[\u0000-\u001f\u007f]/.test(description) || !/^(?:\d+)(?:\.\d{1,2})?$/.test(priceText) ||
      !Number.isFinite(price) || price < 0 || price > 10000000 || (imageUrl && !isSafeImageUrl(imageUrl)) ||
      (categoryId && !uuidPattern.test(categoryId))) {
    redirect(catalogUrl(tenantIdRequested, "erro=produto"));
  }
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  if (categoryId) {
    const { data: category, error } = await supabase.from("categories").select("id")
      .eq("id", categoryId).eq("tenant_id", tenantId).eq("is_active", true).maybeSingle();
    if (error || !category) redirect(catalogUrl(tenantId, "erro=produto"));
  }
  const { data: updated, error } = await supabase.from("products").update({
    name, description, category_id: categoryId || null, image_url: imageUrl || null,
    price_minor: Math.round(price * 100), updated_at: new Date().toISOString(),
  }).eq("id", productId).eq("tenant_id", tenantId).select("id").maybeSingle();
  if (error || !updated) redirect(catalogUrl(tenantId, "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=produto-actualizado"));
}

export async function updateProductStatusAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const productId = field(formData, "productId", 36);
  const status = field(formData, "status", 16);
  if (!uuidPattern.test(productId) || !["draft", "published", "archived"].includes(status)) redirect(catalogUrl(tenantIdRequested, "erro=produto"));
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  const { data: updated, error } = await supabase.from("products").update({ status, updated_at: new Date().toISOString() })
    .eq("id", productId).eq("tenant_id", tenantId).select("id").maybeSingle();
  if (error || !updated) redirect(catalogUrl(tenantId, "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=estado"));
}

export async function updateCategoryAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const categoryId = field(formData, "categoryId", 36);
  const name = field(formData, "name", 80);
  if (!uuidPattern.test(categoryId) || name.length < 1 || /[\u0000-\u001f\u007f]/.test(name)) {
    redirect(catalogUrl(tenantIdRequested, "erro=categoria"));
  }
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  const { data: updated, error } = await supabase.from("categories").update({ name })
    .eq("id", categoryId).eq("tenant_id", tenantId).select("id").maybeSingle();
  if (error) redirect(catalogUrl(tenantId, error.code === "23505" ? "erro=categoria-duplicada" : "erro=guardar"));
  if (!updated) redirect(catalogUrl(tenantId, "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=categoria-actualizada"));
}

export async function toggleCategoryAction(formData: FormData) {
  const tenantIdRequested = field(formData, "tenantId", 36);
  const categoryId = field(formData, "categoryId", 36);
  const activeValue = field(formData, "active", 5);
  if (!uuidPattern.test(categoryId) || !["true", "false"].includes(activeValue)) redirect(catalogUrl(tenantIdRequested, "erro=categoria"));
  const { supabase, tenantId, tenantSlug } = await getCatalogManager(tenantIdRequested);
  const { data: updated, error } = await supabase.from("categories").update({ is_active: activeValue === "true" })
    .eq("id", categoryId).eq("tenant_id", tenantId).select("id").maybeSingle();
  if (error || !updated) redirect(catalogUrl(tenantId, "erro=guardar"));
  refreshCatalogPaths(tenantSlug);
  redirect(catalogUrl(tenantId, "sucesso=estado"));
}
