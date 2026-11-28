import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacidade | TakeTake",
  description: "Informação sobre os dados enviados através do formulário de interesse do TakeTake.",
};

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <div className="privacy-shell">
        <Link className="privacy-back" href="/">← Voltar ao TakeTake</Link>
        <span className="section-label">PRIVACIDADE</span>
        <h1>Como tratamos os dados do seu pedido</h1>
        <p>Quando envia o formulário de interesse, o TakeTake recolhe o seu nome, nome do negócio, telefone, endereço de email se fornecido e o tipo de informação que pretende receber.</p>
        <h2>Para que usamos os dados</h2>
        <p>Os dados são usados para registar o seu interesse e responder ao pedido de informação que enviou. Não introduza dados sensíveis ou informações que não sejam necessárias para esse contacto.</p>
        <h2>Quem pode aceder</h2>
        <p>O acesso aos pedidos deve ser limitado às pessoas autorizadas a acompanhar os contactos comerciais do TakeTake. Os dados não devem ser publicados nem usados para finalidades incompatíveis com o pedido.</p>
        <h2>Conservação e pedidos</h2>
        <p>Os dados devem ser conservados apenas pelo período necessário para acompanhar o pedido e cumprir obrigações aplicáveis. Para solicitar acesso, correcção ou eliminação, contacte o responsável pelo TakeTake através do canal comercial que lhe for disponibilizado.</p>
        <h2>Estado do produto</h2>
        <p>O TakeTake está em desenvolvimento. O envio do formulário regista uma manifestação de interesse e não constitui uma contratação nem garante uma data de disponibilidade.</p>
        <p className="privacy-note">Esta informação descreve o uso previsto dos dados neste formulário. Antes do lançamento comercial, deverá ser revista e completada com a identificação legal e os contactos oficiais do responsável pelo tratamento.</p>
      </div>
    </main>
  );
}
