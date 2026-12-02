import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BillingHistory from "./BillingHistory";
import BillingPaymentForm from "./BillingPaymentForm";
import { isTenantBillableStatus } from "@/lib/tenant-lifecycle";

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/acesso?next=/painel/faturacao");
  const { data: memberships, error } = await supabase.from("memberships").select("tenant_id,role,tenants(name,status)").eq("user_id",user.id).in("role",["owner","manager"]).order("tenant_id",{ascending:true});
  if (error || !memberships?.length) redirect("/painel");
  const membership = params.tenant ? memberships.find((item) => item.tenant_id === params.tenant) : memberships[0];
  if (!membership || !["owner","manager"].includes(membership.role)) redirect("/painel?erro=sem-permissao");
  const tenant = Array.isArray(membership.tenants) ? membership.tenants[0] : membership.tenants;
  return <main className="workspace-page">
    <header className="workspace-top"><Link className="auth-brand" href="/painel">← Espaço de trabalho</Link><Link href="/" className="auth-brand">TakeTake<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">CONTA E PAGAMENTOS</span><h1>Faturação do estabelecimento.</h1><p>{tenant?.name ?? "Estabelecimento"} · consulte a subscrição e o histórico de pagamentos.</p>{memberships.length > 1 && <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">{memberships.map((item) => { const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants; return <Link key={item.tenant_id} aria-current={item.tenant_id === membership.tenant_id ? "page" : undefined} href={"/painel/faturacao?tenant=" + item.tenant_id}>{related?.name ?? "Estabelecimento"}{item.tenant_id === membership.tenant_id ? " · seleccionado" : ""}</Link>; })}</nav>}</section>
    <BillingHistory tenantId={membership.tenant_id} />
    {isTenantBillableStatus(tenant?.status) ? <BillingPaymentForm tenantId={membership.tenant_id} /> : (
      <section className="workspace-card" role="status">
        <h2>Pagamentos novos indisponíveis</h2>
        <p>Este estabelecimento está encerrado. O histórico de subscrição e pagamentos continua disponível para consulta.</p>
      </section>
    )}
  </main>;
}