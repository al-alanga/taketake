import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BillingHistory from "./BillingHistory";
import BillingPaymentForm from "./BillingPaymentForm";

export default async function BillingPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/acesso?next=/painel/faturacao");
  const { data: membership, error } = await supabase.from("memberships").select("tenant_id,role").eq("user_id",user.id).in("role",["owner","manager"]).order("tenant_id",{ascending:true}).limit(1).maybeSingle();
  if (error || !membership || !["owner","manager"].includes(membership.role)) redirect("/painel");
  return <main className="workspace-page">
    <header className="workspace-top"><Link className="auth-brand" href="/painel">← Espaço de trabalho</Link><Link href="/" className="auth-brand">TakeTake<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">CONTA E PAGAMENTOS</span><h1>Faturação do estabelecimento.</h1><p>Consulte o estado da subscrição e o histórico de pagamentos do seu estabelecimento.</p></section>
    <BillingHistory />
    <BillingPaymentForm />
  </main>;
}