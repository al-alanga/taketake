import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import StorefrontCheckout from "./storefront-checkout";

type Tenant = { id: string; name: string; slug: string; status: string; currency: string; brand: Record<string, unknown> | null };
type Category = { id: string; name: string; sort_order: number };
type Product = { id: string; category_id: string | null; name: string; description: string; image_url: string | null; price_minor: number; sort_order: number };

function formatPrice(value: number, currency: string) {
  return new Intl.NumberFormat("pt-MZ", { style: "currency", currency: currency || "MZN", maximumFractionDigits: 2 }).format(value / 100);
}

export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) notFound();
  const supabase = createPublicClient();
  if (!supabase) {
    return <main className="storefront-state"><Link href="/" className="storefront-wordmark">TakeTake<span>.</span></Link><h1>Loja temporariamente indisponível</h1><p>Estamos a preparar este estabelecimento. Tente novamente mais tarde.</p></main>;
  }

  const { data: tenant, error } = await supabase.from("tenants").select("id,name,slug,status,currency,brand").eq("slug", slug).in("status", ["trial", "active"]).maybeSingle<Tenant>();
  if (error) {
    return (
      <main className="storefront-state">
        <Link href="/" className="storefront-wordmark">TakeTake<span>.</span></Link>
        <h1>Loja temporariamente indisponível</h1>
        <p>Não foi possível confirmar a disponibilidade deste estabelecimento. Tente novamente mais tarde.</p>
        <Link className="btn btn-secondary" href={`/loja/${slug}`}>Tentar novamente</Link>
      </main>
    );
  }
  if (!tenant) notFound();

  const [categoryResult, productResult] = await Promise.all([
    supabase.from("categories").select("id,name,sort_order").eq("tenant_id", tenant.id).eq("is_active", true).order("sort_order").returns<Category[]>(),
    supabase.from("products").select("id,category_id,name,description,image_url,price_minor,sort_order").eq("tenant_id", tenant.id).eq("status", "published").order("sort_order").returns<Product[]>(),
  ]);
  if (categoryResult.error || productResult.error) {
    return (
      <main className="storefront-state">
        <Link href="/" className="storefront-wordmark">TakeTake<span>.</span></Link>
        <h1>Menu temporariamente indisponível</h1>
        <p>Não foi possível carregar os produtos deste estabelecimento. Nenhuma encomenda deve ser iniciada até o menu estar disponível.</p>
        <Link className="btn btn-secondary" href={`/loja/${tenant.slug}`}>Tentar novamente</Link>
      </main>
    );
  }
  const categories = categoryResult.data;
  const products = productResult.data;

  const brand = tenant.brand && typeof tenant.brand === "object" ? tenant.brand : {};
  const accent = typeof brand.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(brand.accentColor) ? brand.accentColor : "#e9683d";
  const visibleCategories = categories ?? [];
  const activeCategoryIds = new Set(visibleCategories.map((category) => category.id));
  // Products assigned to an inactive category must not silently reappear under
  // "Outras opções"; category visibility is part of public menu visibility.
  const visibleProducts = (products ?? []).filter((product) => !product.category_id || activeCategoryIds.has(product.category_id));

  return (
    <main className="storefront-page" style={{ "--store-accent": accent } as React.CSSProperties}>
      <header className="storefront-header">
        <Link href="/" className="storefront-wordmark">TakeTake<span>.</span></Link>
        <span className="storefront-header-label">MENU DIGITAL</span>
      </header>
      <section className="storefront-hero">
        <div className="storefront-hero-copy">
          <span className="storefront-eyebrow"><span /> PEDIR É SIMPLES</span>
          <h1>{tenant.name}</h1>
          <p>Explore o nosso menu e descubra o que lhe apetece hoje.</p>
        </div>
        <div className="storefront-hero-art" aria-hidden="true"><span>MENU</span><div className="storefront-plate"><i /><i /><i /></div></div>
      </section>
      <nav className="storefront-categories" aria-label="Categorias do menu">
        <a className="storefront-category active" href="#menu">Todos</a>
        {visibleCategories.map((category) => <a className="storefront-category" href={`#categoria-${category.id}`} key={category.id}>{category.name}</a>)}
      </nav>
      <section className="storefront-menu" id="menu">
        <div className="storefront-menu-heading"><div><span className="storefront-eyebrow">FEITO PARA SI</span><h2>O nosso menu</h2></div><span className="storefront-count">{visibleProducts.length} {visibleProducts.length === 1 ? "opção" : "opções"}</span></div>
        {visibleProducts.length === 0 ? <div className="storefront-empty"><div className="storefront-empty-icon">⌁</div><h3>Estamos a preparar o menu.</h3><p>As opções deste estabelecimento estarão disponíveis em breve.</p></div> : (
          <div className="storefront-product-groups">
            {visibleCategories.map((category) => {
              const items = visibleProducts.filter((product) => product.category_id === category.id);
              if (!items.length) return null;
              return <section className="storefront-category-section" id={`categoria-${category.id}`} key={category.id}><h3>{category.name}</h3><div className="storefront-product-grid">{items.map((product) => <article className="storefront-product-card" key={product.id}><div className="storefront-product-image">{product.image_url ? <Image src={product.image_url} alt="" width={640} height={420} sizes="(max-width: 700px) 90vw, 360px" loading="lazy" unoptimized /> : <span aria-hidden="true">✳</span>}</div><div className="storefront-product-info"><h4>{product.name}</h4>{product.description && <p>{product.description}</p>}<strong>{formatPrice(product.price_minor, tenant.currency)}</strong></div></article>)}</div></section>;
            })}
            {visibleProducts.some((product) => !product.category_id || !visibleCategories.some((category) => category.id === product.category_id)) && <section className="storefront-category-section"><h3>Outras opções</h3><div className="storefront-product-grid">{visibleProducts.filter((product) => !product.category_id || !visibleCategories.some((category) => category.id === product.category_id)).map((product) => <article className="storefront-product-card" key={product.id}><div className="storefront-product-image">{product.image_url ? <Image src={product.image_url} alt="" width={640} height={420} sizes="(max-width: 700px) 90vw, 360px" loading="lazy" unoptimized /> : <span aria-hidden="true">✳</span>}</div><div className="storefront-product-info"><h4>{product.name}</h4>{product.description && <p>{product.description}</p>}<strong>{formatPrice(product.price_minor, tenant.currency)}</strong></div></article>)}</div></section>}
          </div>
        )}
      </section>
      <StorefrontCheckout slug={tenant.slug} currency={tenant.currency} products={visibleProducts.map((product) => ({ ...product, description: product.description ?? "" }))} />
      <footer className="storefront-footer"><span>{tenant.name}</span><span>Menu digital por <Link href="/">TakeTake</Link></span></footer>
    </main>
  );
}
