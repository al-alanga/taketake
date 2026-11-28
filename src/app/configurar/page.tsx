import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createTenantAction, signOutAction } from "../acesso/actions";

type Props = { searchParams: Promise<{ erro?: string }> };

export default async function SetupPage({ searchParams }: Props) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acesso?next=/configurar");
  const { data: memberships } = await supabase.from("memberships").select("tenant_id").eq("user_id", user.id).limit(1);
  if (memberships?.length) redirect("/painel");
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">PRIMEIRA CONFIGURAÇÃO</span>
        <h1>Configure o seu estabelecimento.</h1>
        <p className="auth-intro">Este será o espaço de trabalho da sua equipa. Poderá ajustar os detalhes e adicionar produtos nas próximas etapas.</p>
        {params.erro && <p className="auth-alert" role="alert">{params.erro === "slug" ? "Este endereço já está a ser utilizado. Escolha outro." : params.erro === "dados" ? "Verifique o nome e o endereço pretendido." : "Não foi possível criar o estabelecimento. Confirme os dados e tente novamente."}</p>}
        <form action={createTenantAction} className="auth-form">
          <label>Nome do estabelecimento<input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Café da Baixa" /></label>
          <label>Endereço da loja<input name="slug" required minLength={2} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="ex.: cafe-da-baixa" /><small>Use letras minúsculas, números e hífen. Este identificador será usado no endereço da loja.</small></label>
          <button className="btn btn-primary" type="submit">Criar estabelecimento</button>
        </form>
        <form action={signOutAction}><button className="auth-back auth-signout" type="submit">Terminar sessão</button></form>
      </section>
    </main>
  );
}
