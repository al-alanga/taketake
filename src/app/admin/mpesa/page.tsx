"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Config = { configured: boolean; enabled: boolean; environment?: "sandbox" | "production"; service_provider_code?: string; api_origin?: string; country?: string; currency?: string; updated_at?: string };
export default function MpesaConfigurationPage() {
  const [config, setConfig] = useState<Config>({ configured: false, enabled: false });
  const [environment, setEnvironment] = useState<"sandbox" | "production">("sandbox");
  const [serviceProviderCode, setServiceProviderCode] = useState("");
  const [apiOrigin, setApiOrigin] = useState("developer.mpesa.vm.co.mz");
  const [apiKey, setApiKey] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/mpesa-configuration", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível carregar a configuração.");
      setConfig(data);
      if (data.environment) setEnvironment(data.environment);
      if (data.service_provider_code) setServiceProviderCode(data.service_provider_code);
      if (data.api_origin) setApiOrigin(data.api_origin);
      setEnabled(data.enabled);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao carregar configuração."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/admin/mpesa-configuration", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ environment, serviceProviderCode, apiOrigin, apiKey, publicKey, enabled }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível guardar a configuração.");
      setConfig(data); setApiKey(""); setPublicKey("");
      setMessage("Configuração guardada. As credenciais foram armazenadas no cofre seguro do Supabase e não voltam a ser exibidas.");
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao guardar configuração."); }
    finally { setSaving(false); }
  }
  return <main className="workspace-page">
    <header className="workspace-top"><Link className="auth-brand" href="/admin">← Super Admin</Link><Link href="/" className="auth-brand">TakeTake<span>.</span></Link></header>
    <section className="workspace-welcome"><span className="section-label">SUPER ADMIN · PAGAMENTOS</span><h1>Configuração M-Pesa API.</h1><p>Introduza aqui os parâmetros do operador. As chaves são guardadas no Supabase Vault, nunca no código, no browser após guardar ou nas variáveis do Vercel.</p></section>
    <section className="workspace-card"><div className="workspace-card-heading"><div><span className="section-label">OPEN API</span><h2>Credenciais do operador</h2></div><span className="workspace-status">{config.configured ? "Credenciais guardadas" : "Não configurado"}</span></div>
    {loading ? <p>Carregando configuração…</p> : <form onSubmit={save} className="auth-form admin-provision-form">
      <label>Ambiente<select value={environment} onChange={e => setEnvironment(e.target.value as "sandbox" | "production")}><option value="sandbox">Sandbox / testes</option><option value="production">Produção</option></select></label>
      <label>Service Provider Code<input value={serviceProviderCode} onChange={e => setServiceProviderCode(e.target.value)} required maxLength={40} autoComplete="off" /></label>
      <label>Host da API (sem https://)<input value={apiOrigin} onChange={e => setApiOrigin(e.target.value)} required maxLength={255} placeholder="Host fornecido pelo operador" autoComplete="url" /><small>Use exactamente o host indicado na documentação/contrato da sua conta M-Pesa.</small></label>
      <label>API Key {config.configured ? "(deixe vazio para manter a actual)" : ""}<input name="apiKey" type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} maxLength={4096} autoComplete="new-password" required={!config.configured} /></label>
      <label>Public Key / chave pública do operador {config.configured ? "(deixe vazio para manter a actual)" : ""}<textarea name="publicKey" value={publicKey} onChange={e => setPublicKey(e.target.value)} maxLength={12000} autoComplete="off" required={!config.configured} rows={4} /></label>
      <label className="admin-mpesa-toggle"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Activar integração depois de guardar</label>
      <p className="workspace-next">País: Moçambique (MZ) · Moeda: MZN. A activação apenas habilita a configuração; não efectua pagamentos automaticamente. Teste primeiro em Sandbox.</p>
      <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "A guardar…" : "Guardar configuração"}</button>
    </form>}
    {message && <p className="auth-success" role="status">{message}</p>}{error && <p className="auth-alert" role="alert">{error}</p>}
    {config.updated_at && <p><small>Última actualização: {new Date(config.updated_at).toLocaleString("pt-MZ")}</small></p>}
    </section>
  </main>;
}