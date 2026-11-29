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

const adminLinks = [
  { href: "/admin/estabelecimentos", number: "01", title: "Estabelecimentos", description: "Contas, estado e acesso às lojas", tag: "Operação" },
  { href: "/admin/planos", number: "02", title: "Planos comerciais", description: "Oferta, preços e condições", tag: "Comercial" },
  { href: "/admin/subscricoes", number: "03", title: "Subscrições", description: "Acompanhamento dos planos activos", tag: "Receita" },
  { href: "/admin/billing", number: "04", title: "Pagamentos", description: "Rever comprovativos e decisões", tag: "Requer atenção" },
  { href: "/admin/auditoria", number: "05", title: "Auditoria", description: "Consultar operações administrativas", tag: "Segurança" },
];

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
    <main className="platform-admin">
      <aside className="platform-admin-sidebar">
        <Link className="platform-admin-brand" href="/" aria-label="Tekateka, página inicial"><span className="platform-admin-brand-mark">t.</span><span>tekateka<small>PLATFORM CONTROL</small></span></Link>
        <div className="platform-admin-nav-label">ESPAÇO DE TRABALHO</div>
        <nav className="platform-admin-nav" aria-label="Navegação de administração">
          <Link href="/admin" aria-current="page" className="is-active"><span>⌂</span>Visão geral</Link>
          {adminLinks.map((item) => <Link href={item.href} key={item.href}><span>{item.number}</span>{item.title}</Link>)}
        </nav>
        <div className="platform-admin-sidebar-bottom"><span className="platform-admin-avatar">SA</span><div><strong>Super Admin</strong><small>Conta privilegiada</small></div></div>
      </aside>

      <div className="platform-admin-main">
        <header className="platform-admin-topbar">
          <div><span className="platform-admin-breadcrumb">Plataforma <span>/</span> Visão geral</span><span className="platform-admin-secure"><i /> Sessão administrativa protegida</span></div>
          <form action={signOutAction}><button className="platform-admin-logout" type="submit">Terminar sessão <span aria-hidden="true">↗</span></button></form>
        </header>

        <div className="platform-admin-content">
          <section className="platform-admin-heading">
            <div><span className="platform-admin-eyebrow">CENTRO DE CONTROLO</span><h1>Visão geral</h1><p>Administre o crescimento, o acesso e a operação da plataforma Tekateka.</p></div>
            <Link className="platform-admin-primary-action" href="/admin/estabelecimentos"><span aria-hidden="true">＋</span> Novo estabelecimento</Link>
          </section>

          <section className="platform-admin-welcome" aria-label="Resumo da administração">
            <div><span className="platform-admin-welcome-kicker">GESTÃO CENTRALIZADA</span><h2>Uma plataforma. Todas as operações.</h2><p>Escolha uma área para gerir estabelecimentos, subscrições, pagamentos e segurança, sem sair do espaço administrativo.</p></div>
            <div className="platform-admin-welcome-symbol" aria-hidden="true"><span>t</span><i /><i /><i /></div>
          </section>

          <section className="platform-admin-section">
            <div className="platform-admin-section-heading"><div><span className="platform-admin-eyebrow">OPERAÇÃO DA PLATAFORMA</span><h2>Acesso rápido</h2></div><span className="platform-admin-muted">Áreas administrativas</span></div>
            <div className="platform-admin-module-grid">
              {adminLinks.map((item) => <Link className="platform-admin-module" href={item.href} key={item.href}><span className="platform-admin-module-top"><span className="platform-admin-module-number">{item.number}</span><span className="platform-admin-module-arrow" aria-hidden="true">↗</span></span><strong>{item.title}</strong><p>{item.description}</p><span className="platform-admin-module-tag">{item.tag}</span></Link>)}
            </div>
          </section>

          <section className="platform-admin-section platform-admin-provision">
            <div className="platform-admin-section-heading"><div><span className="platform-admin-eyebrow">ONBOARDING</span><h2>Activar um novo estabelecimento</h2><p>Crie a conta do cliente e prepare as instruções de primeiro acesso.</p></div><span className="platform-admin-protected-pill"><i /> Acesso restrito</span></div>
            {params.criado === "1" && <p className="auth-success" role="status">Estabelecimento criado e responsável associado.</p>}
            {params.erro && <p className="auth-alert" role="alert">{errorMessages[params.erro] ?? "Não foi possível concluir a operação."}</p>}
            {params.onboarding === "1" && params.email && params.nome && params.slug && (
              <section className="workspace-card admin-onboarding-document" aria-label="Documento de onboarding do cliente">
                <div className="workspace-card-heading"><div><span className="section-label">DOCUMENTO DE ACESSO</span><h2>Onboarding do cliente</h2></div><span className="workspace-status">{params.acesso === "convite" ? "Convite enviado" : "Conta existente"}</span></div>
                <p>Documento para entregar ao responsável. Não contém palavras-passe; a activação é feita de forma segura.</p>
                <dl className="admin-onboarding-details"><dt>Estabelecimento</dt><dd>{params.nome}</dd><dt>Endereço público</dt><dd>{params.slug}</dd><dt>Endereço de acesso</dt><dd>{appUrl}/acesso</dd><dt>Email do responsável</dt><dd>{params.email}</dd><dt>Estado inicial</dt><dd>{params.acesso === "convite" ? "Convite de activação enviado por email" : "Conta existente; usar as credenciais actuais"}</dd></dl>
                <h3>Instruções para o cliente</h3><ol><li>{params.acesso === "convite" ? "Abrir o email de convite enviado pelo Tekateka e seguir a ligação de activação." : "Entrar com o email indicado e a palavra-passe já utilizada na plataforma."}</li><li>Confirmar os dados e definir uma palavra-passe quando solicitado.</li><li>Abrir o endereço de acesso e confirmar que consegue entrar.</li><li>Guardar este documento num local seguro e contactar o suporte se o convite expirar.</li></ol>
                <p className="workspace-next">Por segurança, nunca escreva palavras-passe neste documento.</p><p><strong>Para guardar em PDF:</strong> use a opção Imprimir do navegador e escolha “Guardar como PDF”.</p>
              </section>
            )}
            <form action={createTenantAction} className="auth-form admin-provision-form platform-admin-form">
              <label>Nome do estabelecimento<input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Restaurante Horizonte" /></label>
              <label>Email do responsável<input name="ownerEmail" type="email" required maxLength={254} placeholder="responsavel@empresa.co.mz" /></label>
              <label>Endereço público <span className="platform-admin-optional">Opcional</span><input name="slug" minLength={2} maxLength={63} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Gerado automaticamente a partir do nome" /><small>Se ficar vazio, o endereço será gerado automaticamente.</small></label>
              <div className="platform-admin-form-footer"><p>O responsável recebe instruções de acesso; nenhuma palavra-passe é exibida aqui.</p><button className="btn btn-primary" type="submit">Criar estabelecimento <span aria-hidden="true">→</span></button></div>
            </form>
            <div className="platform-admin-invite">
              <div className="platform-admin-section-heading"><div><span className="platform-admin-eyebrow">ACESSO DA EQUIPA</span><h2>Convidar um membro</h2><p>Associe uma pessoa a uma loja com o perfil adequado.</p></div></div>
              {params.convite === "1" && <p className="auth-success" role="status">Convite enviado e associação à loja registada.</p>}
              <form action={inviteTeamMemberAction} className="auth-form admin-provision-form platform-admin-form">
                <label>Email do convidado<input name="email" type="email" required maxLength={254} placeholder="membro@empresa.co.mz" /></label>
                <label>Estabelecimento<select name="tenantId" required defaultValue=""><option value="" disabled>Seleccione um estabelecimento</option>{tenantOptions.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} ({tenant.slug})</option>)}</select></label>
                <label>Perfil<select name="role" defaultValue="staff"><option value="owner">Proprietário</option><option value="manager">Gestor</option><option value="staff">Equipa</option><option value="kitchen">Cozinha</option></select></label>
                <div className="platform-admin-form-footer"><p>O convite é enviado por email. A chave privilegiada permanece no servidor.</p><button className="btn btn-primary" type="submit">Enviar convite <span aria-hidden="true">→</span></button></div>
              </form>
            </div>
          </section>
          <footer className="platform-admin-footer"><span>Tekateka Platform Control</span><span>Administração protegida · Operações sujeitas a auditoria</span></footer>
        </div>
      </div>
    </main>
  );
}
