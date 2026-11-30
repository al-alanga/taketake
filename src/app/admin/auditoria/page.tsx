import Link from "next/link";
import PlatformAdminModuleNav from "../PlatformAdminModuleNav";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type AuditEvent = {
  id: number;
  tenant_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};
type Props = { searchParams: Promise<{ tipo?: string; acao?: string; tenant?: string; page?: string }> };
const dateTime = (value: string) => new Date(value).toLocaleString("pt-MZ", { timeZone: "Africa/Maputo" });
const safeMetadata = (metadata: Record<string, unknown>) => Object.entries(metadata ?? {})
  .filter(([key, value]) => !/(password|secret|token|credential|authorization|phone|email|address|proof|key)/i.test(key) && ["string", "number", "boolean"].includes(typeof value))
  .slice(0, 8)
  .map(([key, value]) => `${key}: ${String(value).slice(0, 140)}`);

export default async function PlatformAuditPage({ searchParams }: Props) {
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
    <section className="workspace-welcome"><span className="section-label">B7 · AUDITORIA</span><h1>Registo de actividade.</h1><p className="auth-alert" role="alert">Consulta indisponível: falta configuração segura no servidor.</p></section>
  </main>;

  const client = createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const entityType = ["tenant", "billing_payment", "subscription", "subscription_plan", "platform_admin"].includes(params.tipo ?? "") ? params.tipo! : "";
  const action = (params.acao ?? "").trim().slice(0, 80);
  const tenantId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.tenant ?? "") ? params.tenant! : "";
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
  let query = client.from("audit_logs")
    .select("id,tenant_id,actor_user_id,action,entity_type,entity_id,metadata,created_at", { count: "exact" })
    .order("created_at", { ascending: false });
  if (entityType) query = query.eq("entity_type", entityType);
  if (tenantId) query = query.eq("tenant_id", tenantId);
  if (action) query = query.ilike("action", `%${action.replace(/[%_,()]/g, "")}%`);
  const { data, error, count } = await query.range((page - 1) * 50, page * 50 - 1);
  const events = (data ?? []) as AuditEvent[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / 50));
  const urlFor = (nextPage: number) => {
    const search = new URLSearchParams();
    if (entityType) search.set("tipo", entityType);
    if (tenantId) search.set("tenant", tenantId);
    if (action) search.set("acao", action);
    search.set("page", String(nextPage));
    return `/admin/auditoria?${search.toString()}`;
  };

  return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link className="auth-brand" href="/">TakeTake<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">B7 · AUDITORIA</span><h1>Registo de actividade.</h1><p>Histórico de acções administrativas e operacionais. Os eventos são apresentados do mais recente para o mais antigo; campos potencialmente sensíveis são omitidos da visualização.</p></section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">LOG DE AUDITORIA</span><h2>{total.toLocaleString("pt-MZ")} evento(s)</h2></div><Link className="btn btn-secondary" href="/admin">Administração</Link></div>
      <form method="get" className="auth-form admin-provision-form">
        <label>Tipo de entidade<select name="tipo" defaultValue={entityType}><option value="">Todos os tipos</option><option value="tenant">Estabelecimento</option><option value="billing_payment">Pagamento</option><option value="subscription">Subscrição</option><option value="subscription_plan">Plano</option><option value="platform_admin">Administrador</option></select></label>
        <label>Acção contém<input name="acao" defaultValue={action} maxLength={80} placeholder="Ex.: platform.tenant_status_changed" /></label>
        <label>ID do estabelecimento<input name="tenant" defaultValue={tenantId} maxLength={36} placeholder="UUID do estabelecimento" /></label>
        <button className="btn btn-primary" type="submit">Filtrar</button>
      </form>
      {error && <p className="auth-alert" role="alert">Não foi possível carregar o registo de auditoria.</p>}
      {!error && events.length === 0 && <p>Não existem eventos para estes filtros.</p>}
      {events.length > 0 && <div className="admin-payment-list">{events.map((event) => <article className="admin-payment-item" key={event.id}>
        <div className="workspace-card-heading"><div><strong>{event.action}</strong><p>{event.entity_type} · {event.entity_id ?? "sem identificador"}</p></div><span className="workspace-status">{dateTime(event.created_at)}</span></div>
        <p><small>Actor: {event.actor_user_id ?? "sistema"} · Estabelecimento: {event.tenant_id ?? "plataforma"}</small></p>
        {safeMetadata(event.metadata).length > 0 && <ul>{safeMetadata(event.metadata).map((item) => <li key={item}><small>{item}</small></li>)}</ul>}
      </article>)}</div>}
      <div className="workspace-next"><p>Página {page} de {pages}; 50 eventos por página.</p><div className="admin-payment-actions">{page > 1 && <Link className="btn btn-secondary" href={urlFor(page - 1)}>Anterior</Link>}{page < pages && <Link className="btn btn-secondary" href={urlFor(page + 1)}>Seguinte</Link>}</div></div>
    </section>
  </main>;
}
