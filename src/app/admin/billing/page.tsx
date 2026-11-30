import Link from "next/link";
import PlatformAdminModuleNav from "../PlatformAdminModuleNav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BillingPaymentsAdmin from "./BillingPaymentsAdmin";

export default async function BillingPaymentsPage() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/admin/acesso");
  const { data: platformAdmin, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !platformAdmin) redirect("/acesso?erro=sem-permissao");
  return <main className="workspace-page">
    <PlatformAdminModuleNav />
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link href="/" className="auth-brand">Tekateka<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">SUPER ADMIN · FACTURAÇÃO</span><h1>Revisão de pagamentos.</h1><p>Consulte os pagamentos submetidos e aprove ou rejeite comprovativos de M-Pesa manual, e-Mola e transferência bancária. Todos os pagamentos de subscrição são validados manualmente nesta fase.</p></section>
    <BillingPaymentsAdmin />
  </main>;
}