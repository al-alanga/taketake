import Link from "next/link";
import PlatformAdminModuleNav from "../PlatformAdminModuleNav";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type Plan = { code: string; name: string; amount_minor: number; currency: string; interval_months: number; features: unknown; is_active: boolean; created_at: string; updated_at: string };
type Props = { searchParams: Promise<{ erro?: string; actualizado?: string }> };
const money = (minor: number, currency: string) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
const errors: Record<string,string> = { dados:"Os valores introduzidos não são válidos.", permissao:"A sua conta não tem autorização para alterar planos.", "nao-encontrado":"O plano já não existe.", guardar:"Não foi possível guardar o plano." };

export default async function PlatformPlansPage({ searchParams }: Props) {
  const params = await searchParams;
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) redirect("/admin/acesso");
  const { data: admin, error: roleError } = await session.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !admin) redirect("/acesso?erro=sem-permissao");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return <main className="workspace-page">
    <PlatformAdminModuleNav /><header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link></header><section className="workspace-welcome"><h1>Planos da plataforma.</h1><p className="auth-alert" role="alert">Configuração segura do servidor indisponível.</p></section></main>;
  const adminClient = createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await adminClient.from("subscription_plans").select("code,name,amount_minor,currency,interval_months,features,is_active,created_at,updated_at").order("amount_minor");
  const plans = (data ?? []) as Plan[];
  return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link className="auth-brand" href="/">Tekateka<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">B7 · FACTURAÇÃO</span><h1>Planos da plataforma.</h1><p>Actualize nome comercial, preço, intervalo de cobrança e disponibilidade. O código do plano e as funcionalidades mantêm-se estáveis para não quebrar subscrições existentes.</p></section>
    <section className="workspace-card">
      <div className="workspace-card-heading"><div><span className="section-label">CATÁLOGO COMERCIAL</span><h2>{plans.length} plano(s)</h2></div><Link className="btn btn-secondary" href="/admin/subscricoes">Subscrições</Link></div>
      {params.actualizado === "1" && <p className="auth-success" role="status">Plano actualizado e alteração registada na auditoria.</p>}
      {params.erro && <p className="auth-alert" role="alert">{errors[params.erro] ?? "Não foi possível concluir a operação."}</p>}
      {error && <p className="auth-alert" role="alert">Não foi possível carregar os planos.</p>}
      {plans.length === 0 && !error && <p>Não existem planos configurados.</p>}
      <div className="admin-payment-list">{plans.map((plan) => <article className="admin-payment-item" key={plan.code}>
        <div className="workspace-card-heading"><div><strong>{plan.name}</strong><p><small>Código fixo: {plan.code}</small></p></div><span className="workspace-status">{plan.is_active ? "Disponível" : "Inactivo"}</span></div>
        <p>Preço actual: {money(plan.amount_minor, plan.currency)} · intervalo: {plan.interval_months} mês(es)</p>
        <form action={updateSubscriptionPlanAction} className="auth-form admin-provision-form">
          <input type="hidden" name="code" value={plan.code} />
          <label>Nome comercial<input name="name" required minLength={2} maxLength={100} defaultValue={plan.name} /></label>
          <label>Preço em MZN<input name="amountMzn" type="number" min="0" max="100000000" step="0.01" required defaultValue={(plan.amount_minor / 100).toFixed(2)} /></label>
          <label>Intervalo de cobrança<select name="intervalMonths" defaultValue={String(plan.interval_months)}><option value="1">Mensal</option><option value="3">Trimestral</option><option value="6">Semestral</option><option value="12">Anual</option></select></label>
          <label className="admin-checkbox-label"><input type="checkbox" name="isActive" value="true" defaultChecked={plan.is_active} /> Disponível para novas subscrições</label>
          <button className="btn btn-primary" type="submit">Guardar alterações</button>
        </form>
      </article>)}</div>
      <p><small>Desactivar um plano impede novas adesões, mas não elimina o histórico nem cancela automaticamente contratos existentes. Valores são armazenados em unidades monetárias menores (centavos).</small></p>
    </section>
  </main>;
}

async function updateSubscriptionPlanAction(formData: FormData) {
  "use server";
  const { redirect } = await import("next/navigation");
  const { createClient } = await import("@/lib/supabase/server");
  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const amountText = String(formData.get("amountMzn") ?? "").trim();
  const interval = Number(formData.get("intervalMonths"));
  const active = formData.get("isActive") === "true";
  const amount = Number(amountText);
  const minor = Math.round(amount * 100);
  if (!/^[a-zA-Z0-9_-]{1,60}$/.test(code) || name.length < 2 || name.length > 100 || !Number.isFinite(amount) || amount < 0 || amount > 100000000 || Math.abs(amount * 100 - minor) > 0.00001 || ![1,3,6,12].includes(interval)) redirect("/admin/planos?erro=dados");
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    redirect("/admin/acesso");
    throw new Error("Authentication required");
  }
  const { data: admin, error: roleError } = await session.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (roleError || !admin) redirect("/acesso?erro=sem-permissao");
  const { error } = await session.rpc("admin_update_subscription_plan", {
    p_code: code, p_name: name, p_amount_minor: minor, p_interval_months: interval, p_is_active: active,
  });
  if (error) {
    const code = error.code === "42501" ? "permissao" : error.code === "P0002" ? "nao-encontrado" : "guardar";
    redirect(`/admin/planos?erro=${code}`);
  }
  redirect("/admin/planos?actualizado=1");
}
