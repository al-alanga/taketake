import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";

export default async function PlatformAdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");

  return (
    <main className="workspace-page">
      <header className="workspace-top"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><form action={signOutAction}><button className="workspace-signout" type="submit">Terminar sessão</button></form></header>
      <section className="workspace-welcome">
        <span className="section-label">ADMINISTRAÇÃO DA PLATAFORMA</span>
        <h1>Administração do sistema.</h1>
        <p>Esta área é reservada a utilizadores explicitamente autorizados como administradores da plataforma. O papel de proprietário de uma loja não concede este acesso.</p>
      </section>
      <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">BLOCO B0</span><h2>Fundação e controlo de acesso</h2></div><span className="workspace-status">Acesso protegido</span></div>
        <div className="workspace-next"><h3>Provisionamento controlado</h3><p>A criação pública de contas e lojas foi desactivada. A atribuição inicial de administradores deve ser feita por um operador autorizado através do Supabase; o fluxo de convite e criação de lojas será ligado na próxima intervenção.</p></div>
      </section>
    </main>
  );
}
