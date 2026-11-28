import Link from "next/link";
import { requestPasswordResetAction } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; enviado?: string }> };

export default async function RecoverAccessPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
        <span className="section-label">RECUPERAR ACESSO</span>
        <h1>Vamos recuperar o seu acesso.</h1>
        <p className="auth-intro">Introduza o email associado ao convite ou à conta da equipa. Se existir uma conta correspondente, receberá uma ligação para definir uma nova palavra-passe.</p>
        {params.erro && <p className="auth-alert" role="alert">Introduza um endereço de email válido.</p>}
        {params.enviado === "1" && <p className="auth-success" role="status">Se existir uma conta para esse email, enviaremos as instruções de recuperação. Verifique também a pasta de spam.</p>}
        <form action={requestPasswordResetAction} className="auth-form">
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nome@empresa.co.mz" /></label>
          <button className="btn btn-primary" type="submit">Enviar ligação de recuperação</button>
        </form>
        <Link className="auth-back" href="/acesso">← Voltar ao acesso da equipa</Link>
      </section>
    </main>
  );
}
