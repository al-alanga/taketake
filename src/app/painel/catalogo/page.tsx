import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";
import { createCategoryAction, createProductAction, updateProductAction, updateProductStatusAction, updateCategoryAction, toggleCategoryAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; sucesso?: string; tenant?: string }> };
type Category = { id: string; name: string; is_active: boolean; sort_order: number };
type Product = { id: string; name: string; description: string; price_minor: number; status: "draft" | "published" | "archived"; image_url: string | null; category_id: string | null; categories: { name: string } | { name: string }[] | null };

const errors: Record<string, string> = {
  categoria: "Introduza o nome da categoria.",
  "categoria-duplicada": "Já existe uma categoria com esse nome.",
  produto: "Verifique o nome, preço e estado do produto.",
  imagem: "A imagem deve usar um endereço HTTPS válido.",
  guardar: "Não foi possível guardar as alterações. Verifique os dados e tente novamente.",
  "sem-permissao": "O seu perfil não tem autorização para gerir o catálogo deste estabelecimento.",
  "estabelecimento-suspenso": "O catálogo está bloqueado porque o estabelecimento está suspenso ou inactivo.",
};
const successes: Record<string, string> = { categoria: "Categoria criada.", produto: "Produto guardado.", "produto-actualizado": "Alterações do produto guardadas.", "categoria-actualizada": "Nome da categoria actualizado.", estado: "Estado actualizado." };
const money = (value: number) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency: "MZN" }).format(value / 100);

export default async function CatalogPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/catalogo");
  const { data: memberships, error: membershipError } = await supabase.from("memberships").select("tenant_id,role,tenants(name,slug,status)").eq("user_id", user.id).in("role", ["owner", "manager"]);
  if (membershipError || !memberships?.length) redirect("/painel?erro=sem-permissao");
  const operationalMemberships = memberships.filter((item) => {
    const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants;
    return Boolean(related && ["trial", "active"].includes(related.status));
  });
  const membership = params.tenant
    ? operationalMemberships.find((item) => item.tenant_id === params.tenant)
    : operationalMemberships[0];
  if (!membership && params.tenant) redirect(`/painel/catalogo?tenant=${encodeURIComponent(params.tenant)}&erro=sem-permissao`);
  if (!membership) redirect("/painel?erro=estabelecimento-suspenso");
  const tenant = Array.isArray(membership.tenants) ? membership.tenants[0] : membership.tenants;
  const [categoryResult, productResult] = await Promise.all([
    supabase.from("categories").select("id,name,is_active,sort_order").eq("tenant_id", membership.tenant_id).order("sort_order").order("name").returns<Category[]>(),
    supabase.from("products").select("id,name,description,price_minor,status,image_url,category_id,categories(name)").eq("tenant_id", membership.tenant_id).order("created_at", { ascending: false }).returns<Product[]>(),
  ]);
  const categoriesError = categoryResult.error;
  const productsError = productResult.error;
  const categoryRows = categoryResult.data ?? [];
  const productRows = productResult.data ?? [];
  const loadFailed = Boolean(categoriesError || productsError);
  return (
    <main className="catalog-admin-page">
      <header className="catalog-admin-header"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><nav><Link href={`/painel?tenant=${membership.tenant_id}`}>Painel</Link><form action={signOutAction}><button type="submit">Terminar sessão</button></form></nav></header>
      <section className="catalog-admin-intro"><Link className="catalog-back-link" href={`/painel?tenant=${membership.tenant_id}`}>← Espaço de trabalho</Link><span className="section-label">GESTÃO DA LOJA</span><h1>Catálogo</h1><p>Organize as categorias e mantenha o menu publicado actualizado para os seus clientes.</p><div className="catalog-store-pill"><span /> {tenant?.name ?? "O seu estabelecimento"} {tenant?.slug && <><span className="catalog-store-separator">·</span><Link href={`/loja/${tenant.slug}`} target="_blank">Ver loja pública ↗</Link></>}</div>{operationalMemberships.length > 1 && <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">{operationalMemberships.map((item) => { const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants; return <Link key={item.tenant_id} aria-current={item.tenant_id === membership.tenant_id ? "page" : undefined} href={`/painel/catalogo?tenant=${item.tenant_id}`}>{related?.name ?? "Estabelecimento"}{item.tenant_id === membership.tenant_id ? " · seleccionado" : ""}</Link>; })}</nav>}</section>
      {params.erro && <p className="auth-alert catalog-notice" role="alert">{errors[params.erro] ?? "Não foi possível concluir a operação."}</p>}
      {params.sucesso && <p className="auth-success catalog-notice" role="status">{successes[params.sucesso] ?? "Alterações guardadas."}</p>}
      {loadFailed ? <section className="catalog-panel catalog-load-error" role="alert"><h2>Não foi possível carregar todo o catálogo</h2><p>{categoriesError && productsError ? "Não foi possível carregar as categorias nem os produtos." : categoriesError ? "Não foi possível carregar as categorias." : "Não foi possível carregar os produtos."} Os dados não foram alterados. Tente novamente antes de gerir o menu.</p><Link className="btn btn-secondary" href={`/painel/catalogo?tenant=${membership.tenant_id}`}>Tentar novamente</Link></section> : <>
      <div className="catalog-summary-grid"><article><span>Categorias</span><strong>{categoryRows.length}</strong><small>{categoryRows.filter((c) => c.is_active).length} activas</small></article><article><span>Produtos</span><strong>{productRows.length}</strong><small>{productRows.filter((p) => p.status === "published").length} publicados</small></article><article><span>Rascunhos</span><strong>{productRows.filter((p) => p.status === "draft").length}</strong><small>Não visíveis na loja</small></article></div>
      <div className="catalog-admin-columns">
        <section className="catalog-panel"><div className="catalog-panel-heading"><div><span className="section-label">ORGANIZAÇÃO</span><h2>Categorias</h2></div><span className="catalog-count">{categoryRows.length}</span></div><form action={createCategoryAction} className="catalog-inline-form"><input type="hidden" name="tenantId" value={membership.tenant_id} /><label htmlFor="category-name">Nova categoria</label><div><input id="category-name" name="name" required maxLength={80} placeholder="Ex.: Pratos principais" /><button className="btn btn-primary" type="submit">Adicionar</button></div></form><div className="catalog-category-list">{categoryRows.map((category) => <div className="catalog-category-row" key={category.id}><span className={category.is_active ? "catalog-category-dot active" : "catalog-category-dot"} /><span>{category.name}</span><small>{category.is_active ? "Activa" : "Oculta"}</small><details className="catalog-category-edit"><summary>Editar</summary><form action={updateCategoryAction}><input type="hidden" name="tenantId" value={membership.tenant_id} /><input type="hidden" name="categoryId" value={category.id} /><label>Nome<input name="name" required maxLength={80} defaultValue={category.name} /></label><button type="submit">Guardar nome</button></form></details><form action={toggleCategoryAction}><input type="hidden" name="tenantId" value={membership.tenant_id} /><input type="hidden" name="categoryId" value={category.id} /><input type="hidden" name="active" value={String(!category.is_active)} /><button type="submit">{category.is_active ? "Ocultar" : "Activar"}</button></form></div>)}{categoryRows.length === 0 && <p className="catalog-empty-hint">Crie a primeira categoria para organizar os seus produtos.</p>}</div></section>
        <section className="catalog-panel"><div className="catalog-panel-heading"><div><span className="section-label">MENU DIGITAL</span><h2>Adicionar produto</h2></div></div><form action={createProductAction} className="catalog-product-form"><input type="hidden" name="tenantId" value={membership.tenant_id} /><label>Nome do produto<input name="name" required maxLength={140} placeholder="Ex.: Hambúrguer da casa" /></label><label>Descrição<textarea name="description" rows={3} maxLength={1000} placeholder="Ingredientes ou detalhes importantes (opcional)" /></label><div className="catalog-form-row"><label>Preço (MZN)<input name="price" type="number" required min="0" max="10000000" step="0.01" placeholder="350.00" /></label><label>Categoria<select name="categoryId" defaultValue=""><option value="">Sem categoria</option>{categoryRows.filter((c) => c.is_active).map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label></div><label>Imagem (URL HTTPS, opcional)<input name="imageUrl" type="url" maxLength={500} placeholder="https://..." /></label><label>Publicação<select name="status" defaultValue="draft"><option value="draft">Guardar como rascunho</option><option value="published">Publicar na loja</option></select></label><button className="btn btn-primary catalog-submit" type="submit">Guardar produto</button><p className="catalog-form-footnote">O preço é guardado em meticais. Apenas produtos publicados aparecem no menu público.</p></form></section>
      </div>
      <section className="catalog-panel catalog-products-panel"><div className="catalog-panel-heading"><div><span className="section-label">INVENTÁRIO DO MENU</span><h2>Os seus produtos</h2></div><span className="catalog-count">{productRows.length} no total</span></div>{productRows.length === 0 ? <p className="catalog-empty-hint">Os produtos que adicionar aparecerão aqui para gestão.</p> : <div className="catalog-product-list">{productRows.map((product) => { const category = Array.isArray(product.categories) ? product.categories[0] : product.categories; return <article className="catalog-product-row" key={product.id}><div className="catalog-product-thumb">{product.image_url ? <Image src={product.image_url} alt="" width={96} height={96} sizes="96px" unoptimized /> : <span>✳</span>}</div><div className="catalog-product-main"><h3>{product.name}</h3><p>{product.description || category?.name || "Sem descrição"}</p><strong>{money(product.price_minor)}</strong></div><span className={`catalog-product-status ${product.status}`}>{product.status === "published" ? "Publicado" : product.status === "draft" ? "Rascunho" : "Arquivado"}</span><details className="catalog-product-edit"><summary>Editar produto</summary><form action={updateProductAction} className="catalog-product-edit-form"><input type="hidden" name="tenantId" value={membership.tenant_id} /><input type="hidden" name="productId" value={product.id} /><label>Nome<input name="name" required maxLength={140} defaultValue={product.name} /></label><label>Descrição<textarea name="description" rows={2} maxLength={1000} defaultValue={product.description ?? ""} /></label><div className="catalog-form-row"><label>Preço (MZN)<input name="price" type="number" required min="0" max="10000000" step="0.01" defaultValue={(product.price_minor / 100).toFixed(2)} /></label><label>Categoria<select name="categoryId" defaultValue={product.category_id ?? ""}><option value="">Sem categoria</option>{categoryRows.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div><label>Imagem (URL HTTPS)<input name="imageUrl" type="url" maxLength={500} defaultValue={product.image_url ?? ""} /></label><button className="btn btn-primary" type="submit">Guardar alterações</button></form><form action={updateProductStatusAction} className="catalog-product-action"><input type="hidden" name="tenantId" value={membership.tenant_id} /><input type="hidden" name="productId" value={product.id} /><label>Publicação<select name="status" defaultValue={product.status} aria-label={`Estado de ${product.name}`}><option value="draft">Rascunho</option><option value="published">Publicado</option><option value="archived">Arquivado</option></select></label><button type="submit">Actualizar estado</button></form></details></article>; })}</div>}</section>
      </>}
      <footer className="catalog-admin-footer"><span>TakeTake · Gestão de catálogo</span><Link href="/">Voltar ao site</Link></footer>
    </main>
  );
}
