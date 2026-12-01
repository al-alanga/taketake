import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "../../acesso/actions";
import OrderTransitionActions from "./OrderTransitionActions";
import OperationsRefresh from "../../cozinha/operations-refresh";
import { ORDER_TRANSITIONS, ORDER_STATUS_LABELS, isOrderStatus } from "@/lib/order-workflow";
import { isTenantOperationalStatus } from "@/lib/tenant-lifecycle";


const money = (minor:number,currency="MZN") => new Intl.NumberFormat("pt-MZ",{style:"currency",currency:currency.trim()}).format(minor/100);

export default async function OrdersPage({searchParams}:{searchParams:Promise<{erro?:string;actualizada?:string;estado?:string;q?:string;tenant?:string;pagina?:string}>}) {
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/acesso?next=/painel/encomendas");
 const {data:memberships,error:memberError}=await supabase.from("memberships").select("tenant_id,role,tenants(name,slug,currency,status)").eq("user_id",user.id);
 if(memberError) redirect(`/painel/encomendas?${params.tenant ? `tenant=${encodeURIComponent(params.tenant)}&` : ""}erro=indisponivel`);
 if(!memberships?.length) redirect("/acesso?erro=permissao");
 const eligibleMemberships=memberships.filter((m)=> {
   if(!["owner","manager","staff"].includes(m.role)) return false;
   const related=Array.isArray(m.tenants)?m.tenants[0]:m.tenants;
   return Boolean(related && isTenantOperationalStatus(related.status));
 });
 const requestedTenant=params.tenant;
 const membership=requestedTenant
   ? eligibleMemberships.find((m)=>m.tenant_id===requestedTenant)
   : eligibleMemberships[0];
 if(!membership && requestedTenant) redirect(`/painel/encomendas?tenant=${encodeURIComponent(requestedTenant)}&erro=permissao`);
 if(!membership) {
   const hasOperationsRole=memberships.some((m)=>["owner","manager","staff"].includes(m.role));
   redirect(hasOperationsRole?"/painel?erro=estabelecimento-suspenso":"/cozinha");
 }
 const canManageCatalog = ["owner", "manager"].includes(membership.role);
 const tenantValue=membership.tenants; const tenant=Array.isArray(tenantValue)?tenantValue[0]:tenantValue;
 const searchTerm=(params.q??"").trim().slice(0,80).replace(/[^\p{L}\p{N}\s+._-]/gu," ").replace(/\s+/g," ").trim();
 const requestedFilter=params.estado??"activas";
 const filter=["activas","todas","concluidas","canceladas"].includes(requestedFilter)?requestedFilter:"activas";
 const countFor = async (status: "active" | "all" | "completed" | "cancelled") => {
   let builder=supabase.from("orders").select("id",{count:"exact",head:true}).eq("tenant_id",membership.tenant_id);
   if(status==="active") builder=builder.not("status","in","(completed,cancelled)");
   if(status==="completed") builder=builder.eq("status","completed");
   if(status==="cancelled") builder=builder.eq("status","cancelled");
   if(searchTerm) builder=builder.or(`public_reference.ilike.%${searchTerm}%,customer_name.ilike.%${searchTerm}%,customer_phone.ilike.%${searchTerm}%`);
   const result=await builder;
   return result.error ? null : result.count ?? 0;
 };
 const [activeCount,allCount,completedCount,cancelledCount]=await Promise.all([countFor("active"),countFor("all"),countFor("completed"),countFor("cancelled")]);
 const countsFailed=[activeCount,allCount,completedCount,cancelledCount].some((value)=>value===null);
 const currentCount=filter==="activas"?activeCount:filter==="concluidas"?completedCount:filter==="canceladas"?cancelledCount:allCount;
 const totalPages=Math.max(1,Math.ceil((currentCount??0)/100));
 const requestedPage=Number.parseInt(params.pagina??"1",10);
 const page=Number.isInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,totalPages):1;
 const pageParams=new URLSearchParams({tenant:membership.tenant_id});
 if(filter!=="activas") pageParams.set("estado",filter);
 if(searchTerm) pageParams.set("q",searchTerm);
 const pageHref=(target:number)=>{const next=new URLSearchParams({tenant:membership.tenant_id});if(filter!=="activas")next.set("estado",filter);if(searchTerm)next.set("q",searchTerm);if(target>1)next.set("pagina",String(target));return `/painel/encomendas?${next.toString()}`;};
 let ordersQuery=supabase.from("orders").select("id,public_reference,customer_name,customer_phone,fulfillment,delivery_address,customer_note,status,total_minor,currency,created_at,order_items(product_name_snapshot,quantity,line_total_minor)",{count:"exact"}).eq("tenant_id",membership.tenant_id);
 if(searchTerm) ordersQuery=ordersQuery.or(`public_reference.ilike.%${searchTerm}%,customer_name.ilike.%${searchTerm}%,customer_phone.ilike.%${searchTerm}%`);
 if(filter==="activas") ordersQuery=ordersQuery.not("status","in","(completed,cancelled)");
 if(filter==="concluidas") ordersQuery=ordersQuery.eq("status","completed");
 if(filter==="canceladas") ordersQuery=ordersQuery.eq("status","cancelled");
 const {data:orders,error,count:totalOrders}=await ordersQuery.order("created_at",{ascending:false}).order("id",{ascending:false}).range((page-1)*100,page*100-1);
 const listUnavailable = Boolean(error || countsFailed);
 const retryParams=new URLSearchParams({tenant:membership.tenant_id,estado:filter,pagina:String(page)});
 if(searchTerm) retryParams.set("q",searchTerm);
 const fmt=(v:string)=>new Date(v).toLocaleString("pt-MZ",{dateStyle:"short",timeStyle:"short"});
 const query=searchTerm.toLocaleLowerCase("pt-MZ");
 const visibleOrders=(orders??[]).filter((o)=>(filter==="todas"||(filter==="activas"&&!["completed","cancelled"].includes(o.status))||(filter==="concluidas"&&o.status==="completed")||(filter==="canceladas"&&o.status==="cancelled"))&&(!query||[o.public_reference,o.customer_name,o.customer_phone].some((value)=>String(value??"").toLocaleLowerCase("pt-MZ").includes(query))));
 const filters=[{id:"activas",label:"Activas"},{id:"todas",label:"Todas"},{id:"concluidas",label:"Concluídas"},{id:"canceladas",label:"Canceladas"}];
 const filterHref=(id:string)=>{
   const next=new URLSearchParams({tenant:membership.tenant_id});
   if(id!=="activas") next.set("estado",id);
   if(searchTerm) next.set("q",searchTerm);
   return `/painel/encomendas?${next.toString()}`;
 };
 const retryHref=`/painel/encomendas?${retryParams.toString()}`;
 return (
  <main className="workspace-page">
   <header className="workspace-top">
    <Link className="auth-brand" href="/">TakeTake<span>.</span></Link>
    <nav className="operations-nav">
     <Link href={`/painel?tenant=${membership.tenant_id}`}>Visão geral</Link>
     {canManageCatalog && <Link href={`/painel/catalogo?tenant=${membership.tenant_id}`}>Catálogo</Link>}
     <Link href={`/cozinha?tenant=${membership.tenant_id}`}>Cozinha</Link>
    </nav>
    <form action={signOutAction}><button className="workspace-signout">Terminar sessão</button></form>
   </header>
   <section className="workspace-welcome">
    <span className="section-label">OPERAÇÃO DO RESTAURANTE</span>
    <h1>Encomendas</h1>
    <p>{tenant?.name ?? "Estabelecimento"} · acompanhe e actualize os pedidos recebidos.</p>
    <OperationsRefresh />
    {eligibleMemberships.length > 1 && (
     <nav className="operations-nav catalog-tenant-switch" aria-label="Seleccionar estabelecimento">
      {eligibleMemberships.map((item) => {
       const related = Array.isArray(item.tenants) ? item.tenants[0] : item.tenants;
       const selected = item.tenant_id === membership.tenant_id;
       return <Link key={item.tenant_id} aria-current={selected ? "page" : undefined} href={`/painel/encomendas?tenant=${item.tenant_id}`}>{related?.name ?? "Estabelecimento"}{selected ? " · seleccionado" : ""}</Link>;
      })}
     </nav>
    )}
   </section>
   {(params.erro || listUnavailable) && (
    <p className="operations-alert" role="alert">
     {({
      "dados":"Os dados enviados são inválidos. Actualize a página e tente novamente.",
      "permissao":"O seu perfil não tem autorização para esta operação.",
      "transicao":"A transição de estado solicitada não é permitida.",
      "actualizar":"A encomenda pode ter sido alterada por outro utilizador. Actualize a lista antes de tentar novamente.",
      "estabelecimento-suspenso":"Este estabelecimento está suspenso ou inactivo.",
      "indisponivel":"O serviço de encomendas está temporariamente indisponível. O estado não foi confirmado; actualize a lista antes de repetir."
     } as Record<string,string>)[params.erro ?? ""] ?? (listUnavailable ? "Não foi possível carregar as encomendas ou os totais. Tente actualizar a página." : "Não foi possível executar a operação. Confirme as permissões e o estado da encomenda.")}
    </p>
   )}
   {params.actualizada && <p className="operations-success" role="status">Estado da encomenda actualizado.</p>}
   <nav className="order-filters" aria-label="Filtrar encomendas">
    {filters.map((item) => (
     <Link key={item.id} className={filter===item.id ? "is-active" : ""} href={filterHref(item.id)} aria-current={filter===item.id ? "page" : undefined}>
      {item.label}
      <span>{(item.id==="todas" ? allCount : item.id==="activas" ? activeCount : item.id==="concluidas" ? completedCount : cancelledCount) ?? "—"}</span>
     </Link>
    ))}
   </nav>
   <form className="order-search" action="/painel/encomendas" method="get">
    <input type="hidden" name="tenant" value={membership.tenant_id}/>
    <input type="hidden" name="estado" value={filter}/>
    <label htmlFor="order-search">Pesquisar encomendas</label>
    <div>
     <input id="order-search" name="q" type="search" placeholder="Referência, cliente ou telefone" defaultValue={params.q ?? ""}/>
     <button className="btn btn-primary" type="submit">Pesquisar</button>
     {query && <Link className="btn btn-secondary" href={filterHref(filter)}>Limpar</Link>}
    </div>
   </form>
   {listUnavailable ? (
    <section className="workspace-card order-filter-empty">
     <h2>Encomendas temporariamente indisponíveis</h2>
     <p>Não foi possível obter a lista completa e os totais. Os dados apresentados não devem ser usados para confirmar uma operação.</p>
     <Link className="btn btn-primary" href={retryHref}>Tentar novamente</Link>
    </section>
   ) : visibleOrders.length===0 ? (
    <section className="workspace-card order-filter-empty">
     <h2>Nenhuma encomenda encontrada</h2>
     <p>{allCount===0 ? "Ainda não existem encomendas para este estabelecimento." : query ? "Altere a pesquisa ou limpe o termo para ver mais resultados." : "Escolha outro filtro para consultar os restantes pedidos."}</p>
     <Link href={filterHref("todas")}>Ver todas as encomendas</Link>
    </section>
   ) : (
    <section className="operations-list">
     {visibleOrders.map((o) => {
      const rawStatus = String(o.status);
      const status = isOrderStatus(rawStatus) ? rawStatus : null;
      const allowed = status ? ORDER_TRANSITIONS[status] ?? [] : [];
      return (
       <article className="operations-order" key={o.id}>
        <header>
         <div>
          <span className="section-label">{o.public_reference}</span>
          <h2>{o.customer_name}</h2>
          <p>{fmt(o.created_at)} · {o.customer_phone}</p>
         </div>
         <span className={"order-status status-" + o.status}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
        </header>
        <div className="operations-order-meta">
         <span>{o.fulfillment==="delivery" ? "Entrega" : "Levantamento"}</span>
         <strong>{money(o.total_minor,o.currency)}</strong>
        </div>
        {o.fulfillment==="delivery" && o.delivery_address && <p><b>Endereço:</b> {o.delivery_address}</p>}
        {o.customer_note && <p><b>Observações:</b> {o.customer_note}</p>}
        <ul className="operations-items">
         {((o.order_items ?? []) as {product_name_snapshot:string;quantity:number;line_total_minor:number}[]).map((item,index) => (
          <li key={index}>{item.quantity} × {item.product_name_snapshot}<span>{money(item.line_total_minor,o.currency)}</span></li>
         ))}
        </ul>
        {allowed.length>0 && <OrderTransitionActions orderId={o.id} tenantId={membership.tenant_id} allowedStatuses={[...allowed]} returnPage={page} returnFilter={filter} returnQuery={searchTerm}/>}
       </article>
      );
     })}
    </section>
   )}
   {currentCount!==null && (totalOrders ?? 0)>100 && (
    <nav className="order-pagination" aria-label="Páginas de encomendas">
     <span>Página {page} de {totalPages} · {totalOrders} encomendas</span>
     <div>
      {page>1 && <Link className="btn btn-secondary" href={pageHref(page-1)}>← Anterior</Link>}
      {page<totalPages && <Link className="btn btn-secondary" href={pageHref(page+1)}>Seguinte →</Link>}
     </div>
    </nav>
   )}
  </main>
 );
}
