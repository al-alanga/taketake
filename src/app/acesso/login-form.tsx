"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { signInAction } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary team-login-submit" type="submit" disabled={pending}>
      {pending ? <><span className="login-spinner" aria-hidden="true" /> A verificar acesso…</> : <>Entrar no backoffice <span aria-hidden="true">→</span></>}
    </button>
  );
}

export function TeamLoginForm({ next }: { next: string }) {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <form action={signInAction} className="auth-form team-login-form">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="team-email">Email profissional</label>
      <div className="login-input-wrap">
        <span className="login-field-icon" aria-hidden="true">✉</span>
        <input id="team-email" name="email" type="email" autoComplete="username" required maxLength={254} placeholder="nome@empresa.co.mz" />
      </div>
      <div className="login-password-heading">
        <label htmlFor="team-password">Palavra-passe</label>
        <a href="/acesso/recuperar">Esqueceu-se?</a>
      </div>
      <div className="login-input-wrap">
        <span className="login-field-icon login-lock-icon" aria-hidden="true">⌑</span>
        <input id="team-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required />
        <button className="password-visibility" type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Ocultar palavra-passe" : "Mostrar palavra-passe"} aria-pressed={showPassword}>
          {showPassword ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      <SubmitButton />
    </form>
  );
}
