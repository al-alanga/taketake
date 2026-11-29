import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";
import { createTenantAction, inviteTeamMemberAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; criado?: string; convite?: string }> };

const errorMessages: Record<string, string> = {
  dados: "Confirme o nome, o endereço da loja e o UUID válido do utilizador proprietário.",
  slug: "Este endereço já está em uso. Escolha outro.",
  permissao: "A sua conta não tem autorização para esta operação.",
  criar: "Não foi possível criar a loja. Confirme se o utilizador proprietário já existe no Supabase Auth e se a migração administrativa foi aplicada.",
  "convite-dados": "Introduza um email válido, uma loja existente e um perfil autorizado.",
  "convite-config": "O envio de convites ainda não está configurado: falta a variável de serviço do Supabase no servidor.",
  "convite-loja": "Não foi possível localizar o estabelecimento indicado.",
  "convite-envio": "Não foi possível enviar o convite. Verifique a configuração de email do Supabase Auth.",
  "convite-associacao": "O convite foi enviado, mas não foi possível associar o membro à loja. Verifique o registo administrativo.",
};

export default async function PlatformAdminPage({ searchParams }: Props) {
  const params = await searchParams;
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
        <p>Área reservada a administradores explicitamente autorizados. Ser proprietário de uma loja não concede privilégios administrativos.</p>
      </section>
      <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">PAGAMENTOS DA PLATAFORMA</span><h2>Integrações de pagamento</h2></div><span className="workspace-status">Super Admin</span></div>
        <p>Configure as credenciais M-Pesa Open API num formulário protegido. As chaves são guardadas no cofre seguro do Supabase e não ficam no código nem nas variáveis do Vercel.</p>
        <div className="admin-payment-actions"><Link className="btn btn-primary" href="/admin/estabelecimentos">Gerir estabelecimentos</Link><Link className="btn btn-secondary" href="/admin/planos">Gerir planos</Link><Link className="btn btn-secondary" href="/admin/subscricoes">Planos e subscrições</Link><Link className="btn btn-secondary" href="/admin/auditoria">Consultar auditoria</Link><Link className="btn btn-secondary" href="/admin/mpesa">Configurar M-Pesa API</Link><Link className="btn btn-secondary" href="/admin/billing">Rever pagamentos</Link></div>
      </section>
      <section className="workspace-card">
        <div className="workspace-card-heading"><div><span className="section-label">PROVISIONAMENTO</span><h2>Criar um estabelecimento</h2></div><span className="workspace-status">Admin protegido</span></div>
        <p>O utilizador proprietário deve ser criado ou convidado previamente no Supabase Auth. Introduza o UUID desse utilizador para associá-lo como proprietário da nova loja.</p>
        {params.criado === "1" && <p className="auth-success" role="status">Estabelecimento criado e proprietário associado.</p>}
        {params.erro && <p className="auth-alert" role="alert">{errorMessages[params.erro] ?? "Não foi possível concluir a operação."}</p>}
        <form action={createTenantAction} className="auth-form admin-provision-form">
          <label>Nome do estabelecimento<input name="name" required minLength={2} maxLength={120} placeholder="Restaurante Exemplo" /></label>
          <label>Endereço público (slug)<input name="slug" required minLength={2} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="restaurante-exemplo" /><small>Usar letras minúsculas, números e hífen. Sem espaços.</small></label>
          <label>UUID do proprietário no Supabase Auth<input name="ownerUserId" required inputMode="text" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" /></label>
          <button className="btn btn-primary" type="submit">Criar estabelecimento</button>
        </form>
        <section className="admin-invite-section">
          <div className="workspace-card-heading"><div><span className="section-label">ACESSO DA EQUIPA</span><h2>Convidar um membro</h2></div><span className="workspace-status">Convite por email</span></div>
          <p>O convite é enviado por email. O perfil e a associação à loja são definidos pela administração; a chave privilegiada é usada apenas no servidor.</p>
          {params.convite === "1" && <p className="auth-success" role="status">Convite enviado e associação à loja registada.</p>}
          <form action={inviteTeamMemberAction} className="auth-form admin-provision-form">
            <label>Email do convidado<input name="email" type="email" required maxLength={254} placeholder="membro@empresa.co.mz" /></label>
            <label>UUID do estabelecimento<input name="tenantId" required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}" placeholder="UUID do estabelecimento" /></label>
            <label>Perfil<select name="role" defaultValue="staff"><option value="owner">Proprietário</option><option value="manager">Gestor</option><option value="staff">Equipa</option><option value="kitchen">Cozinha</option></select></label>
            <button className="btn btn-primary" type="submit">Enviar convite</button>
          </form>
        </section>
        <div className="workspace-next"><h3>Segurança e próximos passos</h3><p>O servidor verifica a sessão e o papel administrativo; a função SQL repete a verificação e cria a loja, a associação do proprietário e o registo de auditoria numa única transacção. O envio de convites exige a chave de serviço do Supabase e o email transaccional configurado.</p></div>
      </section>
    </main>
  );
}
