"use client";
import {useEffect,useState} from "react";
type Payment={id:string;amount_minor:number;currency:string;requested_plan_code:string|null;requested_interval_months:number|null;method:string;status:string;provider_reference:string|null;created_at:string;reviewed_at:string|null};
type Subscription={id:string;plan_code:string;status:string;billing_interval_months:number;current_period_start:string|null;current_period_end:string|null;trial_ends_at:string|null;created_at:string};
const statuses:Record<string,string>={trialing:"Período de avaliação",active:"Activa",past_due:"Pagamento em atraso",cancelled:"Cancelada",expired:"Expirada",pending:"Pendente",submitted:"Em revisão",confirmed:"Confirmado",rejected:"Rejeitado",failed:"Falhou",refunded:"Reembolsado"};
const methods:Record<string,string>={mpesa_manual:"M-Pesa manual",emola_manual:"e-Mola",bank_transfer:"Transferência bancária"};
function date(value:string|null){return value?new Date(value).toLocaleDateString("pt-MZ"):"—";}
export default function BillingHistory({tenantId}:{tenantId:string}){
 const [payments,setPayments]=useState<Payment[]>([]);const [subs,setSubs]=useState<Subscription[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  const refresh=()=>{
   setLoading(true);setError("");
   fetch("/api/billing/payments/mine?tenantId="+encodeURIComponent(tenantId),{cache:"no-store"})
    .then(async r=>{
     let d:Record<string,unknown>={};
     try{const payload:unknown=await r.json();if(payload&&typeof payload==="object"&&!Array.isArray(payload))d=payload as Record<string,unknown>;}catch{/* A gateway may return non-JSON errors. */}
     if(!r.ok)throw new Error(typeof d.error==="string"?d.error:"Não foi possível carregar a faturação.");
     return d;
    })
    .then(d=>{if(active){setPayments(Array.isArray(d.payments)?d.payments as Payment[]:[]);setSubs(Array.isArray(d.subscriptions)?d.subscriptions as Subscription[]:[]);setError("");}})
    .catch(e=>{if(active){setPayments([]);setSubs([]);setError(e instanceof Error?e.message:"Erro ao carregar faturação.");}})
    .finally(()=>{if(active)setLoading(false);});
  };
  const onPaymentSubmitted=()=>refresh();
  setPayments([]);setSubs([]);refresh();
  window.addEventListener("billing-payment-submitted",onPaymentSubmitted);
  return()=>{active=false;window.removeEventListener("billing-payment-submitted",onPaymentSubmitted);};
 },[tenantId]);
 return <><section className="workspace-card"><div className="workspace-card-heading"><div><span className="section-label">SUBSCRIÇÃO</span><h2>Plano actual e histórico</h2></div></div>{loading?<p>A carregar informação…</p>:error?<p className="auth-alert" role="alert">{error}</p>:subs.length===0?<p>Ainda não existe uma subscrição registada.</p>:<div className="admin-payment-list">{subs.map(s=><article className="admin-payment-item" key={s.id}><div className="workspace-card-heading"><div><strong>{s.plan_code}</strong><p>{statuses[s.status]??s.status}</p></div><small>{s.billing_interval_months} mês(es)</small></div><p>Período: {date(s.current_period_start)} — {date(s.current_period_end)}</p>{s.trial_ends_at&&<p>Fim da avaliação: {date(s.trial_ends_at)}</p>}</article>)}</div>}</section>
 <section className="workspace-card"><div className="workspace-card-heading"><div><span className="section-label">PAGAMENTOS</span><h2>Histórico de pagamentos</h2></div><span className="workspace-status">{payments.length} registo(s)</span></div>{loading?<p>A carregar pagamentos…</p>:payments.length===0?<p>Ainda não existem pagamentos registados.</p>:<div className="admin-payment-list">{payments.map(p=><article className="admin-payment-item" key={p.id}><div className="workspace-card-heading"><div><strong>{(p.amount_minor/100).toLocaleString("pt-MZ",{style:"currency",currency:p.currency})}</strong><p>{methods[p.method]??p.method} · {statuses[p.status]??p.status}</p><p>Plano solicitado: <strong>{p.requested_plan_code??"Não especificado"}</strong>{p.requested_interval_months?` · ${p.requested_interval_months} mês(es)`:""}</p></div><small>{new Date(p.created_at).toLocaleDateString("pt-MZ")}</small></div>{p.provider_reference&&<p>Referência: {p.provider_reference}</p>}{p.reviewed_at&&<p>Revisto em {date(p.reviewed_at)}</p>}</article>)}</div>}</section></>;
}