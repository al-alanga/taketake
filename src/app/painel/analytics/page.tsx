import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";

type Props = { searchParams: Promise<{ from?: string; to?: string; tenant?: string }> };
type Summary = {
  orders: number;
  completed_orders: number;
  cancelled_orders: number;
  gross_minor: number;
  discount_minor: number;
  net_minor: number;
  average_ticket_minor: number;
};
type Analytics = {
  from: string;
  to: string;
  summary: Summary;
  previous_period: Summary;
  daily: { date: string; orders: number; completed_orders: number; cancelled_orders: number; net_minor: number }[];
  top_products: { name: string; quantity: number; revenue_minor: number }[];
  promotions: { redemptions: number; discount_minor: number; distinct_promotions: number };
  loyalty: { points_earned: number; points_reversed: number; net_points: number };
};

const maputoDate = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Maputo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const money = (minor: number) => new Intl.NumberFormat("pt-MZ", {
  style: "currency", currency: "MZN", maximumFractionDigits: 2,
}).format((Number(minor) || 0) / 100);
const number = (value: number) => new Intl.NumberFormat("pt-MZ").format(Number(value) || 0);
const percentChange = (current: number, previous: number) => {
  if (previous === 0) return current === 0 ? "Sem variação" : "Novo período com actividade";
  const change = ((current - previous) / Math.abs(previous)) * 100;
  const formatted = new Intl.NumberFormat("pt-MZ", { maximumFractionDigits: 1 }).format(Math.abs(change));
  return `${change > 0 ? "+" : change < 0 ? "−" : ""}${formatted}% face ao período anterior`;
};
const validDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isSummary(value: unknown): value is Summary {
  if (!isRecord(value)) return false;
  return ["orders", "completed_orders", "cancelled_orders", "gross_minor", "discount_minor", "net_minor", "average_ticket_minor"]
    .every((key) => isCount(value[key]));
}

function isAnalyticsPayload(value: unknown): value is Analytics {
  if (!isRecord(value) || !isSummary(value.summary) || !isSummary(value.previous_period)
    || typeof value.from !== "string" || !validDate(value.from)
    || typeof value.to !== "string" || !validDate(value.to)
    || !Array.isArray(value.daily) || !Array.isArray(value.top_products)
    || !isRecord(value.promotions) || !isRecord(value.loyalty)) return false;

  const dailyValid = value.daily.every((day) => isRecord(day)
    && typeof day.date === "string" && validDate(day.date)
    && isCount(day.orders) && isCount(day.completed_orders)
    && isCount(day.cancelled_orders) && isCount(day.net_minor));
  const productsValid = value.top_products.every((product) => isRecord(product)
    && typeof product.name === "string" && product.name.length <= 200
    && isCount(product.quantity) && isCount(product.revenue_minor));
  const promotionsValid = isCount(value.promotions.redemptions)
    && isCount(value.promotions.discount_minor) && isCount(value.promotions.distinct_promotions);
  const loyaltyValid = isCount(value.loyalty.points_earned)
    && isCount(value.loyalty.points_reversed) && isCount(value.loyalty.net_points);
  return dailyValid && productsValid && promotionsValid && loyaltyValid;
}

export default async function AnalyticsPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/analytics");

  const { data: memberships, error: membershipError } = await supabase
    .from("memberships")
    .select("tenant_id, role, tenants(name,status)")
    .eq("user_id", user.id)
    .in("role", ["owner", "manager"])
    .order("created_at", { ascending: true });
  if (membershipError || !memberships?.length) redirect("/painel?erro=sem-permissao");
  const operationalMemberships = memberships.filter((item) => {
    const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants;
    return Boolean(related && ["trial", "active"].includes(related.status));
  });
  const membership = params.tenant
    ? operationalMemberships.find((item) => item.tenant_id === params.tenant)
    : operationalMemberships[0];
  if (!membership && params.tenant) redirect("/painel/analytics?erro=sem-permissao");
  if (!membership) redirect("/painel?erro=estabelecimento-suspenso");
  const tenantValue = membership.tenants;
  const tenant = Array.isArray(tenantValue) ? tenantValue[0] : tenantValue;

  const to = validDate(params.to) ? params.to! : maputoDate();
  const fallbackFrom = new Date(Date.parse(`${to}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const from = validDate(params.from) ? params.from! : fallbackFrom;
  const rangeDays = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
  const invalidRange = rangeDays < 0 || rangeDays > 365;
  let analytics: Analytics | null = null;
  let loadError = false;
  if (!invalidRange) {
    try {
      const { data, error } = await supabase.rpc("get_tenant_analytics", {
        p_tenant_id: membership.tenant_id,
        p_from: from,
        p_to: to,
      });
      if (error) {
        console.error("Tenant analytics RPC failed:", error.code);
        loadError = true;
      } else if (isAnalyticsPayload(data)) {
        analytics = data;
      } else {
        console.error("Tenant analytics RPC returned an invalid payload");
        loadError = true;
      }
    } catch (error) {
      console.error("Tenant analytics RPC threw:", error instanceof Error ? error.name : "unknown");
      loadError = true;
    }
  }

  const emptySummary: Summary = { orders: 0, completed_orders: 0, cancelled_orders: 0, gross_minor: 0, discount_minor: 0, net_minor: 0, average_ticket_minor: 0 };
  const summary = analytics?.summary ?? emptySummary;
  const previous = analytics?.previous_period ?? emptySummary;
  const cards = [
    { label: "Vendas líquidas", value: money(summary?.net_minor ?? 0), detail: `${number(summary?.completed_orders ?? 0)} encomendas concluídas` },
    { label: "Encomendas", value: number(summary?.orders ?? 0), detail: `${number(summary?.cancelled_orders ?? 0)} canceladas` },
    { label: "Ticket médio", value: money(summary?.average_ticket_minor ?? 0), detail: "Por encomenda concluída" },
    { label: "Descontos concedidos", value: money(summary?.discount_minor ?? 0), detail: `${number(analytics?.promotions.redemptions ?? 0)} utilizações de promoções` },
  ];

  return (
    <main className="workspace-page">
      <header className="workspace-top">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <nav className="operations-nav"><Link href={"/painel?tenant=" + membership.tenant_id}>Painel</Link><Link href={"/painel/encomendas?tenant=" + membership.tenant_id}>Encomendas</Link><Link href={"/painel/catalogo?tenant=" + membership.tenant_id}>Catálogo</Link></nav>
        <form action={signOutAction}><button className="workspace-signout" type="submit">Terminar sessão</button></form>
      </header>
      <section className="workspace-welcome">
        <span className="section-label">DESEMPENHO DO ESTABELECIMENTO</span>
        <h1>Analytics</h1>
        <p>{tenant?.name ?? "O seu estabelecimento"} · vendas, encomendas, produtos e fidelização.</p>
      </section>
      {operationalMemberships.length > 1 && <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">{operationalMemberships.map((item) => { const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants; return <Link key={item.tenant_id} aria-current={item.tenant_id === membership.tenant_id ? "page" : undefined} href={"/painel/analytics?tenant=" + item.tenant_id + "&from=" + from + "&to=" + to}>{related?.name ?? "Estabelecimento"}{item.tenant_id === membership.tenant_id ? " · seleccionado" : ""}</Link>; })}</nav>}
      <section className="workspace-card" style={{ marginBottom: 20 }}>
        <form method="get" className="analytics-filter">
          <input type="hidden" name="tenant" value={membership.tenant_id}/>
          <label>De <input type="date" name="from" defaultValue={from} required /></label>
          <label>Até <input type="date" name="to" defaultValue={to} required /></label>
          <button className="btn btn-primary" type="submit">Aplicar período</button>
          <span className="analytics-period-note">Máximo de 366 dias por consulta</span>
        </form>
      </section>
      {invalidRange && <p className="auth-alert" role="alert">O intervalo é inválido. Escolha um período de até 366 dias.</p>}
      {loadError && <p className="auth-alert" role="alert">Não foi possível carregar as métricas. Confirme as permissões e tente novamente.</p>}
      {!invalidRange && !loadError && analytics && <>
        <section className="analytics-summary-grid">
          {cards.map((card) => <article className="analytics-summary-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.detail}</small></article>)}
        </section>
        <section className="workspace-card analytics-section">
          <div className="analytics-section-heading"><div><span className="section-label">TENDÊNCIA DIÁRIA</span><h2>Vendas concluídas</h2></div><span className="analytics-muted">{from} — {to}</span></div>
          <div className="analytics-daily-list">
            {analytics.daily.map((day) => {
              const max = Math.max(1, ...analytics!.daily.map((item) => item.net_minor));
              const width = Math.round((day.net_minor / max) * 100);
              return <div className="analytics-day" key={day.date}>
                <time>{new Intl.DateTimeFormat("pt-MZ", { timeZone: "Africa/Maputo", day: "2-digit", month: "short" }).format(new Date(`${day.date}T12:00:00Z`))}</time>
                <div className="analytics-bar-track"><span style={{ width: `${width}%` }} /></div>
                <strong>{money(day.net_minor)}</strong>
                <small>{number(day.orders)} enc.</small>
              </div>;
            })}
          </div>
        </section>
        <div className="analytics-two-columns">
          <section className="workspace-card analytics-section">
            <div className="analytics-section-heading"><div><span className="section-label">PRODUTOS</span><h2>Mais vendidos</h2></div></div>
            {analytics.top_products.length ? <div className="analytics-table">{analytics.top_products.map((product) => <div className="analytics-table-row" key={product.name}><div><strong>{product.name}</strong><small>{number(product.quantity)} unidades</small></div><strong>{money(product.revenue_minor)}</strong></div>)}</div> : <p className="analytics-empty">Ainda não há vendas concluídas neste período.</p>}
          </section>
          <section className="workspace-card analytics-section">
            <div className="analytics-section-heading"><div><span className="section-label">CLIENTES E FIDELIZAÇÃO</span><h2>Resumo do período</h2></div></div>
            <dl className="analytics-facts">
              <div><dt>Encomendas concluídas</dt><dd>{number(summary.completed_orders)}</dd></div>
              <div><dt>Cancelamentos</dt><dd>{number(summary.cancelled_orders)}</dd></div>
              <div><dt>Pontos emitidos</dt><dd>{number(analytics.loyalty.points_earned)}</dd></div>
              <div><dt>Pontos revertidos</dt><dd>{number(analytics.loyalty.points_reversed)}</dd></div>
              <div><dt>Saldo de pontos gerado</dt><dd>{number(analytics.loyalty.net_points)}</dd></div>
              <div><dt>Descontos em promoções</dt><dd>{money(analytics.promotions.discount_minor)}</dd></div>
            </dl>
          </section>
        </div>
        <section className="workspace-card analytics-section">
          <div className="analytics-section-heading"><div><span className="section-label">COMPARAÇÃO</span><h2>Período anterior</h2></div></div>
          <div className="analytics-compare-grid">
            <div><span>Vendas líquidas anteriores</span><strong>{money(previous.net_minor)}</strong><small>{number(previous.completed_orders)} concluídas</small></div>
            <div><span>Vendas líquidas actuais</span><strong>{money(summary.net_minor)}</strong><small>{percentChange(summary.net_minor, previous.net_minor)}</small></div>
            <div><span>Encomendas anteriores</span><strong>{number(previous.orders)}</strong><small>{number(previous.cancelled_orders)} canceladas</small></div>
            <div><span>Encomendas actuais</span><strong>{number(summary.orders)}</strong><small>{percentChange(summary.orders, previous.orders)}</small></div>
          </div>
          <p className="analytics-muted">A variação compara valores absolutos com o período imediatamente anterior, de igual duração. Quando o período anterior não tem actividade, o painel indica um novo período com actividade em vez de apresentar uma percentagem enganadora. A receita considera apenas encomendas concluídas.</p>
        </section>
      </>}
      {!invalidRange && !loadError && !analytics && <section className="workspace-card"><h2>Sem dados para apresentar</h2><p>Não existem métricas disponíveis para este período.</p></section>}
    </main>
  );
}
