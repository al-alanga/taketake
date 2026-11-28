import Link from "next/link";
import { updatePasswordAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; sucesso?: string }> };

export default async function UpdatePasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">SEGURANÇA DA CONTA</span>
        <h1>Defina uma nova palavra-passe.</h1>
        <p className="auth-intro">Escolha uma palavra-passe com pelo menos 10 caracteres. Esta página só funciona depois de abrir uma ligação válida de recuperação enviada por email.</p>
        {params.erro && <p className="auth-alert" role="alert">{params.erro === "palavra-passe" ? "As palavras-passe devem coincidir e ter pelo menos 10 caracteres." : "Não foi possível actualizar a palavra-passe. Peça uma nova ligação de recuperação."}</p>}
        {params.sucesso === "1" ? <><p className="auth-success" role="status">Palavra-passe actualizada. Já pode entrar na sua conta.</p><Link className="btn btn-primary" href="/acesso">Ir para o acesso da equipa</Link></> : (
          <form action={updatePasswordAction} className="auth-form">
            <label>Nova palavra-passe<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
            <label>Confirmar palavra-passe<input name="confirmation" type="password" autoComplete="new-password" required minLength={10} /></label>
            <button className="btn btn-primary" type="submit">Actualizar palavra-passe</button>
          </form>
        )}
        <Link className="auth-back" href="/acesso">← Voltar ao acesso da equipa</Link>
      </section>
    </main>
  );
}
