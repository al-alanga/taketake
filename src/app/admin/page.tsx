import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";
import { createTenantAction, inviteTeamMemberAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; criado?: string; convite?: string; onboarding?: string; email?: string; nome?: string; slug?: string; acesso?: string }> };

const errorMessages: Record<string, string> = {
  dados: "Confirme o nome do estabelecimento, um email válido do responsável e o endereço público.",
  slug: "Este endereço já está em uso. Escolha outro.",
  permissao: "A sua conta não tem autorização para esta operação.",
  criar: "Não foi possível criar o estabelecimento. Verifique o estado do convite e se o endereço público está disponível.",
  "convite-dados": "Introduza um email válido, uma loja existente e um perfil autorizado.",
  "convite-config": "O provisionamento não está configurado no servidor: falta a chave de serviço do Supabase.",
  "convite-loja": "Não foi possível localizar o estabelecimento indicado.",
  "convite-envio": "Não foi possível enviar o convite. Verifique a configuração de email do Supabase Auth.",
  "convite-associacao": "O convite foi enviado, mas não foi possível associar o membro à loja. Verifique o registo administrativo.",
};

export default async function PlatformAdminPage({ searchParams }: Props) {
  const params = await searchParams;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://tekateka-bubble-shop.vercel.app";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let tenantOptions: Array<{ id: string; name: string; slug: string }> = [];
  if (serviceKey && supabaseUrl) {
    const adminClient = createSupabaseClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data } = await adminClient.from("tenants").select("id,name,slug").order("name", { ascending: true }).limit(500);
    tenantOptions = data ?? [];
  }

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
        <div className="workspace-card-heading"><div><span className="section-label">PROVISIONAMENTO</span><h2>Criar conta de cliente</h2></div><span className="workspace-status">Admin protegido</span></div>
        <p>Introduza o nome do estabelecimento e o email do responsável. O sistema cria ou associa a conta automaticamente; não precisa de consultar nem copiar UUIDs.</p>
        {params.criado === "1" && <p className="auth-success" role="status">Estabelecimento criado e responsável associado.</p>}
        {params.erro && <p className="auth-alert" role="alert">{errorMessages[params.erro] ?? "Não foi possível concluir a operação."}</p>}
        {params.onboarding === "1" && params.email && params.nome && params.slug && (
          <section className="workspace-card admin-onboarding-document" aria-label="Documento de onboarding do cliente">
            <div className="workspace-card-heading"><div><span className="section-label">DOCUMENTO DE ACESSO</span><h2>Onboarding do cliente</h2></div><span className="workspace-status">{params.acesso === "convite" ? "Convite enviado" : "Conta existente"}</span></div>
            <p>Documento para entregar ao responsável. Não contém palavras-passe; a activação é feita de forma segura.</p>
            <dl className="admin-onboarding-details">
              <dt>Estabelecimento</dt><dd>{params.nome}</dd>
              <dt>Endereço público</dt><dd>{params.slug}</dd>
              <dt>Endereço de acesso</dt><dd>{appUrl}/acesso</dd>
              <dt>Email do responsável</dt><dd>{params.email}</dd>
              <dt>Estado inicial</dt><dd>{params.acesso === "convite" ? "Convite de activação enviado por email" : "Conta existente; usar as credenciais actuais"}</dd>
            </dl>
            <h3>Instruções para o cliente</h3>
            <ol>
              <li>{params.acesso === "convite" ? "Abrir o email de convite enviado pelo Tekateka e seguir a ligação de activação." : "Entrar com o email indicado e a palavra-passe já utilizada na plataforma."}</li>
              <li>Confirmar os dados e definir uma palavra-passe quando solicitado.</li>
              <li>Abrir o endereço de acesso e confirmar que consegue entrar.</li>
              <li>Guardar este documento num local seguro e contactar o suporte se o convite expirar.</li>
            </ol>
            <p className="workspace-next">Por segurança, nunca escreva palavras-passe neste documento.</p>
            <p><strong>Para guardar em PDF:</strong> use a opção Imprimir do navegador e escolha “Guardar como PDF”.</p>
          </section>
        )}
        <form action={createTenantAction} className="auth-form admin-provision-form">
          <label>Nome do estabelecimento<input name="name" required minLength={2} maxLength={120} placeholder="Restaurante Exemplo" /></label>
          <label>Email do responsável<input name="ownerEmail" type="email" required maxLength={254} placeholder="responsavel@empresa.co.mz" /></label>
          <label>Endereço público (opcional)<input name="slug" minLength={2} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Gerado automaticamente a partir do nome" /><small>Se ficar vazio, o endereço será gerado automaticamente.</small></label>
          <button className="btn btn-primary" type="submit">Criar conta e gerar documento de acesso</button>
        </form>
        <section className="admin-invite-section">
          <div className="workspace-card-heading"><div><span className="section-label">ACESSO DA EQUIPA</span><h2>Convidar um membro</h2></div><span className="workspace-status">Convite por email</span></div>
          <p>O convite é enviado por email. O perfil e a associação à loja são definidos pela administração; a chave privilegiada é usada apenas no servidor.</p>
          {params.convite === "1" && <p className="auth-success" role="status">Convite enviado e associação à loja registada.</p>}
          <form action={inviteTeamMemberAction} className="auth-form admin-provision-form">
            <label>Email do convidado<input name="email" type="email" required maxLength={254} placeholder="membro@empresa.co.mz" /></label>
            <label>Estabelecimento<select name="tenantId" required defaultValue=""><option value="" disabled>Seleccione um estabelecimento</option>{tenantOptions.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} ({tenant.slug})</option>)}</select></label>
            <label>Perfil<select name="role" defaultValue="staff"><option value="owner">Proprietário</option><option value="manager">Gestor</option><option value="staff">Equipa</option><option value="kitchen">Cozinha</option></select></label>
            <button className="btn btn-primary" type="submit">Enviar convite</button>
          </form>
        </section>
        <div className="workspace-next"><h3>Segurança e próximos passos</h3><p>O servidor verifica a sessão e o papel administrativo; a função SQL repete a verificação e cria a loja, a associação do proprietário e o registo de auditoria numa única transacção. O envio de convites exige a chave de serviço do Supabase e o email transaccional configurado.</p></div>
      </section>
    </main>
  );
}
