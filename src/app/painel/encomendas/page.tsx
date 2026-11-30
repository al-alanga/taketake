import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";
import { updateOrderStatus } from "./actions";
import OperationsRefresh from "../../cozinha/operations-refresh";

const labels: Record<string,string> = { received:"Recebida", accepted:"Aceite", preparing:"Em preparação", ready:"Pronta", completed:"Concluída", cancelled:"Cancelada" };
const money = (minor:number,currency="MZN") => new Intl.NumberFormat("pt-MZ",{style:"currency",currency:currency.trim()}).format(minor/100);

export default async function OrdersPage({searchParams}:{searchParams:Promise<{erro?:string;actualizada?:string;estado?:string}>}) {
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/acesso?next=/painel/encomendas");
 const {data:memberships,error:memberError}=await supabase.from("memberships").select("tenant_id,role,tenants(name,slug,currency,status)").eq("user_id",user.id);
 if(memberError || !memberships?.length) redirect("/acesso?erro=permissao");
 const membership=memberships.find((m)=>["owner","manager","staff"].includes(m.role));
 if(!membership) redirect("/cozinha");
 const lifecycleTenant=Array.isArray(membership.tenants)?membership.tenants[0]:membership.tenants;
 if(!lifecycleTenant || !["trial","active"].includes(lifecycleTenant.status)) redirect("/painel?erro=estabelecimento-suspenso");
 const tenantValue=membership.tenants; const tenant=Array.isArray(tenantValue)?tenantValue[0]:tenantValue;
 const {data:orders,error}=await supabase.from("orders").select("id,public_reference,customer_name,customer_phone,fulfillment,delivery_address,customer_note,status,total_minor,currency,created_at,order_items(product_name_snapshot,quantity,line_total_minor)").eq("tenant_id",membership.tenant_id).order("created_at",{ascending:false}).limit(100);
 const fmt=(v:string)=>new Date(v).toLocaleString("pt-MZ",{dateStyle:"short",timeStyle:"short"});
 const filter=params.estado??"activas";
 const visibleOrders=(orders??[]).filter((o)=>filter==="todas"||(filter==="activas"&&!["completed","cancelled"].includes(o.status))||(filter==="concluidas"&&o.status==="completed")||(filter==="canceladas"&&o.status==="cancelled"));
 const filters=[{id:"activas",label:"Activas"},{id:"todas",label:"Todas"},{id:"concluidas",label:"Concluídas"},{id:"canceladas",label:"Canceladas"}];
 return <main className="workspace-page"><header className="workspace-top"><Link className="auth-brand" href="/">TakeTake<span>.</span></Link><nav className="operations-nav"><Link href="/painel">Visão geral</Link><Link href="/painel/catalogo">Catálogo</Link><Link href="/cozinha">Cozinha</Link></nav><form action={signOutAction}><button className="workspace-signout">Terminar sessão</button></form></header>
 <section className="workspace-welcome"><span className="section-label">OPERAÇÃO DO RESTAURANTE</span><h1>Encomendas</h1><p>{tenant?.name ?? "Estabelecimento"} · acompanhe e actualize os pedidos recebidos.</p><OperationsRefresh /></section>
 {params.erro && <p className="operations-alert" role="alert">Não foi possível executar a operação. Confirme as permissões e o estado da encomenda.</p>}
 {params.actualizada && <p className="operations-success" role="status">Estado da encomenda actualizado.</p>}
 {error ? <section className="workspace-card"><h2>Não foi possível carregar as encomendas</h2><p>Confirme as migrações e as permissões de acesso no Supabase.</p><Link className="btn btn-secondary" href="/painel/encomendas">Tentar novamente</Link></section> : !orders?.length ? <section className="workspace-card"><h2>Ainda não há encomendas</h2><p>As novas encomendas desta loja aparecerão aqui.</p></section> : <><nav className="order-filters" aria-label="Filtrar encomendas">{filters.map((item)=><Link key={item.id} className={filter===item.id?"is-active":""} href={item.id==="activas"?"/painel/encomendas":`/painel/encomendas?estado=${item.id}`} aria-current={filter===item.id?"page":undefined}>{item.label}<span>{(orders??[]).filter((o)=>item.id==="todas"||(item.id==="activas"&&!["completed","cancelled"].includes(o.status))||(item.id==="concluidas"&&o.status==="completed")||(item.id==="canceladas"&&o.status==="cancelled")).length}</span></Link>)}</nav>{visibleOrders.length===0?<section className="workspace-card order-filter-empty"><h2>Sem encomendas nesta categoria</h2><p>Escolha outro filtro para consultar os restantes pedidos.</p><Link href="/painel/encomendas?estado=todas">Ver todas as encomendas</Link></section>:<section className="operations-list">{visibleOrders.map((o)=>{const allowed=({received:["accepted","cancelled"],accepted:["preparing","cancelled"],preparing:["ready","cancelled"],ready:["completed","cancelled"]} as Record<string,string[]>)[o.status]??[];return <article className="operations-order" key={o.id}><header><div><span className="section-label">{o.public_reference}</span><h2>{o.customer_name}</h2><p>{fmt(o.created_at)} · {o.customer_phone}</p></div><span className={"order-status status-"+o.status}>{labels[o.status]??o.status}</span></header><div className="operations-order-meta"><span>{o.fulfillment==="delivery"?"Entrega":"Levantamento"}</span><strong>{money(o.total_minor,o.currency)}</strong></div>{o.fulfillment==="delivery"&&o.delivery_address&&<p><b>Endereço:</b> {o.delivery_address}</p>}{o.customer_note&&<p><b>Observações:</b> {o.customer_note}</p>}<ul className="operations-items">{(o.order_items as {product_name_snapshot:string;quantity:number;line_total_minor:number}[]).map((i,n)=><li key={n}>{i.quantity} × {i.product_name_snapshot}<span>{money(i.line_total_minor,o.currency)}</span></li>)}</ul>{allowed.length>0&&<form action={updateOrderStatus} className="operations-actions"><input type="hidden" name="orderId" value={o.id}/>{allowed.map((s)=><button key={s} className={s==="cancelled"?"btn btn-secondary":"btn btn-primary"} name="nextStatus" value={s}>{({accepted:"Aceitar",preparing:"Iniciar preparação",ready:"Marcar como pronta",completed:"Concluir",cancelled:"Cancelar"})[s]}</button>)}</form>}</article>})}</section>}</>}</main>;
}
