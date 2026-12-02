import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";
import { createPromotionAction, setPromotionStatusAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; sucesso?: string; tenant?: string }> };
type Customer = { id: string; display_name: string; phone_normalized: string; orders_count: number; completed_orders_count: number; lifetime_spend_minor: number; loyalty_points_balance: number; last_order_at: string };
type Promotion = { id: string; code: string; name: string; discount_type: "fixed" | "percentage"; discount_value: number; minimum_subtotal_minor: number; usage_count: number; usage_limit: number | null; per_customer_limit: number; is_active: boolean; starts_at: string; ends_at: string | null };
const money = (value: number) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency: "MZN" }).format(value / 100);
const errors: Record<string,string> = { promocao: "Verifique o código, desconto, valores e validade da promoção.", "promocao-fora-validade": "A promoção não pode ser activada: confirme a data de início, a data de fim e o limite de utilizações.", "codigo-duplicado": "Já existe uma promoção com esse código.", guardar: "Não foi possível guardar a alteração." };
const successes: Record<string,string> = { promocao: "Promoção criada como inactiva. Active-a quando estiver pronta.", estado: "Estado da promoção actualizado." };

export default async function LoyaltyPromotionsPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/painel/fidelizacao");
  const { data: memberships, error: membershipError } = await supabase.from("memberships")
    .select("tenant_id,role,tenants(name,status)").eq("user_id", user.id)
    .in("role", ["owner", "manager"]).order("created_at", { ascending: true });
  if (membershipError || !memberships?.length) redirect("/painel?erro=sem-permissao");
  const operationalMemberships = memberships.filter((item) => {
    const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants;
    return Boolean(related && ["trial", "active"].includes(related.status));
  });
  const membership = params.tenant
    ? operationalMemberships.find((item) => item.tenant_id === params.tenant)
    : operationalMemberships[0];
  if (!membership && params.tenant) redirect("/painel/fidelizacao?erro=sem-permissao");
  if (!membership) redirect("/painel?erro=estabelecimento-suspenso");
  const tenant = Array.isArray(membership.tenants) ? membership.tenants[0] : membership.tenants;
  const [{ data: customers, error: customersError }, { data: promotions, error: promotionsError }] = await Promise.all([
    supabase.from("customers").select("id,display_name,phone_normalized,orders_count,completed_orders_count,lifetime_spend_minor,loyalty_points_balance,last_order_at").eq("tenant_id", membership.tenant_id).order("last_order_at", { ascending: false }).limit(100).returns<Customer[]>(),
    supabase.from("promotions").select("id,code,name,discount_type,discount_value,minimum_subtotal_minor,usage_count,usage_limit,per_customer_limit,is_active,starts_at,ends_at").eq("tenant_id", membership.tenant_id).order("created_at", { ascending: false }).limit(100).returns<Promotion[]>(),
  ]);
  const failure = params.erro ? errors[params.erro] ?? "Não foi possível concluir a operação." : null;
  const success = params.sucesso ? successes[params.sucesso] : null;
  return <main className="catalog-admin-page">
    <header className="catalog-admin-header"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><nav><Link href={"/painel?tenant=" + membership.tenant_id}>Painel</Link><form action={signOutAction}><button type="submit">Terminar sessão</button></form></nav></header>
    <section className="catalog-admin-intro"><Link className="catalog-back-link" href={"/painel?tenant=" + membership.tenant_id}>← Espaço de trabalho</Link><span className="section-label">RETENÇÃO DE CLIENTES · M6</span><h1>Clientes, fidelização e promoções</h1><p>{tenant?.name ?? "Estabelecimento"} · consulte os clientes gerados pelas encomendas e gira códigos promocionais. Os pontos e os gastos são calculados pelo sistema.</p>{operationalMemberships.length > 1 && <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">{operationalMemberships.map((item) => { const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants; return <Link key={item.tenant_id} aria-current={item.tenant_id === membership.tenant_id ? "page" : undefined} href={"/painel/fidelizacao?tenant=" + item.tenant_id}>{related?.name ?? "Estabelecimento"}{item.tenant_id === membership.tenant_id ? " · seleccionado" : ""}</Link>; })}</nav>}</section>
    {failure && <p className="auth-alert" role="alert">{failure}</p>}{success && <p className="auth-success" role="status">{success}</p>}
    {(customersError || promotionsError) && <p className="auth-alert" role="alert">Não foi possível carregar todos os dados. Confirme as migrações e permissões do Supabase.</p>}
    <section className="catalog-admin-section"><div className="catalog-section-heading"><div><span className="section-label">BASE DE CLIENTES</span><h2>Clientes recentes</h2></div><span className="workspace-status">{customers?.length ?? 0} / 100</span></div>
      {customersError ? <p>Os clientes não estão disponíveis neste momento. Tente novamente mais tarde.</p> : !customers?.length ? <p>Ainda não existem clientes registados através das encomendas.</p> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Cliente</th><th>Telefone</th><th>Encomendas</th><th>Gasto concluído</th><th>Pontos</th><th>Última encomenda</th></tr></thead><tbody>{customers.map(customer => <tr key={customer.id}><td>{customer.display_name}</td><td>{customer.phone_normalized}</td><td>{customer.orders_count} ({customer.completed_orders_count} concluídas)</td><td>{money(customer.lifetime_spend_minor)}</td><td>{customer.loyalty_points_balance}</td><td>{new Intl.DateTimeFormat("pt-MZ", { dateStyle: "medium" }).format(new Date(customer.last_order_at))}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="catalog-admin-section"><div className="catalog-section-heading"><div><span className="section-label">CAMPANHAS</span><h2>Promoções</h2></div><span className="workspace-status">{promotions?.length ?? 0} / 100</span></div>
      <form action={createPromotionAction} className="catalog-product-form"><input type="hidden" name="tenantId" value={membership.tenant_id}/>
        <label>Código promocional<input name="code" required minLength={3} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,39}" placeholder="BEMVINDO10"/></label>
        <label>Nome da campanha<input name="name" required minLength={2} maxLength={120} placeholder="Desconto de boas-vindas"/></label>
        <label>Descrição<input name="description" maxLength={500} placeholder="Campanha de primeira compra"/></label>
        <label>Tipo de desconto<select name="discountType" defaultValue="percentage"><option value="percentage">Percentagem (%)</option><option value="fixed">Valor fixo (MZN)</option></select></label>
        <label>Desconto<input name="discountValue" type="number" min="0.01" step="0.01" required defaultValue="10"/></label>
        <label>Compra mínima (MZN)<input name="minimumSubtotal" type="number" min="0" step="0.01" defaultValue="0"/></label>
        <label>Limite total de utilizações<input name="usageLimit" type="number" min="1" placeholder="Sem limite"/></label>
        <label>Limite por cliente<input name="perCustomerLimit" type="number" min="1" max="100" defaultValue="1" required/></label>
        <label>Início<input name="startsAt" type="datetime-local"/></label>
        <label>Fim<input name="endsAt" type="datetime-local"/></label>
        <button className="btn btn-primary" type="submit">Criar promoção</button>
      </form>
      {promotionsError ? <p>As promoções não estão disponíveis neste momento. Tente novamente mais tarde.</p> : !promotions?.length ? <p>Ainda não existem promoções.</p> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Código</th><th>Desconto</th><th>Compra mínima</th><th>Utilizações</th><th>Estado</th><th>Acção</th></tr></thead><tbody>{promotions.map(p => <tr key={p.id}><td><strong>{p.code}</strong><br/>{p.name}</td><td>{p.discount_type === "percentage" ? `${p.discount_value}%` : money(p.discount_value)}</td><td>{money(p.minimum_subtotal_minor)}</td><td>{p.usage_count}{p.usage_limit === null ? " / ∞" : ` / ${p.usage_limit}`}<br/>Limite por cliente: {p.per_customer_limit}</td><td>{p.is_active ? "Activa" : "Inactiva"}</td><td><form action={setPromotionStatusAction}><input type="hidden" name="tenantId" value={membership.tenant_id}/><input type="hidden" name="promotionId" value={p.id}/><input type="hidden" name="active" value={p.is_active ? "false" : "true"}/><button className="btn btn-secondary" type="submit">{p.is_active ? "Desactivar" : "Activar"}</button></form></td></tr>)}</tbody></table></div>}
    </section>
  </main>;
}
