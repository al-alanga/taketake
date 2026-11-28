import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/configurar");
  const { data: membership } = await supabase.from("memberships").select("tenant_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (membership) redirect("/painel");

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">ACESSO POR CONVITE</span>
        <h1>A sua conta ainda não está associada a uma loja.</h1>
        <p className="auth-intro">Por segurança, a criação de estabelecimentos é controlada pela administração do TakeTake. Peça ao administrador do sistema para provisionar a loja e ao responsável da loja para confirmar o seu acesso.</p>
        <form action={signOutAction}><button className="btn btn-primary" type="submit">Terminar sessão</button></form>
        <Link className="auth-back" href="/">← Voltar ao site</Link>
      </section>
    </main>
  );
}
