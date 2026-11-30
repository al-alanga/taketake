"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTenantOperational } from "@/lib/tenant-lifecycle";

function field(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedTenantId)) redirect("/painel/catalogo?erro=sem-permissao");
  const { data: membership, error } = await supabase
    .from("memberships").select("tenant_id,role").eq("user_id", user.id)
    .in("role", ["owner", "manager"]);
  if (error || !membership?.length) redirect("/painel?erro=sem-permissao");
  const selected = membership.find((candidate) => candidate.tenant_id === requestedTenantId);
  if (!selected) redirect(`/painel/catalogo?tenant=${encodeURIComponent(requestedTenantId)}&erro=sem-permissao`);
  if (!(await isTenantOperational(selected.tenant_id))) redirect(`/painel/catalogo?tenant=${selected.tenant_id}&erro=estabelecimento-suspenso`);
  return { supabase, tenantId: selected.tenant_id as string };
}

export async function createCategoryAction(formData: FormData) {
  const name = field(formData, "name", 80);
  if (name.length < 1 || /[\u0000-\u001f\u007f]/.test(name)) redirect(`/painel/catalogo?tenant=${encodeURIComponent(tenantIdRequested)}&erro=categoria`);
  const tenantIdRequested = field(formData, "tenantId", 36);
  const { supabase, tenantId } = await getCatalogManager(tenantIdRequested);
  const { error } = await supabase.from("categories").insert({ tenant_id: tenantId, name, is_active: true });
  if (error) redirect(error.code === "23505" ? `/painel/catalogo?tenant=${tenantId}&erro=categoria-duplicada` : `/painel/catalogo?tenant=${tenantId}&erro=guardar`);
  revalidatePath("/painel/catalogo");
  redirect(`/painel/catalogo?tenant=${tenantId}&sucesso=categoria`);
}

export async function createProductAction(formData: FormData) {
  const name = field(formData, "name", 140);
  const description = field(formData, "description", 1000);
  const categoryId = field(formData, "categoryId", 36);
  const priceText = field(formData, "price", 20).replace(",", ".");
  const imageUrl = field(formData, "imageUrl", 500);
  const status = field(formData, "status", 16);
  const price = Number(priceText);
  if (name.length < 1 || /[\u0000-\u001f\u007f]/.test(name) || /[\u0000-\u001f\u007f]/.test(description) || !/^(?:\d+)(?:\.\d{1,2})?$/.test(priceText) || !Number.isFinite(price) || price < 0 || price > 10000000 || !["draft", "published"].includes(status)) {
    redirect(`/painel/catalogo?tenant=${encodeURIComponent(tenantIdRequested)}&erro=produto`);
  }
  if (imageUrl && (imageUrl.length > 500 || !isSafeImageUrl(imageUrl))) redirect(`/painel/catalogo?tenant=${encodeURIComponent(tenantIdRequested)}&erro=imagem`);
  if (categoryId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) {
    redirect("/painel/catalogo?erro=produto");
  }
  const { supabase, tenantId } = await getCatalogManager();
  if (categoryId) {
    const { data: category, error: categoryError } = await supabase
      .from("categories")
      .select("id")
      .eq("id", categoryId)
      .eq("tenant_id", tenantId)
      .eq("is_active", true)
      .maybeSingle();
    if (categoryError || !category) redirect("/painel/catalogo?erro=produto");
  }
  const { error } = await supabase.from("products").insert({
    tenant_id: tenantId,
    category_id: categoryId || null,
    name,
    description,
    image_url: imageUrl || null,
    price_minor: Math.round(price * 100),
    status,
  });
  if (error) redirect(`/painel/catalogo?tenant=${tenantId}&erro=guardar`);
  revalidatePath("/painel/catalogo");
  redirect(`/painel/catalogo?tenant=${tenantId}&sucesso=produto`);
}

export async function updateProductStatusAction(formData: FormData) {
  const productId = field(formData, "productId", 36);
  const status = field(formData, "status", 16);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId) || !["draft", "published", "archived"].includes(status)) {
    redirect("/painel/catalogo?erro=produto");
  }
  const { supabase, tenantId } = await getCatalogManager();
  const { data: updated, error } = await supabase.from("products")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", productId)
    .eq("tenant_id", tenantId)
    .select("id")
    .maybeSingle();
  if (error || !updated) redirect("/painel/catalogo?erro=guardar");
  revalidatePath("/painel/catalogo");
  redirect(`/painel/catalogo?tenant=${tenantId}&sucesso=estado`);
}

export async function toggleCategoryAction(formData: FormData) {
  const categoryId = field(formData, "categoryId", 36);
  const active = field(formData, "active", 5) === "true";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) redirect("/painel/catalogo?erro=categoria");
  const { supabase, tenantId } = await getCatalogManager();
  const { data: updated, error } = await supabase.from("categories")
    .update({ is_active: active })
    .eq("id", categoryId)
    .eq("tenant_id", tenantId)
    .select("id")
    .maybeSingle();
  if (error || !updated) redirect("/painel/catalogo?erro=guardar");
  revalidatePath("/painel/catalogo");
  redirect("/painel/catalogo?sucesso=estado");
}
