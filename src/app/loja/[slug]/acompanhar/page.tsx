"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ORDER_STATUSES } from "@/lib/order-workflow";

type Order = { public_reference: string; status: string; fulfillment: string; total_minor: number; currency: string; created_at: string; updated_at: string; items: { name: string; quantity: number; lineTotalMinor: number }[] };
const statusLabels: Record<string, string> = { received: "Recebida", accepted: "Aceite pelo estabelecimento", preparing: "Em preparação", ready: "Pronta", completed: "Concluída", cancelled: "Cancelada" };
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
        const response = await fetch("/api/orders/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          cache: "no-store",
          signal: controller.signal,
        });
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
          if (response.status === 429) {
            const headerSeconds = Number(response.headers.get("Retry-After") ?? "60");
            const retrySeconds = Number.isFinite(headerSeconds) ? Math.max(1, Math.min(300, Math.ceil(headerSeconds))) : 60;
            throw Object.assign(new Error(`Demasiadas consultas. A próxima tentativa será feita dentro de ${retrySeconds} segundos.`), { retryDelayMs: retrySeconds * 1000 });
          }
          throw new Error(message);
        }
        if (!active) return;
        const payload = data as { order?: unknown };
        const candidate = payload.order;
        if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
          throw new Error("A resposta de acompanhamento é inválida. Vamos tentar novamente.");
        }
        const row = candidate as Record<string, unknown>;
        const validStatuses: readonly string[] = ORDER_STATUSES;
        const validFulfillment = ["pickup", "delivery"];
        if (
          typeof row.public_reference !== "string"
          || typeof row.status !== "string"
          || !validStatuses.includes(row.status)
          || typeof row.fulfillment !== "string"
          || !validFulfillment.includes(row.fulfillment)
          || !Number.isSafeInteger(row.total_minor)
          || Number(row.total_minor) < 0
          || typeof row.currency !== "string"
          || !/^[A-Z]{3}$/.test(row.currency)
          || typeof row.updated_at !== "string"
          || !Number.isFinite(Date.parse(row.updated_at))
          || !Array.isArray(row.items)
        ) {
          throw new Error("A resposta de acompanhamento é inválida. Vamos tentar novamente.");
        }
        const nextOrder: Order = {
          public_reference: row.public_reference,
          status: row.status,
          fulfillment: row.fulfillment,
          total_minor: Number(row.total_minor),
          currency: row.currency,
          created_at: typeof row.created_at === "string" ? row.created_at : row.updated_at,
          updated_at: row.updated_at,
          items: row.items.filter((item): item is { name: string; quantity: number; lineTotalMinor: number } =>
            !!item && typeof item === "object" && !Array.isArray(item)
            && typeof (item as Record<string, unknown>).name === "string"
            && Number.isSafeInteger((item as Record<string, unknown>).quantity)
            && Number((item as Record<string, unknown>).quantity) > 0
            && Number.isSafeInteger((item as Record<string, unknown>).lineTotalMinor)
            && Number((item as Record<string, unknown>).lineTotalMinor) >= 0
          ).map((item) => ({
            name: item.name.slice(0, 200),
            quantity: Number(item.quantity),
            lineTotalMinor: Number(item.lineTotalMinor),
          })),
        };
        if (nextOrder.items.length !== row.items.length) {
          throw new Error("A resposta de acompanhamento contém artigos inválidos. Vamos tentar novamente.");
        }
        setOrder(nextOrder);
        setError("");
        setLoading(false);
        if (!terminalStatuses.has(nextOrder.status)) timer = setTimeout(refresh, 15000);
      } catch (cause) {
        if (!active || (cause instanceof Error && cause.name === "AbortError")) return;
        setError(cause instanceof Error ? cause.message : "A consulta falhou. Vamos tentar novamente.");
        setLoading(false);
        const retryDelay = cause && typeof cause === "object" && "retryDelayMs" in cause
          && typeof cause.retryDelayMs === "number"
          ? Math.max(1000, Math.min(300000, cause.retryDelayMs))
          : 15000;
        timer = setTimeout(refresh, retryDelay);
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
