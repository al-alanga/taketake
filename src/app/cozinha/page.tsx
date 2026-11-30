import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../acesso/actions";
import { updateOrderStatus } from "../painel/encomendas/actions";
import OperationsRefresh from "./operations-refresh";
import { useFormStatus } from "react-dom";

const statusText:Record<string,string>={accepted:"A preparar",preparing:"Em preparação",ready:"Pronta"};

function KitchenSubmitButton({ value, children }: { value: "preparing" | "ready"; children: string }) {
 const { pending } = useFormStatus();
 return <button className="btn btn-primary" name="nextStatus" value={value} disabled={pending}>{pending ? "A actualizar…" : children}</button>;
}

export default async function KitchenPage({searchParams}:{searchParams:Promise<{erro?:string;actualizada?:string;tenant?:string;pagina?:string}>}) {
 const params=await searchParams; const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/acesso?next=/cozinha");
 const {data:memberships,error}=await supabase.from("memberships").select("tenant_id,role,tenants(name,currency,status)").eq("user_id",user.id);
 if(error) redirect(`/cozinha?${params.tenant ? `tenant=${encodeURIComponent(params.tenant)}&` : ""}erro=indisponivel`);
 if(!memberships?.length) redirect("/acesso?erro=permissao");
 const eligibleMemberships=memberships.filter(m=>{
   if(!["owner","manager","staff","kitchen"].includes(m.role)) return false;
   const related=Array.isArray(m.tenants)?m.tenants[0]:m.tenants;
   return Boolean(related && ["trial","active"].includes(related.status));
 });
 const requestedTenant=params.tenant;
 const membership=requestedTenant
   ? eligibleMemberships.find(m=>m.tenant_id===requestedTenant)
   : eligibleMemberships[0];
 if(!membership && requestedTenant) redirect(`/cozinha?tenant=${encodeURIComponent(requestedTenant)}${params.pagina ? `&pagina=${encodeURIComponent(params.pagina)}` : ""}&erro=permissao`);
 if(!membership) {
   const hasKitchenRole=memberships.some(m=>["owner","manager","staff","kitchen"].includes(m.role));
   redirect(hasKitchenRole?"/painel?erro=estabelecimento-suspenso":"/painel?erro=permissao");
 }
 const canManageCatalog = ["owner", "manager"].includes(membership.role);
 const t=membership.tenants;const tenant=Array.isArray(t)?t[0]:t;
 const requestedPage=Number.parseInt(params.pagina??"1",10); const page=Number.isInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,10000):1; const pageSize=50; const {count:activeOrderCount,error:countError}=await supabase.from("orders").select("id",{count:"exact",head:true}).eq("tenant_id",membership.tenant_id).in("status",["accepted","preparing","ready"]); if(countError) redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${page}&erro=indisponivel`); const totalPages=Math.max(1,Math.ceil((activeOrderCount??0)/pageSize)); const currentPage=Math.min(page,totalPages); const {data:orders,error:ordersError}=await supabase.from("orders").select("id,public_reference,customer_note,status,created_at,fulfillment,order_items(product_name_snapshot,quantity)").eq("tenant_id",membership.tenant_id).in("status",["accepted","preparing","ready"]).order("created_at",{ascending:true}).order("id",{ascending:true}).range((currentPage-1)*pageSize,currentPage*pageSize-1); if(ordersError) redirect(`/cozinha?tenant=${membership.tenant_id}&pagina=${currentPage}&erro=indisponivel`);
 return <main className="workspace-page"><header className="workspace-top"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><nav className="operations-nav"><Link href={`/painel/encomendas?tenant=${membership.tenant_id}`}>Encomendas</Link>{canManageCatalog && <Link href={`/painel/catalogo?tenant=${membership.tenant_id}`}>Catálogo</Link>}</nav><form action={signOutAction}><button className="workspace-signout">Terminar sessão</button></form></header><section className="workspace-welcome"><span className="section-label">PRODUÇÃO</span><h1>Ecrã da cozinha</h1><p>{tenant?.name??"Estabelecimento"} · encomendas activas, por ordem de entrada.</p><OperationsRefresh />{eligibleMemberships.length > 1 && <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">{eligibleMemberships.map((item) => { const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants; return <Link key={item.tenant_id} aria-current={item.tenant_id === membership.tenant_id ? "page" : undefined} href={`/cozinha?tenant=${item.tenant_id}`}>{related?.name ?? "Estabelecimento"}{item.tenant_id === membership.tenant_id ? " · seleccionado" : ""}</Link>; })}</nav>}</section>{(activeOrderCount??0)>pageSize&&<nav className="operations-nav orders-pagination" aria-label="Paginação da cozinha"><span>Página {currentPage} de {totalPages} · {activeOrderCount} encomendas activas</span>{currentPage>1&&<Link href={`/cozinha?tenant=${membership.tenant_id}&pagina=${currentPage-1}`}>← Encomendas anteriores</Link>}{currentPage<totalPages&&<Link href={`/cozinha?tenant=${membership.tenant_id}&pagina=${currentPage+1}`}>Encomendas seguintes →</Link>}</nav>}{params.erro&&<p className="operations-alert" role="alert">{({"permissao":"O seu perfil não tem autorização para este estabelecimento ou operação.","actualizar":"A encomenda pode ter sido alterada por outro utilizador. Actualize a lista e tente novamente.","dados":"Os dados enviados são inválidos.","transicao":"Esta transição de estado não é permitida.","estabelecimento-suspenso":"Este estabelecimento está suspenso ou inactivo.","indisponivel":"O serviço está temporariamente indisponível. Actualize a cozinha antes de repetir."} as Record<string,string>)[params.erro] ?? "Não foi possível actualizar o estado."}</p>}{params.actualizada&&<p className="operations-success" role="status">Estado actualizado.</p>}<section className="kitchen-grid">{(orders??[]).map(o=><article className={"kitchen-ticket kitchen-"+o.status} key={o.id}><header><div><span className="section-label">{o.public_reference}</span><h2>{statusText[o.status]??o.status}</h2></div><time>{new Date(o.created_at).toLocaleTimeString("pt-MZ",{hour:"2-digit",minute:"2-digit"})}</time></header><ul>{((o.order_items??[]) as {product_name_snapshot:string;quantity:number}[]).map((i,n)=><li key={n}><strong>{i.quantity}×</strong> {i.product_name_snapshot}</li>)}</ul>{o.customer_note&&<p className="kitchen-note">{o.customer_note}</p>}<div className="operations-actions">{o.status==="accepted"&&<form action={updateOrderStatus}><input type="hidden" name="orderId" value={o.id}/><input type="hidden" name="tenantId" value={membership.tenant_id}/><input type="hidden" name="returnPage" value={currentPage}/><KitchenSubmitButton value="preparing">Iniciar preparação</KitchenSubmitButton></form>}{o.status==="preparing"&&<form action={updateOrderStatus}><input type="hidden" name="orderId" value={o.id}/><input type="hidden" name="tenantId" value={membership.tenant_id}/><input type="hidden" name="returnPage" value={currentPage}/><KitchenSubmitButton value="ready">Marcar pronta</KitchenSubmitButton></form>}</div></article>)}{!orders?.length&&<div className="workspace-card"><h2>Sem encomendas activas</h2><p>As encomendas aceites aparecerão aqui.</p></div>}</section></main>;
}
