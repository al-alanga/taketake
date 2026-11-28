"use client";
import { useEffect, useState } from "react";
type Payment = { id:string; tenant_id:string; subscription_id:string|null; amount_minor:number; currency:string; requested_plan_code:string|null; requested_interval_months:number|null; method:string; status:string; provider:string|null; provider_reference:string|null; proof_storage_path:string|null; created_at:string; reviewed_at:string|null };
const methodLabels: Record<string,string> = { mpesa_api:"M-Pesa API", mpesa_manual:"M-Pesa manual", emola_manual:"e-Mola manual", bank_transfer:"Transferência bancária" };
const statusLabels: Record<string,string> = { pending:"Pendente", submitted:"A aguardar revisão", confirmed:"Confirmado", rejected:"Rejeitado", failed:"Falhou", refunded:"Reembolsado" };
export default function BillingPaymentsAdmin() {
  const [payments,setPayments]=useState<Payment[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  async function load(){setLoading(true);setError("");try{const response=await fetch("/api/admin/billing-payments",{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error??"Não foi possível carregar pagamentos.");setPayments(data.payments??[]);}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar pagamentos.");}finally{setLoading(false);}}
  useEffect(()=>{void load();},[]);
  async function review(payment:Payment,decision:"confirmed"|"rejected"){const note=decision==="rejected"?window.prompt("Motivo da rejeição (opcional):"):"";if(decision==="rejected"&&note===null)return;setBusy(payment.id);setError("");setMessage("");try{const response=await fetch(`/api/billing/payments/${payment.id}/review`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision,failureCode:note||undefined})});const data=await response.json();if(!response.ok)throw new Error(data.error??"Não foi possível rever o pagamento.");setMessage(decision==="confirmed"?"Pagamento confirmado e subscrição activada.":"Pagamento rejeitado.");await load();}catch(e){setError(e instanceof Error?e.message:"Falha ao rever pagamento.");}finally{setBusy(null);}}
  async function openProof(payment:Payment){if(!payment.proof_storage_path)return;setBusy(payment.id);setError("");try{const response=await fetch(`/api/admin/billing-payments/${payment.id}/proof`,{method:"POST"});const data=await response.json();if(!response.ok||!data.url)throw new Error(data.error??"Comprovativo indisponível.");window.open(data.url,"_blank","noopener,noreferrer");}catch(e){setError(e instanceof Error?e.message:"Falha ao abrir comprovativo.");}finally{setBusy(null);}}
  return <section className="workspace-card"><div className="workspace-card-heading"><div><span className="section-label">LEDGER</span><h2>Últimos 100 pagamentos</h2></div><button className="btn btn-secondary" onClick={()=>void load()} disabled={loading}>Actualizar</button></div>
    {message&&<p className="auth-success" role="status">{message}</p>}{error&&<p className="auth-alert" role="alert">{error}</p>}
    {loading?<p>A carregar pagamentos…</p>:payments.length===0?<p>Ainda não existem pagamentos registados.</p>:<div className="admin-payment-list">{payments.map(payment=><article className="admin-payment-item" key={payment.id}>
      <div className="workspace-card-heading"><div><strong>{(payment.amount_minor/100).toLocaleString("pt-MZ",{style:"currency",currency:payment.currency})}</strong><p>{methodLabels[payment.method]??payment.method} · {statusLabels[payment.status]??payment.status}</p><p>Plano solicitado: <strong>{payment.requested_plan_code??"Não especificado"}</strong>{payment.requested_interval_months?` · ${payment.requested_interval_months} mês(es)`:""}</p></div><small>{new Date(payment.created_at).toLocaleString("pt-MZ")}</small></div>
      <p><small>Loja: {payment.tenant_id} · Pagamento: {payment.id}</small></p>
      {payment.provider_reference&&<p>Referência do operador: {payment.provider_reference}</p>}
      {payment.proof_storage_path&&<button className="btn btn-secondary" onClick={()=>void openProof(payment)} disabled={busy===payment.id}>Abrir comprovativo privado</button>}
      {payment.status==="submitted"&&payment.method!=="mpesa_api"&&<div className="admin-payment-actions"><button className="btn btn-primary" disabled={busy===payment.id} onClick={()=>void review(payment,"confirmed")}>{busy===payment.id?"A processar…":"Confirmar pagamento"}</button><button className="btn btn-secondary" disabled={busy===payment.id} onClick={()=>void review(payment,"rejected")}>Rejeitar</button></div>}
    </article>)}</div>}
  </section>;
}