import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ tenantId: string }> };
type Member = { user_id: string; role: "owner" | "manager" | "staff" | "kitchen"; created_at: string };
type Subscription = {
  id: string; plan_code: string; status: string; billing_interval_months: number;
  current_period_start: string | null; current_period_end: string | null;
  trial_ends_at: string | null; created_at: string;
  subscription_plans: { name: string; amount_minor: number; currency: string; is_active: boolean } | { name: string; amount_minor: number; currency: string; is_active: boolean }[] | null;
};
const statusLabels: Record<string, string> = { trial: "Período de teste", active: "Activo", suspended: "Suspenso", closed: "Encerrado" };
const subscriptionLabels: Record<string, string> = { trialing: "Em período de teste", active: "Activa", past_due: "Pagamento em atraso", cancelled: "Cancelada", expired: "Expirada" };
const roleLabels: Record<Member["role"], string> = { owner: "Proprietário", manager: "Gestor", staff: "Atendimento", kitchen: "Cozinha" };
const date = (value: string | null) => value ? new Date(value).toLocaleString("pt-MZ", { timeZone: "Africa/Maputo" }) : "—";
const money = (minor: number, currency: string) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);

export default async function PlatformTenantDetailPage({ params }: Props) {
  const { tenantId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) redirect("/admin/estabelecimentos?erro=dados");
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) redirect("/admin/acesso");
  const { data: admin, error: roleError } = await session.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !admin) redirect("/acesso?erro=sem-permissao");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return <main className="workspace-page"><header className="workspace-top"><Link className="auth-brand" href="/admin/estabelecimentos">← Estabelecimentos</Link></header><section className="workspace-welcome"><h1>Detalhe do estabelecimento.</h1><p className="auth-alert" role="alert">A consulta administrativa não está configurada no servidor.</p></section></main>;
  const adminClient = createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const [tenantResult, membersResult, subscriptionsResult] = await Promise.all([
    adminClient.from("tenants").select("id,name,slug,status,timezone,currency,created_at,updated_at").eq("id", tenantId).maybeSingle(),
    adminClient.from("memberships").select("user_id,role,created_at").eq("tenant_id", tenantId).order("created_at", { ascending: true }),
    adminClient.from("tenant_subscriptions").select("id,plan_code,status,billing_interval_months,current_period_start,current_period_end,trial_ends_at,created_at,subscription_plans!tenant_subscriptions_plan_code_fkey(name,amount_minor,currency,is_active)").eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(10),
  ]);
  const tenant = tenantResult.data;
  if (!tenant) return <main className="workspace-page"><header className="workspace-top"><Link className="auth-brand" href="/admin/estabelecimentos">← Estabelecimentos</Link></header><section className="workspace-welcome"><h1>Estabelecimento não encontrado.</h1><p>O registo não existe ou não está disponível.</p></section></main>;
  const members = (membersResult.data ?? []) as Member[];
  const subscriptions = (subscriptionsResult.data ?? []) as unknown as Subscription[];
  return <main className="workspace-page">
    <header className="workspace-top"><Link className="auth-brand" href="/admin/estabelecimentos">← Estabelecimentos</Link><Link className="auth-brand" href="/admin">Super Admin</Link></header>
    <section className="workspace-welcome"><span className="section-label">B7 · FICHA DO ESTABELECIMENTO</span><h1>{tenant.name}.</h1><p>Resumo administrativo de estado, equipa e facturação. Identificadores de utilizadores são mostrados sem expor dados pessoais de autenticação.</p></section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">ESTABELECIMENTO</span><h2>Dados principais</h2></div><span className="workspace-status">{statusLabels[tenant.status] ?? tenant.status}</span></div>
      <p><strong>Endereço:</strong> /{tenant.slug}</p><p><strong>ID:</strong> <small>{tenant.id}</small></p>
      <p><strong>Fuso horário:</strong> {tenant.timezone} · <strong>Moeda:</strong> {tenant.currency}</p>
      <p><small>Criado em {date(tenant.created_at)} · Actualizado em {date(tenant.updated_at)}</small></p>
      <p><Link className="btn btn-secondary" href={`/admin/auditoria?tipo=tenant&tenant=${tenant.id}`}>Consultar auditoria</Link></p>
    </section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">ACESSO</span><h2>Membros ({members.length})</h2></div></div>
      {membersResult.error ? <p className="auth-alert" role="alert">Não foi possível carregar os membros.</p> : members.length === 0 ? <p>Não existem membros associados.</p> : <div className="admin-payment-list">{members.map((member) => <article className="admin-payment-item" key={member.user_id}><div className="workspace-card-heading"><div><strong>{roleLabels[member.role] ?? member.role}</strong><p><small>Utilizador: {member.user_id}</small></p></div></div><p><small>Associado em {date(member.created_at)}</small></p></article>)}</div>}
    </section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">FACTURAÇÃO</span><h2>Plano e subscrições</h2></div><Link className="btn btn-secondary" href="/admin/subscricoes">Todas as subscrições</Link></div>
      {subscriptionsResult.error ? <p className="auth-alert" role="alert">Não foi possível carregar as subscrições.</p> : subscriptions.length === 0 ? <p>Não existe histórico de subscrição.</p> : <div className="admin-payment-list">{subscriptions.map((item) => { const rawPlan = item.subscription_plans; const plan = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan; return <article className="admin-payment-item" key={item.id}><div className="workspace-card-heading"><div><strong>{plan?.name ?? item.plan_code}</strong><p>{plan ? money(plan.amount_minor, plan.currency) : "Preço indisponível"} · a cada {item.billing_interval_months} mês(es)</p></div><span className="workspace-status">{subscriptionLabels[item.status] ?? item.status}</span></div><p><small>Início: {date(item.current_period_start)} · Fim: {date(item.current_period_end)} · Fim do teste: {date(item.trial_ends_at)}</small></p><p><small>Subscrição: {item.id} · Criada em {date(item.created_at)}</small></p></article>; })}</div>}
      <p><small>Esta página é de consulta. A confirmação de pagamentos continua separada e não se assume que M-Pesa esteja reconciliado sem confirmação válida.</small></p>
    </section>
  </main>;
}
