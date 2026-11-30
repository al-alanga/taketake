import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ erro?: string; tenant?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel");

  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("role, tenant_id, tenants(id,name,slug,status,currency)")
    .eq("user_id", user.id);

  if (error) {
    return <main className="workspace-page"><section className="workspace-card"><h1>Não foi possível carregar o espaço de trabalho.</h1><p>Verifique se as migrações do Supabase foram aplicadas e tente novamente.</p><Link href="/">Voltar ao site</Link></section></main>;
  }
  if (!memberships?.length) redirect("/configurar");
  const eligibleMemberships = memberships.filter((item) => {
    const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants;
    return Boolean(related);
  });
  const membership = params.tenant
    ? eligibleMemberships.find((item) => item.tenant_id === params.tenant)
    : eligibleMemberships[0];
  if (!membership && params.tenant) redirect("/painel?erro=permissao");
  if (!membership) redirect("/configurar");
  const tenantValue = membership.tenants;
  const tenant = Array.isArray(tenantValue) ? tenantValue[0] : tenantValue;
  const operational = !!tenant && ["trial", "active"].includes(tenant.status);
  const canManageOrders = ["owner", "manager", "staff"].includes(membership.role);
  const canUseKitchen = ["owner", "manager", "staff", "kitchen"].includes(membership.role);
  const canManageCatalog = ["owner", "manager"].includes(membership.role);
  const availableTenants = eligibleMemberships.map((item) => ({
    id: item.tenant_id,
    role: item.role,
    tenant: Array.isArray(item.tenants) ? item.tenants[0] : item.tenants,
  }));

  return (
    <main className="workspace-page">
      <header className="workspace-top"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><form action={signOutAction}><button className="workspace-signout" type="submit">Terminar sessão</button></form></header>
      <section className="workspace-welcome">
        <span className="section-label">ESPAÇO DE TRABALHO</span>
        <h1>Olá, bem-vindo ao TakeTake.</h1>
        <p>Acompanhe as encomendas, coordene a cozinha, actualize o menu e consulte os resultados do seu estabelecimento num único espaço.</p>
      </section>
      {operational && <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">OPERAÇÃO DIÁRIA</span><h2>Gerir o serviço de hoje</h2></div><span className="workspace-status">M2</span></div>
        <p>Comece pelas encomendas do dia, acompanhe a preparação na cozinha ou actualize os produtos e preços do menu.</p>
        <div className="operations-actions">
          {canManageOrders && <Link className="btn btn-primary" href={`/painel/encomendas?tenant=${membership.tenant_id}`}>Abrir encomendas <span aria-hidden="true">→</span></Link>}
          {canUseKitchen && <Link className="btn btn-secondary" href={`/cozinha?tenant=${membership.tenant_id}`}>Abrir ecrã da cozinha <span aria-hidden="true">→</span></Link>}
          {canManageCatalog && <Link className="btn btn-secondary" href={`/painel/catalogo?tenant=${membership.tenant_id}`}>Actualizar catálogo <span aria-hidden="true">→</span></Link>}
        </div>
      </section>}
      {["owner", "manager"].includes(membership.role) && <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">CONTA E PAGAMENTOS</span><h2>Faturação e subscrição</h2></div><span className="workspace-status">M5</span></div>
        <p>Consulte o plano, o estado da subscrição e o histórico de pagamentos do seu estabelecimento.</p>
        <Link className="btn btn-primary" href={`/painel/faturacao?tenant=${membership.tenant_id}`}>Consultar faturação <span aria-hidden="true">→</span></Link>
      </section>}
      {operational && ["owner", "manager"].includes(membership.role) && <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">CLIENTES E RETENÇÃO</span><h2>Fidelização e promoções</h2></div><span className="workspace-status">M6</span></div>
        <p>Consulte clientes e pontos gerados pelas encomendas, crie campanhas promocionais e controle os limites de utilização.</p>
        <Link className="btn btn-primary" href={`/painel/fidelizacao?tenant=${membership.tenant_id}`}>Gerir fidelização <span aria-hidden="true">→</span></Link>
      </section>}
      {operational && ["owner", "manager"].includes(membership.role) && <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">DESEMPENHO</span><h2>Analytics do estabelecimento</h2></div><span className="workspace-status">B6</span></div>
        <p>Acompanhe vendas concluídas, ticket médio, cancelamentos, produtos mais vendidos e resultados da fidelização.</p>
        <Link className="btn btn-primary" href={`/painel/analytics?tenant=${membership.tenant_id}`}>Ver analytics <span aria-hidden="true">→</span></Link>
      </section>}
      {!operational && <section className="workspace-card"><h2>Operação temporariamente suspensa</h2><p>O estabelecimento está {tenant?.status === "closed" ? "encerrado" : "suspenso"}. O catálogo, as encomendas e a cozinha estão bloqueados. A faturação continua disponível para regularização.</p></section>}
      {params.erro === "estabelecimento-suspenso" && <p className="auth-alert" role="alert">Esta operação está indisponível porque o estabelecimento não está activo.</p>}
      {availableTenants.length > 1 && <section className="workspace-card"><div className="workspace-card-heading"><div><span className="section-label">ESTABELECIMENTOS</span><h2>Escolher estabelecimento</h2></div></div><nav className="operations-nav" aria-label="Seleccionar estabelecimento">{availableTenants.map((item) => <Link key={item.id} aria-current={item.id === membership.tenant_id ? "page" : undefined} href={`/painel?tenant=${item.id}`}>{item.tenant?.name ?? "Estabelecimento"}{item.id === membership.tenant_id ? " · seleccionado" : ""}</Link>)}</nav></section>}
      <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">ESTABELECIMENTO</span><h2>{tenant?.name ?? "O seu estabelecimento"}</h2></div><span className="workspace-status">{tenant?.status ?? "configuração pendente"}</span></div>
        <dl className="workspace-details"><div><dt>Endereço</dt><dd>{tenant?.slug ? `/${tenant.slug}` : "—"}</dd></div><div><dt>Moeda</dt><dd>{tenant?.currency ?? "MZN"}</dd></div><div><dt>O seu perfil</dt><dd>{membership.role}</dd></div></dl>
      </section>
    </main>
  );
}
