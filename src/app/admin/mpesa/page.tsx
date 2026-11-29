import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import MpesaConfigurationForm from "./MpesaConfigurationForm";

export default async function MpesaConfigurationPage() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/admin/acesso");
  const { data: admin, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/acesso?erro=sem-permissao");
  return <main className="workspace-page">
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link href="/" className="auth-brand">Tekateka<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">SUPER ADMIN · PAGAMENTOS</span><h1>Configuração M-Pesa API.</h1><p>Introduza aqui os parâmetros do operador. As chaves são guardadas no Supabase Vault, nunca no código, no browser após guardar ou nas variáveis do Vercel.</p></section>
    <MpesaConfigurationForm />
  </main>;
}