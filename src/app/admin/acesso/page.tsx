import Link from "next/link";
import { signInAction } from "../../acesso/actions";

type Props = { searchParams: Promise<{ erro?: string }> };

export default async function AdminAccessPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">Tekateka<span>.</span></Link>
        <span className="section-label">ADMINISTRAÇÃO DO SISTEMA</span>
        <h1>Acesso restrito.</h1>
        <p className="auth-intro">Área exclusiva para administradores da plataforma. As credenciais, por si só, não concedem privilégios administrativos.</p>
        {params.erro && <p className="auth-alert" role="alert">{params.erro === "sem-permissao" ? "A conta autenticada não está autorizada como administradora da plataforma." : "Não foi possível iniciar sessão. Verifique os dados e tente novamente."}</p>}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value="/admin" />
          <label>Email administrativo<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
          <label>Palavra-passe<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn btn-primary" type="submit">Entrar na administração</button>
        </form>
        <Link className="auth-back" href="/">← Voltar ao site</Link>
      </section>
    </main>
  );
}
