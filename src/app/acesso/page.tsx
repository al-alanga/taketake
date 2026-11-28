import Link from "next/link";
import { TeamLoginForm } from "./login-form";

type Props = { searchParams: Promise<{ erro?: string; next?: string }> };

const errors: Record<string, string> = {
  campos: "Preencha o email e a palavra-passe para continuar.",
  credenciais: "Não conseguimos validar estes dados. Confirme o email e a palavra-passe e tente novamente.",
  "sem-permissao": "Esta conta não tem acesso à área da equipa. Peça ao responsável do estabelecimento para enviar um convite.",
  confirmacao: "A sessão de confirmação expirou. Solicite uma nova ligação e tente novamente.",
};

export default async function AccessPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "/painel";
  return (
    <main className="team-auth-page">
      <header className="team-auth-header">
        <Link className="team-auth-brand" href="/" aria-label="TakeTake — página inicial">TakeTake<span>.</span></Link>
        <Link className="team-auth-back" href="/">← Voltar ao site</Link>
      </header>
      <div className="team-auth-layout">
        <section className="team-auth-story" aria-labelledby="team-auth-title">
          <div className="team-auth-eyebrow"><span /> ÁREA RESERVADA À EQUIPA</div>
          <h1 id="team-auth-title">O seu serviço.<br /><span>Sob controlo.</span></h1>
          <p className="team-auth-story-copy">Aceda às ferramentas do seu estabelecimento para acompanhar a operação e manter as encomendas em movimento.</p>
          <div className="team-auth-benefits">
            <div><span className="team-auth-benefit-icon">01</span><div><b>Gestão num só lugar</b><p>Consulte as ferramentas disponíveis para a sua função.</p></div></div>
            <div><span className="team-auth-benefit-icon">02</span><div><b>Acesso adequado ao seu perfil</b><p>Cada membro acede apenas às áreas autorizadas.</p></div></div>
            <div><span className="team-auth-benefit-icon">03</span><div><b>Ambiente privado</b><p>Entrada exclusiva por convite do estabelecimento.</p></div></div>
          </div>
          <div className="team-auth-story-foot"><span className="team-auth-status-dot" /> Plataforma de gestão para restauração</div>
          <div className="team-auth-decor team-auth-decor-one" aria-hidden="true" />
          <div className="team-auth-decor team-auth-decor-two" aria-hidden="true" />
        </section>
        <section className="team-login-panel" aria-labelledby="team-login-heading">
          <div className="team-login-panel-top"><span className="team-login-lock" aria-hidden="true">⌑</span><span>ACESSO SEGURO</span></div>
          <div className="team-login-heading">
            <span className="section-label">BEM-VINDO DE VOLTA</span>
            <h2 id="team-login-heading">Entrar na sua conta</h2>
            <p>Use os dados associados ao convite que recebeu.</p>
          </div>
          {params.erro && <p className="auth-alert team-login-alert" role="alert">{errors[params.erro] ?? "Não foi possível concluir a operação. Tente novamente."}</p>}
          <TeamLoginForm next={next} />
          <div className="team-login-divider"><span>PRECISA DE AJUDA?</span></div>
          <p className="team-login-help">Ainda não tem acesso? Peça ao responsável da sua loja para o convidar. O registo é controlado para proteger os dados do estabelecimento.</p>
          <div className="team-login-bottom"><span>© {new Date().getFullYear()} TakeTake</span><Link href="/privacidade">Privacidade</Link></div>
        </section>
      </div>
    </main>
  );
}
