import Link from "next/link";
import PlatformAdminModuleNav from "../PlatformAdminModuleNav";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";
import { changeTenantStatusAction } from "./actions";

type Tenant = {
  id: string;
  name: string;
  slug: string;
  status: "trial" | "active" | "suspended" | "closed";
  created_at: string;
  updated_at: string;
};
type Props = { searchParams: Promise<{ q?: string; estado?: string; page?: string; erro?: string; actualizado?: string }> };

const statusLabels: Record<Tenant["status"], string> = {
  trial: "Período de teste",
  active: "Activo",
  suspended: "Suspenso",
  closed: "Encerrado",
};
const errorLabels: Record<string, string> = {
  dados: "Os dados enviados não são válidos.",
  permissao: "A sua conta não tem autorização para alterar estabelecimentos.",
  "nao-encontrado": "O estabelecimento indicado já não existe.",
  actualizar: "Não foi possível alterar o estado. Confirme a migração B7 e tente novamente.",
};

export default async function TenantAdministrationPage({ searchParams }: Props) {
  const params = await searchParams;
  const sessionClient = await createClient();
  const { data: { user }, error: authError } = await sessionClient.auth.getUser();
  if (authError || !user) redirect("/admin/acesso");
  const { data: platformAdmin, error: roleError } = await sessionClient
    .from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !platformAdmin) redirect("/acesso?erro=sem-permissao");

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) {
    return <main className="workspace-page">
    <PlatformAdminModuleNav />
      <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link></header>
      <section className="workspace-welcome"><span className="section-label">B7 · PLATFORM ADMIN</span><h1>Estabelecimentos.</h1><p className="auth-alert" role="alert">A consulta administrativa não está configurada no servidor. A chave de serviço não é exposta ao browser.</p></section>
    </main>;
  }

  const adminClient = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const q = (params.q ?? "").trim().slice(0, 80);
  const statusFilter = ["trial", "active", "suspended", "closed"].includes(params.estado ?? "") ? params.estado! : "";
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
  let query = adminClient.from("tenants")
    .select("id,name,slug,status,created_at,updated_at", { count: "exact" })
    .order("created_at", { ascending: false });
  if (q) query = query.or(`name.ilike.%${q.replace(/[%_,()]/g, "")}%,slug.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  if (statusFilter) query = query.eq("status", statusFilter);
  const from = (page - 1) * 25;
  const { data, error, count } = await query.range(from, from + 24);
  const tenants = (data ?? []) as Tenant[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / 25));
  const makeUrl = (nextPage: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (statusFilter) search.set("estado", statusFilter);
    search.set("page", String(nextPage));
    return `/admin/estabelecimentos?${search.toString()}`;
  };

  return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top">
      <Link className="auth-brand" href="/admin">← Super Admin</Link>
      <form action={signOutAction}><button className="workspace-signout" type="submit">Terminar sessão</button></form>
    </header>
    <section className="workspace-welcome">
      <span className="section-label">B7 · PLATFORM ADMIN</span>
      <h1>Estabelecimentos.</h1>
      <p>Consulte e gira o ciclo de vida de cada loja. Todas as alterações de estado passam por uma função SQL protegida e ficam registadas na auditoria.</p>
    </section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">DIRECTÓRIO</span><h2>{total.toLocaleString("pt-MZ")} estabelecimento(s)</h2></div><Link className="btn btn-secondary" href="/admin">Administração</Link></div>
      {params.actualizado === "1" && <p className="auth-success" role="status">Estado actualizado. A alteração foi registada na auditoria.</p>}
      {params.erro && <p className="auth-alert" role="alert">{errorLabels[params.erro] ?? "Não foi possível concluir a operação."}</p>}
      {error && <p className="auth-alert" role="alert">Não foi possível carregar os estabelecimentos. Tente novamente.</p>}
      <form method="get" className="auth-form admin-provision-form">
        <label>Pesquisar por nome ou endereço<input name="q" defaultValue={q} maxLength={80} placeholder="Ex.: restaurante-maputo" /></label>
        <label>Estado<select name="estado" defaultValue={statusFilter}><option value="">Todos os estados</option><option value="trial">Período de teste</option><option value="active">Activo</option><option value="suspended">Suspenso</option><option value="closed">Encerrado</option></select></label>
        <button className="btn btn-primary" type="submit">Filtrar</button>
      </form>
      {tenants.length === 0 ? <p>{error ? "Os dados não estão disponíveis neste momento." : "Não foram encontrados estabelecimentos para estes filtros."}</p> :
        <div className="admin-payment-list">{tenants.map((tenant) => <article className="admin-payment-item" key={tenant.id}>
          <div className="workspace-card-heading"><div><strong>{tenant.name}</strong><p>/{tenant.slug}</p><p><small>UUID: {tenant.id}</small></p><p><Link className="btn btn-secondary" href={`/admin/estabelecimentos/${tenant.id}`}>Ver ficha completa</Link></p></div><span className="workspace-status">{statusLabels[tenant.status]}</span></div>
          <p><small>Criado em {new Date(tenant.created_at).toLocaleString("pt-MZ")} · Actualizado em {new Date(tenant.updated_at).toLocaleString("pt-MZ")}</small></p>
          <form action={changeTenantStatusAction} className="admin-payment-actions">
            <input type="hidden" name="tenantId" value={tenant.id} />
            <label>Alterar estado<select name="status" defaultValue={tenant.status}><option value="trial">Período de teste</option><option value="active">Activo</option><option value="suspended">Suspenso</option><option value="closed">Encerrado</option></select></label>
            <button className="btn btn-secondary" type="submit">Guardar estado</button>
          </form>
        </article>)}</div>}
      <div className="workspace-next"><p>Página {page} de {pages}. A lista apresenta 25 registos por página.</p><div className="admin-payment-actions">
        {page > 1 && <Link className="btn btn-secondary" href={makeUrl(page - 1)}>Anterior</Link>}
        {page < pages && <Link className="btn btn-secondary" href={makeUrl(page + 1)}>Seguinte</Link>}
      </div></div>
    </section>
  </main>;
}
