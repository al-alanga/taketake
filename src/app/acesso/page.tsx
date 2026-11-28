import Link from "next/link";
import { signInAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; next?: string }> };

const errors: Record<string, string> = {
  campos: "Introduza o email e a palavra-passe.",
  credenciais: "Não foi possível iniciar sessão. Verifique os dados e tente novamente.",
  "sem-permissao": "Esta conta não tem acesso à área da equipa. Se precisa de acesso, contacte o responsável do seu estabelecimento.",
};

export default async function AccessPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">ACESSO DA EQUIPA</span>
        <h1>Entre no espaço de trabalho.</h1>
        <p className="auth-intro">Acesso reservado a pessoas convidadas por um estabelecimento TakeTake. Não existe registo público nesta área.</p>
        {params.erro && <p className="auth-alert" role="alert">{errors[params.erro] ?? "Não foi possível concluir a operação. Tente novamente."}</p>}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value={params.next ?? "/painel"} />
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nome@empresa.co.mz" /></label>
          <label>Palavra-passe<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn btn-primary" type="submit">Iniciar sessão</button>
        </form>
        <p className="auth-footnote">Precisa de acesso? Peça ao responsável da sua loja para o convidar. A criação de contas não é pública.</p>
        <Link className="auth-back" href="/acesso/recuperar">Esqueci-me da palavra-passe</Link>
        <Link className="auth-back" href="/">← Voltar ao site</Link>
      </section>
    </main>
  );
}
