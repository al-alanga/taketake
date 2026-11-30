import Link from "next/link";
import PlatformAdminModuleNav from "../PlatformAdminModuleNav";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type Subscription = {
  id: string;
  tenant_id: string;
  plan_code: string;
  status: "trialing" | "active" | "past_due" | "cancelled" | "expired";
  billing_interval_months: number;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  tenant: { name: string; slug: string; status: string } | null;
  plan: { name: string; amount_minor: number; currency: string; is_active: boolean } | null;
};
type Props = { searchParams: Promise<{ estado?: string; page?: string }> };
const labels: Record<Subscription["status"], string> = {
  trialing: "Em período de teste", active: "Activa", past_due: "Pagamento em atraso",
  cancelled: "Cancelada", expired: "Expirada",
};
const money = (minor: number, currency: string) => new Intl.NumberFormat("pt-MZ", {
  style: "currency", currency, maximumFractionDigits: 2,
}).format(minor / 100);
const date = (value: string | null) => value ? new Date(value).toLocaleDateString("pt-MZ", { timeZone: "Africa/Maputo" }) : "—";

export default async function PlatformSubscriptionsPage({ searchParams }: Props) {
  const params = await searchParams;
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) redirect("/admin/acesso");
  const { data: admin, error: roleError } = await session.from("platform_admins")
    .select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !admin) redirect("/acesso?erro=sem-permissao");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link></header>
    <section className="workspace-welcome"><span className="section-label">B7 · FACTURAÇÃO</span><h1>Planos e subscrições.</h1><p className="auth-alert" role="alert">Consulta administrativa indisponível: falta configuração segura no servidor.</p></section>
  </main>;

  const adminClient = createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const status = ["trialing", "active", "past_due", "cancelled", "expired"].includes(params.estado ?? "") ? params.estado! : "";
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
  let query = adminClient.from("tenant_subscriptions")
    .select("id,tenant_id,plan_code,status,billing_interval_months,current_period_start,current_period_end,trial_ends_at,cancel_at_period_end,created_at,tenants!tenant_subscriptions_tenant_id_fkey(name,slug,status),subscription_plans!tenant_subscriptions_plan_code_fkey(name,amount_minor,currency,is_active)", { count: "exact" })
    .order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query.range((page - 1) * 25, page * 25 - 1);
  const rows = (data ?? []).map((raw) => {
    const value = raw as unknown as Record<string, unknown>;
    const tenant = value.tenants as Subscription["tenant"] | Subscription["tenant"][] | null;
    const plan = value.subscription_plans as Subscription["plan"] | Subscription["plan"][] | null;
    return {
      ...value,
      tenant: Array.isArray(tenant) ? tenant[0] ?? null : tenant,
      plan: Array.isArray(plan) ? plan[0] ?? null : plan,
    } as Subscription;
  });
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / 25));
  const urlFor = (p: number) => {
    const queryParams = new URLSearchParams();
    if (status) queryParams.set("estado", status);
    queryParams.set("page", String(p));
    return `/admin/subscricoes?${queryParams.toString()}`;
  };

  return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link className="auth-brand" href="/">Tekateka<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">B7 · FACTURAÇÃO</span><h1>Planos e subscrições.</h1><p>Consulta central do plano contratado, estado da subscrição e período de serviço. Esta vista é apenas de leitura; pagamentos não confirmados não são tratados como receita.</p></section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">CONTRATOS</span><h2>{total.toLocaleString("pt-MZ")} subscrição(ões)</h2></div><Link className="btn btn-secondary" href="/admin/billing">Rever pagamentos</Link></div>
      <form method="get" className="auth-form admin-provision-form">
        <label>Estado da subscrição<select name="estado" defaultValue={status}><option value="">Todos os estados</option><option value="trialing">Em período de teste</option><option value="active">Activa</option><option value="past_due">Pagamento em atraso</option><option value="cancelled">Cancelada</option><option value="expired">Expirada</option></select></label>
        <button className="btn btn-primary" type="submit">Filtrar</button>
      </form>
      {error && <p className="auth-alert" role="alert">Não foi possível carregar as subscrições. Tente novamente.</p>}
      {!error && rows.length === 0 && <p>Não existem subscrições para este filtro.</p>}
      {rows.length > 0 && <div className="admin-payment-list">{rows.map((item) => <article className="admin-payment-item" key={item.id}>
        <div className="workspace-card-heading"><div><strong>{item.tenant?.name ?? "Estabelecimento indisponível"}</strong><p>/{item.tenant?.slug ?? "—"} · Plano {item.plan?.name ?? item.plan_code}</p></div><span className="workspace-status">{labels[item.status] ?? item.status}</span></div>
        <p>{item.plan ? money(item.plan.amount_minor, item.plan.currency) : "Preço indisponível"} · cobrança a cada {item.billing_interval_months} mês(es)</p>
        <p><small>Início: {date(item.current_period_start)} · Fim: {date(item.current_period_end)} · Fim de teste: {date(item.trial_ends_at)}</small></p>
        {item.cancel_at_period_end && <p className="auth-alert">Cancelamento agendado para o fim do período.</p>}
        <p><small>Estado da loja: {item.tenant?.status ?? "—"} · Plano actualmente {item.plan?.is_active ? "disponível" : "inactivo"}.</small></p>
      </article>)}</div>}
      <div className="workspace-next"><p>Página {page} de {pages}; 25 registos por página.</p><div className="admin-payment-actions">{page > 1 && <Link className="btn btn-secondary" href={urlFor(page - 1)}>Anterior</Link>}{page < pages && <Link className="btn btn-secondary" href={urlFor(page + 1)}>Seguinte</Link>}</div></div>
    </section>
    <section className="workspace-card"><span className="section-label">OUTRAS OPERAÇÕES</span><h2>Administração</h2><div className="admin-payment-actions"><Link className="btn btn-secondary" href="/admin/estabelecimentos">Estabelecimentos</Link><Link className="btn btn-secondary" href="/admin/billing">Pagamentos</Link></div></section>
  </main>;
}
