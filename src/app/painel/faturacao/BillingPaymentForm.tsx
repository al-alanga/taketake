"use client";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Plan = { code:string; name:string; amount_minor:number; currency:string; interval_months:number; features:unknown[] };
type UploadInfo = { path:string; token:string; bucket:string };
const methodLabels:Record<string,string>={mpesa_manual:"M-Pesa (transferência manual)",emola_manual:"e-Mola",bank_transfer:"Transferência bancária"};
const errorLabels:Record<string,string>={
 authentication_required:"A sessão expirou. Inicie sessão novamente.",
 tenant_permission_required:"Apenas o proprietário ou gestor pode submeter pagamentos.",
 billing_not_configured:"A faturação ainda não está configurada. Contacte o suporte.",
 proof_upload_unavailable:"Não foi possível preparar o envio do comprovativo.",
 payment_proof_not_found:"O comprovativo não foi recebido correctamente.",
 plan_unavailable:"Este plano já não está disponível. Actualize a página.",
 invalid_billing_request:"Verifique o plano, o método e o comprovativo.",
 payment_submission_failed:"Não foi possível registar o pagamento. Tente novamente.",
 payment_already_pending:"Já existe um pagamento pendente para este estabelecimento. Aguarde a revisão antes de submeter outro.",
};
const money=(amount:number,currency:string)=>new Intl.NumberFormat("pt-MZ",{style:"currency",currency}).format(amount/100);
export default function BillingPaymentForm({tenantId}:{tenantId:string}){
 const [plans,setPlans]=useState<Plan[]>([]);
 const [planCode,setPlanCode]=useState("");
 const [method,setMethod]=useState("mpesa_manual");
 const [file,setFile]=useState<File|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [idempotencyKey,setIdempotencyKey]=useState("");
 useEffect(()=>{setIdempotencyKey(`billing-${crypto.randomUUID()}`);setLoading(true);fetch("/api/billing/plans?tenantId="+encodeURIComponent(tenantId),{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error??"billing_plans_unavailable");setPlans(d.plans??[]);setPlanCode(d.plans?.[0]?.code??"");}).catch(e=>setError(errorLabels[e instanceof Error?e.message:""]??"Não foi possível carregar os planos disponíveis.")).finally(()=>setLoading(false));},[tenantId]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError("");setMessage("");
  if(!planCode||!method||!file){setError("Escolha um plano, o método de pagamento e anexe o comprovativo.");return;}
  if(file.size>10*1024*1024){setError("O comprovativo deve ter no máximo 10 MB.");return;}
  if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)){setError("Use um PDF, JPG, PNG ou WEBP.");return;}
  setBusy(true);
  try{
   const prep=await fetch("/api/billing/proofs/upload-url",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tenantId,contentType:file.type,size:file.size})});
   const uploadInfo=await prep.json() as UploadInfo & {error?:string};
   if(!prep.ok)throw new Error(uploadInfo.error??"proof_upload_unavailable");
   const supabase=createClient();
   const {error:uploadError}=await supabase.storage.from(uploadInfo.bucket).uploadToSignedUrl(uploadInfo.path,uploadInfo.token,file,{contentType:file.type,upsert:false});
   if(uploadError)throw new Error("proof_upload_unavailable");
   const response=await fetch("/api/billing/payments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tenantId,planCode,method,proofStoragePath:uploadInfo.path,idempotencyKey})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error??"payment_submission_failed");
   setMessage("Pedido de pagamento submetido. A subscrição só será activada depois da validação do pagamento.");
   setFile(null);
   const input=document.getElementById("billing-proof-file") as HTMLInputElement|null;if(input)input.value="";
   setIdempotencyKey(`billing-${crypto.randomUUID()}`);
   window.dispatchEvent(new Event("billing-payment-submitted"));
  }catch(e){const key=e instanceof Error?e.message:"payment_submission_failed";setError(errorLabels[key]??"Não foi possível submeter o pagamento. Confirme a ligação e tente novamente.");}
  finally{setBusy(false);}
 }
 return <section className="workspace-card" id="submeter-pagamento"><div className="workspace-card-heading"><div><span className="section-label">RENOVAR OU ALTERAR PLANO</span><h2>Submeter pagamento</h2></div></div>
 <p>Escolha o plano pretendido, faça o pagamento pelo método seleccionado e anexe o comprovativo. A equipa validará o pagamento antes de activar o plano.</p>
 {message&&<p className="auth-success" role="status">{message}</p>}{error&&<p className="auth-alert" role="alert">{error}</p>}
 {loading?<p>A carregar planos…</p>:plans.length===0?<p>Não há planos disponíveis neste momento.</p>:<form className="billing-payment-form" onSubmit={submit}>
 <label htmlFor="billing-plan">Plano pretendido</label><select id="billing-plan" value={planCode} onChange={e=>setPlanCode(e.target.value)} required>{plans.map(p=><option key={p.code} value={p.code}>{p.name} — {money(p.amount_minor,p.currency)} / {p.interval_months===12?"ano":"mês"}</option>)}</select>
 <label htmlFor="billing-method">Método de pagamento</label><select id="billing-method" value={method} onChange={e=>setMethod(e.target.value)} required>{Object.entries(methodLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
 <label htmlFor="billing-proof-file">Comprovativo (PDF, JPG, PNG ou WEBP; máximo 10 MB)</label><input id="billing-proof-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)} required />
 <button className="btn btn-primary" type="submit" disabled={busy||!tenantId}>{busy?"A submeter…":"Submeter para validação"}</button>
 </form>}
 </section>;
}
