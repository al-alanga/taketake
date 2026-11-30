"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Order = { public_reference: string; status: string; fulfillment: string; total_minor: number; currency: string; created_at: string; updated_at: string; items: { name: string; quantity: number; lineTotalMinor: number }[] };
const statusLabels: Record<string, string> = { received: "Recebida", accepted: "Aceite pelo estabelecimento", confirmed: "Confirmada", preparing: "Em preparação", ready: "Pronta", out_for_delivery: "Saiu para entrega", completed: "Concluída", cancelled: "Cancelada" };
const terminalStatuses = new Set(["completed", "cancelled"]);
const money = (minor: number, currency: string) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency: currency || "MZN" }).format(minor / 100);

export default function TrackingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string }> }) {
  const [slug, setSlug] = useState("");
  const [token, setToken] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([params, searchParams])
      .then(([pageParams, query]) => {
        if (!active) return;
        setSlug(pageParams.slug);
        const currentUrl = new URL(window.location.href);
        const fragmentToken = new URLSearchParams(currentUrl.hash.slice(1)).get("token") ?? "";
        const suppliedToken = query.token ?? currentUrl.searchParams.get("token") ?? fragmentToken;
        setToken(suppliedToken);
        // Remove the bearer token from the visible URL and browser history as
        // soon as it has been captured; the tracking API receives it in a
        // separate no-store request, not in navigation/referrer URLs.
        if (suppliedToken) {
          currentUrl.searchParams.delete("token");
          currentUrl.hash = "";
          window.history.replaceState(null, "", currentUrl.pathname + currentUrl.search);
        }
      })
      .catch(() => {
        if (!active) return;
        setError("Não foi possível abrir esta ligação de acompanhamento. Verifique a ligação e tente novamente.");
        setLoading(false);
      });
    return () => { active = false; };
  }, [params, searchParams]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const response = await fetch("/api/orders/track", {\n          method: "POST",\n          headers: { "Content-Type": "application/json" },\n          body: JSON.stringify({ token }),\n          cache: "no-store",\n          signal: controller.signal,\n        });
        const data = await response.json();
        if (!response.ok) {
          const message = data.error || "Não foi possível consultar a encomenda.";
          if (response.status === 400 || response.status === 404) {
            if (active) {
              setError(message);
              setLoading(false);
            }
            return;
          }
          throw new Error(message);
        }
        if (!active) return;
        const nextOrder = data.order as Order;
        setOrder(nextOrder);
        setError("");
        setLoading(false);
        if (!terminalStatuses.has(nextOrder.status)) timer = setTimeout(refresh, 15000);
      } catch (cause) {
        if (!active || (cause instanceof Error && cause.name === "AbortError")) return;
        setError(cause instanceof Error ? cause.message : "A consulta falhou. Vamos tentar novamente.");
        setLoading(false);
        timer = setTimeout(refresh, 15000);
      }
    };

    setLoading(true);
    setError("");
    void refresh();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, [token, retryVersion]);

  return (
    <main className="storefront-state">
      <Link href={slug ? `/loja/${slug}` : "/"} className="storefront-wordmark">TakeTake<span>.</span></Link>
      <h1>Acompanhar encomenda</h1>
      {!token ? <p>Abra a ligação privada recebida depois de efectuar o pedido.</p> : loading ? <p>A consultar o estado…</p> : order ? (
        <section className="tracking-card" aria-live="polite">
          <span>Referência</span>
          <h2>{order.public_reference}</h2>
          <p><strong>Estado:</strong> {statusLabels[order.status] ?? "Em actualização"}</p>
          <p><strong>Recepção:</strong> {order.fulfillment === "delivery" ? "Entrega" : "Levantamento"}</p>
          <p><strong>Total:</strong> {money(order.total_minor, order.currency)}</p>
          <h3>Artigos</h3>
          <ul>{order.items.map((item, index) => <li key={`${item.name}-${index}`}>{item.quantity} × {item.name} — {money(item.lineTotalMinor, order.currency)}</li>)}</ul>
          <p><small>Actualizado em {new Date(order.updated_at).toLocaleString("pt-MZ")}</small></p>
          {error && <><p role="status">Não foi possível actualizar agora. A próxima tentativa será automática.</p><button className="btn btn-secondary" type="button" onClick={() => setRetryVersion((value) => value + 1)}>Tentar novamente</button></>}
          {!terminalStatuses.has(order.status) && <p><small>O estado é actualizado automaticamente, aproximadamente a cada 15 segundos.</small></p>}
        </section>
      ) : error ? <><p role="alert">{error}</p><button className="btn btn-secondary" type="button" onClick={() => { setLoading(true); setRetryVersion((value) => value + 1); }}>Tentar novamente</button></> : <p>A preparar a consulta da encomenda…</p>}
    </main>
  );
}
