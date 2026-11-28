"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Order = { public_reference: string; status: string; fulfillment: string; total_minor: number; currency: string; created_at: string; updated_at: string; items: { name: string; quantity: number; lineTotalMinor: number }[] };
const statusLabels: Record<string,string> = { received: "Recebida", confirmed: "Confirmada", preparing: "Em preparação", ready: "Pronta", out_for_delivery: "Saiu para entrega", completed: "Concluída", cancelled: "Cancelada" };
const money = (minor:number, currency:string) => new Intl.NumberFormat("pt-MZ",{style:"currency",currency:currency || "MZN"}).format(minor/100);

export default function TrackingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string }> }) {
  const [slug,setSlug]=useState("");
  const [token,setToken]=useState("");
  const [order,setOrder]=useState<Order|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{ Promise.all([params,searchParams]).then(([p,s])=>{setSlug(p.slug);setToken(s.token ?? "");}); },[params,searchParams]);
  useEffect(()=>{ if(!token){setLoading(false);return;} let active=true; fetch("/api/orders/track?token="+encodeURIComponent(token),{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||"Falha na consulta.");return data.order as Order;}).then(o=>{if(active)setOrder(o);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Falha na consulta.");}).finally(()=>{if(active)setLoading(false);});return ()=>{active=false;};},[token]);
  return <main className="storefront-state"><Link href={slug ? `/loja/${slug}` : "/"} className="storefront-wordmark">TakeTake<span>.</span></Link><h1>Acompanhar encomenda</h1>{loading?<p>A consultar o estado…</p>:error?<p role="alert">{error}</p>:order?<section className="tracking-card"><span>Referência</span><h2>{order.public_reference}</h2><p><strong>Estado:</strong> {statusLabels[order.status] ?? order.status}</p><p><strong>Recepção:</strong> {order.fulfillment === "delivery" ? "Entrega" : "Levantamento"}</p><p><strong>Total:</strong> {money(order.total_minor,order.currency)}</p><h3>Artigos</h3><ul>{order.items.map((item,i)=><li key={i}>{item.quantity} × {item.name} — {money(item.lineTotalMinor,order.currency)}</li>)}</ul><p><small>Actualizado em {new Date(order.updated_at).toLocaleString("pt-MZ")}</small></p></section>:<p>Abra a ligação privada recebida depois de efectuar o pedido.</p>}</main>;
}
