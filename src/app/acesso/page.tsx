import Link from "next/link";
import { signInAction, signUpAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; registo?: string; next?: string }> };

const errors: Record<string, string> = {
  campos: "Introduza o email e a palavra-passe.",
  credenciais: "Não foi possível iniciar sessão. Verifique os dados e tente novamente.",
  registo: "Não foi possível criar a conta. Confirme o email e use uma palavra-passe com pelo menos 10 caracteres.",
};

export default async function AccessPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">ÁREA DO NEGÓCIO</span>
        <h1>A gestão do seu negócio começa aqui.</h1>
        <p className="auth-intro">Entre na sua conta ou crie um acesso para configurar o estabelecimento.</p>
        {params.erro && <p className="auth-alert" role="alert">{errors[params.erro] ?? "Não foi possível concluir a operação. Tente novamente."}</p>}
        {params.registo === "confirmar" && <p className="auth-success" role="status">Conta criada. Verifique o seu email para confirmar o acesso antes de continuar.</p>}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value={params.next ?? "/painel"} />
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nome@empresa.co.mz" /></label>
          <label>Palavra-passe<input name="password" type="password" autoComplete="current-password" required minLength={10} /></label>
          <button className="btn btn-primary" type="submit">Iniciar sessão</button>
        </form>
        <div className="auth-separator"><span>ou criar conta</span></div>
        <form action={signUpAction} className="auth-form">
          <label>Email para a nova conta<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nome@empresa.co.mz" /></label>
          <label>Defina uma palavra-passe<input name="password" type="password" autoComplete="new-password" required minLength={10} aria-describedby="password-hint" /></label>
          <small id="password-hint">Use pelo menos 10 caracteres. Nunca reutilize uma palavra-passe importante.</small>
          <button className="btn btn-outline" type="submit">Criar conta</button>
        </form>
        <p className="auth-footnote">O acesso é individual. A criação da conta não cria automaticamente um estabelecimento nem activa um plano pago.</p>
        <Link className="auth-back" href="/">← Voltar ao site</Link>
      </section>
    </main>
  );
}
