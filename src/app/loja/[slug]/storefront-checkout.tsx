"use client";

import { useMemo, useRef, useState } from "react";

type Product = { id: string; name: string; description: string; image_url: string | null; price_minor: number; category_id: string | null };
type Props = { slug: string; currency: string; products: Product[] };

const money = (minor: number, currency: string) => new Intl.NumberFormat("pt-MZ", { style: "currency", currency: currency || "MZN" }).format(minor / 100);

export default function StorefrontCheckout({ slug, currency, products }: Props) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [result, setResult] = useState<{ reference: string; totalMinor: number; discountMinor: number; trackingUrl: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const idempotencyKeyRef = useRef<string | null>(null);
  const trackingTokenRef = useRef<string | null>(null);
  const attemptStorageKey = `tekateka:checkout-attempt:${slug}`;
  const attemptFingerprintRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const clearAttempt = () => {
    idempotencyKeyRef.current = null;
    trackingTokenRef.current = null;
    attemptFingerprintRef.current = null;
    try { sessionStorage.removeItem(attemptStorageKey); } catch { /* storage may be unavailable */ }
  };
  const getAttempt = () => {
    const fingerprint = JSON.stringify({
      slug,
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim(),
      fulfillment: form.fulfillment,
      deliveryAddress: form.deliveryAddress.trim(),
      customerNote: form.customerNote.trim(),
      promotionCode: form.promotionCode.trim().toUpperCase(),
      items: [...items].map(({ id, quantity }) => ({ id, quantity })).sort((a, b) => a.id.localeCompare(b.id)),
    });

    if (attemptFingerprintRef.current !== null && attemptFingerprintRef.current !== fingerprint) {
      idempotencyKeyRef.current = null;
      trackingTokenRef.current = null;
      try { sessionStorage.removeItem(attemptStorageKey); } catch { /* storage may be unavailable */ }
    }
    attemptFingerprintRef.current = fingerprint;

    if (!idempotencyKeyRef.current || !trackingTokenRef.current) {
      try {
        const saved = sessionStorage.getItem(attemptStorageKey);
        if (saved) {
          const parsed = JSON.parse(saved) as { idempotencyKey?: unknown; trackingToken?: unknown; fingerprint?: unknown };
          if (parsed.fingerprint === fingerprint
            && typeof parsed.idempotencyKey === "string" && typeof parsed.trackingToken === "string"
            && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.idempotencyKey)
            && /^[A-Za-z0-9_-]{40,60}$/.test(parsed.trackingToken)) {
            idempotencyKeyRef.current = parsed.idempotencyKey;
            trackingTokenRef.current = parsed.trackingToken;
          }
        }
      } catch { /* start a fresh attempt if session storage is unavailable */ }
    }
    if (!idempotencyKeyRef.current || !trackingTokenRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      trackingTokenRef.current = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      try {
        sessionStorage.setItem(attemptStorageKey, JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          trackingToken: trackingTokenRef.current,
          fingerprint,
        }));
      } catch { /* in-memory retry remains available */ }
    }
    return { idempotencyKey: idempotencyKeyRef.current!, trackingToken: trackingTokenRef.current! };
  };
  const [form, setForm] = useState({ customerName: "", customerPhone: "", fulfillment: "pickup", deliveryAddress: "", customerNote: "", promotionCode: "" });
  const items = useMemo(() => products.filter((p) => cart[p.id]).map((p) => ({ ...p, quantity: cart[p.id] })), [products, cart]);
  const total = items.reduce((sum, item) => sum + item.price_minor * item.quantity, 0);
  const setQuantity = (id: string, next: number) => setCart(current => { const copy = { ...current }; if (next < 1) delete copy[id]; else copy[id] = Math.min(99, next); return copy; });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!items.length || submittingRef.current) return;
    submittingRef.current = true;
    setStatus("sending");
    setErrorMessage("");
    try {
      const attempt = getAttempt();
      const response = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug, customerName: form.customerName, customerPhone: form.customerPhone,
          fulfillment: form.fulfillment, deliveryAddress: form.deliveryAddress, customerNote: form.customerNote, promotionCode: form.promotionCode,
          items: items.map(({ id, quantity }) => ({ productId: id, quantity })),
          idempotencyKey: attempt.idempotencyKey,
          trackingToken: attempt.trackingToken,
        }),
      });
      let data: Record<string, unknown> = {};
      try {
        const payload: unknown = await response.json();
        if (payload && typeof payload === "object" && !Array.isArray(payload)) {
          data = payload as Record<string, unknown>;
        }
      } catch {
        // Gateways can return an HTML error page; keep the customer-facing
        // message useful instead of exposing a JSON parser exception.
      }
      if (!response.ok) {
        // A 409 means the server refused this attempt (stale catalogue or key
        // reused with edited data); a fresh submission must receive a new key.
        if (response.status === 409) clearAttempt();
        if (response.status === 429) {
          const retryAfter = Number(response.headers.get("Retry-After") ?? data.retryAfterSeconds ?? 60);
          const waitSeconds = Number.isFinite(retryAfter) ? Math.max(1, Math.min(300, Math.ceil(retryAfter))) : 60;
          throw new Error(`Demasiados pedidos num curto espaço de tempo. Aguarde ${waitSeconds} segundos e tente novamente.`);
        }
        const message = typeof data.error === "string" && data.error.trim()
          ? data.error.trim().slice(0, 240)
          : response.status >= 500
            ? "O serviço está temporariamente indisponível. O seu pedido não foi confirmado; tente novamente dentro de momentos."
            : "Não foi possível registar a encomenda. Verifique os dados e tente novamente.";
        throw new Error(message);
      }
      const expectedTrackingPrefix = `/loja/${encodeURIComponent(slug)}/acompanhar#token=`;
      if (
        typeof data.reference !== "string" || data.reference.length < 1 || data.reference.length > 80
        || !Number.isSafeInteger(data.totalMinor) || Number(data.totalMinor) < 0
        || !Number.isSafeInteger(data.discountMinor ?? 0) || Number(data.discountMinor ?? 0) < 0
        || Number(data.discountMinor ?? 0) > Number(data.totalMinor)
        || typeof data.trackingUrl !== "string" || !data.trackingUrl.startsWith(expectedTrackingPrefix)
        || !data.trackingUrl.slice(expectedTrackingPrefix.length).match(/^[A-Za-z0-9_-]{40,60}$/)
      ) {
        throw new Error("Recebemos uma resposta inesperada. O estado do pedido não pôde ser confirmado; consulte o estabelecimento antes de repetir o envio.");
      }
      setResult({ reference: data.reference, totalMinor: Number(data.totalMinor), discountMinor: Number(data.discountMinor ?? 0), trackingUrl: data.trackingUrl });
      clearAttempt();
      setCart({});
      setStatus("success");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Não foi possível registar a encomenda. Verifique a ligação e tente novamente.");
      setStatus("error");
    } finally {
      submittingRef.current = false;
    }
  }

  return <section className="checkout-shell" id="fazer-pedido">
    <div className="checkout-bar"><div><span className="storefront-eyebrow">O SEU PEDIDO</span><h2>O carrinho</h2><p>{items.length ? `${items.reduce((sum, item) => sum + item.quantity, 0)} artigo(s) seleccionado(s)` : "Adicione os seus favoritos ao carrinho."}</p></div><strong>{money(total, currency)}</strong></div>
    <div className="checkout-product-list">
      {products.map((product) => <article className="checkout-product-row" key={product.id}>
        <div className="checkout-product-copy"><strong>{product.name}</strong><span>{money(product.price_minor, currency)}</span></div>
        <div className="checkout-quantity"><button type="button" aria-label={`Diminuir ${product.name}`} onClick={() => setQuantity(product.id, (cart[product.id] ?? 0) - 1)} disabled={status === "sending" || !cart[product.id]}>−</button><span>{cart[product.id] ?? 0}</span><button type="button" aria-label={`Adicionar ${product.name}`} onClick={() => setQuantity(product.id, (cart[product.id] ?? 0) + 1)} disabled={status === "sending"}>+</button></div>
      </article>)}
    </div>
    {!checkoutOpen && <button className="btn btn-primary checkout-start" type="button" onClick={() => setCheckoutOpen(true)} disabled={!items.length}>Continuar para os dados do pedido</button>}
    {checkoutOpen && status !== "success" && <form className="checkout-form" onSubmit={submit}>
      <div className="checkout-form-grid"><label>Nome<input required minLength={2} maxLength={120} disabled={status === "sending"} value={form.customerName} onChange={e => setForm({ ...form, customerName: e.target.value })} /></label><label>Telefone<input required type="tel" minLength={7} maxLength={40} autoComplete="tel" disabled={status === "sending"} value={form.customerPhone} onChange={e => setForm({ ...form, customerPhone: e.target.value })} /></label></div>
      <label>Como pretende receber?<select disabled={status === "sending"} value={form.fulfillment} onChange={e => setForm({ ...form, fulfillment: e.target.value })}><option value="pickup">Levantar no estabelecimento</option><option value="delivery">Entrega ao domicílio</option></select></label>
      {form.fulfillment === "delivery" && <label>Endereço de entrega<textarea required minLength={5} maxLength={300} disabled={status === "sending"} value={form.deliveryAddress} onChange={e => setForm({ ...form, deliveryAddress: e.target.value })} /></label>}
      <label>Código promocional (opcional)<input autoCapitalize="characters" maxLength={40} disabled={status === "sending"} value={form.promotionCode} onChange={e => setForm({ ...form, promotionCode: e.target.value.toUpperCase() })} placeholder="Ex.: BEMVINDO10" /></label>
      <label>Observações (opcional)<textarea maxLength={1000} disabled={status === "sending"} value={form.customerNote} onChange={e => setForm({ ...form, customerNote: e.target.value })} /></label>
      {status === "error" && <p className="checkout-error" role="alert">{errorMessage || "Não foi possível registar a encomenda. Verifique a ligação e tente novamente."}</p>}
      <button className="btn btn-primary checkout-start" type="submit" disabled={status === "sending"}>{status === "sending" ? "A registar encomenda…" : `Confirmar pedido · ${money(total, currency)}`}</button>
    </form>}
    {status === "success" && result && <div className="checkout-success" role="status"><span>Pedido registado</span><h3>Referência {result.reference}</h3><p>{result.discountMinor > 0 ? `Desconto aplicado: ${money(result.discountMinor, currency)}.` : "Sem desconto aplicado."}</p><p>Total confirmado pelo sistema: {money(result.totalMinor, currency)}.</p><a className="btn btn-primary" href={result.trackingUrl}>Acompanhar encomenda</a><p className="checkout-footnote">Guarde a referência e a ligação de acompanhamento. Esta versão regista o pedido; o pagamento será tratado conforme os métodos configurados pelo estabelecimento.</p></div>}
  </section>;
}
