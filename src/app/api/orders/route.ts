import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: Record<string, unknown>, status = 200, extraHeaders: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...extraHeaders } });

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "O checkout ainda não está configurado." }, 503);
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  // Use the right-most valid address: proxies append their observed client address.
  // Never trust x-real-ip, which may be supplied by the caller.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()) ?? [];
  const sourceIp = [...forwarded].reverse().find((candidate) => isIP(candidate) !== 0);
  if (!sourceIp) return json({ error: "Não foi possível validar a origem do pedido. Tente novamente." }, 503);
  const rateKey = createHash("sha256").update("taketake-checkout-v1:").update(sourceIp).digest("hex");
  let allowed: unknown = false;
  let rateError: { code?: string } | null = null;
  try {
    const rateResult = await supabase.rpc("consume_public_rate_limit", {
      p_key_hash: rateKey,
      p_limit: 20,
      p_window_seconds: 60,
    });
    allowed = rateResult.data;
    rateError = rateResult.error;
  } catch (error) {
    console.error("Public checkout rate limit threw:", error instanceof Error ? error.name : "unknown");
    return json({ error: "O checkout está temporariamente indisponível." }, 503);
  }
  if (rateError) {
    console.error("Public checkout rate limit failed:", rateError.code);
    return json({ error: "O checkout está temporariamente indisponível." }, 503);
  }
  if (allowed !== true) return json({ error: "Foram recebidos demasiados pedidos deste acesso. Aguarde um minuto e tente novamente.", retryAfterSeconds: 60 }, 429, { "Retry-After": "60" });

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return json({ error: "O pedido deve ser enviado em formato JSON." }, 415);
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 65536) return json({ error: "O pedido excede o tamanho permitido." }, 413);

  let body: unknown;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 65536) return json({ error: "O pedido excede o tamanho permitido." }, 413);
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Pedido inválido." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Pedido inválido." }, 400);
  const input = body as Record<string, unknown>;
  const slug = text(input.slug, 100);
  const customerName = text(input.customerName, 120);
  const customerPhone = text(input.customerPhone, 40);
  const fulfillment = text(input.fulfillment, 16);
  const deliveryAddress = text(input.deliveryAddress, 300);
  const customerNote = text(input.customerNote, 1000);
  const promotionCode = text(input.promotionCode, 40).toUpperCase();
  if (promotionCode && !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(promotionCode)) return json({ error: "Código promocional inválido." }, 400);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return json({ error: "Loja inválida." }, 400);
  if (customerName.length < 2 || customerPhone.replace(/\s/g, "").length < 7) return json({ error: "Indique o nome e um telefone válido." }, 400);
  if (!["pickup", "delivery"].includes(fulfillment) || (fulfillment === "delivery" && deliveryAddress.length < 5)) return json({ error: "Verifique a modalidade e o endereço de entrega." }, 400);
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) return json({ error: "O carrinho está vazio ou contém demasiados artigos." }, 400);
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return json({ error: "Artigo inválido." }, 400);
    const row = item as Record<string, unknown>;
    const productId = text(row.productId, 36);
    const quantity = row.quantity;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId) || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 99) return json({ error: "Artigo ou quantidade inválida." }, 400);
    quantities.set(productId, (quantities.get(productId) ?? 0) + Number(quantity));
  }
  const items = [...quantities]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
  if (items.some((item) => item.quantity > 99)) return json({ error: "A quantidade de um artigo excede o limite." }, 400);

  // The database RPC is the authoritative, transactional validator for store,
  // catalogue, category, price, promotion and idempotency. Do not run a
  // separate preflight here: a retry after a lost response must still be able
  // to recover the original order even if the catalogue changed meanwhile.
  const idempotencyKey = text(input.idempotencyKey, 36);
  const trackingToken = text(input.trackingToken, 60);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)
    || !/^[A-Za-z0-9_-]{40,60}$/.test(trackingToken)) {
    return json({ error: "Não foi possível identificar este envio. Actualize o formulário e tente novamente." }, 400);
  }
  const trackingHash = createHash("sha256").update(trackingToken).digest("hex");
  // Canonical request fingerprint prevents a reused key from silently returning
  // an old order after the customer edits the cart or checkout details.
  const requestPayloadHash = createHash("sha256").update(JSON.stringify({
    slug,
    customerName,
    customerPhone,
    fulfillment,
    deliveryAddress,
    customerNote,
    promotionCode,
    trackingToken,
    items: [...items].sort((left, right) => left.productId.localeCompare(right.productId)),
  })).digest("hex");
  let data: unknown = null;
  let error: { code?: string; message?: string } | null = null;
  try {
    const orderResult = await supabase.rpc("create_public_order", {
      p_slug: slug,
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_fulfillment: fulfillment,
      p_delivery_address: deliveryAddress,
      p_customer_note: customerNote,
      p_items: items,
      p_tracking_token_hash: trackingHash,
      p_request_key: idempotencyKey,
      p_request_payload_hash: requestPayloadHash,
      p_promotion_code: promotionCode || null,
    });
    data = orderResult.data;
    error = orderResult.error;
  } catch (error) {
    console.error("Public checkout RPC threw:", error instanceof Error ? error.name : "unknown");
    return json({ error: "O checkout está temporariamente indisponível. Tente novamente." }, 503);
  }
  if (error) {
    console.error("Public checkout failed:", error.code);
    // Expected validation/business errors are client errors; unexpected database
    // failures must not be misreported as invalid customer input.
    if (error.code === "22023" && error.message?.startsWith("promotion_")) {
      const promotionMessages: Record<string, string> = {
        promotion_unavailable: "Código promocional inválido, inactivo ou expirado.",
        promotion_minimum_not_met: "O carrinho não atinge o valor mínimo desta promoção.",
        promotion_usage_limit: "Esta promoção já atingiu o limite de utilizações.",
        promotion_customer_limit: "Este telefone já atingiu o limite de utilizações desta promoção.",
        promotion_discount_zero: "Esta promoção não gera desconto para este carrinho.",
      };
      const reason = (error.message ?? "").split(/[ :]/)[0] ?? "";
      return json({ error: promotionMessages[reason] ?? "Não foi possível aplicar a promoção." }, 400);
    }
    if (error.code === "22023" && error.message?.startsWith("idempotency_key_conflict")) {
      return json({ error: "Esta tentativa já foi utilizada com outra identidade. Reinicie o pedido antes de voltar a enviar." }, 409);
    }
    if (error.code && ["22023", "22003"].includes(error.code)) {
      return json({ error: "Verifique os dados da encomenda e as quantidades." }, 400);
    }
    if (error.code === "P0002") {
      return json({ error: "A loja ou um dos artigos já não está disponível." }, 404);
    }
    return json({ error: "O checkout está temporariamente indisponível. Tente novamente." }, 503);
  }
  if (!Array.isArray(data) || !data[0]) {
    console.error("Public checkout returned no order");
    return json({ error: "O checkout está temporariamente indisponível. Tente novamente." }, 503);
  }
  const candidate = data[0] as Record<string, unknown>;
  if (
    typeof candidate.order_id !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate.order_id)
    || typeof candidate.public_reference !== "string"
    || candidate.public_reference.length < 1
    || candidate.public_reference.length > 80
    || !Number.isSafeInteger(candidate.total_minor)
    || Number(candidate.total_minor) < 0
    || !Number.isSafeInteger(candidate.discount_minor)
    || Number(candidate.discount_minor) < 0
    || Number(candidate.discount_minor) > Number(candidate.total_minor)
  ) {
    console.error("Public checkout RPC returned an invalid order payload");
    return json({ error: "O checkout está temporariamente indisponível. Tente novamente." }, 503);
  }
  return json({
    ok: true,
    reference: candidate.public_reference,
    totalMinor: Number(candidate.total_minor),
    discountMinor: Number(candidate.discount_minor),
    trackingToken,
    trackingUrl: `/loja/${slug}/acompanhar#token=${encodeURIComponent(trackingToken)}`,
  }, 201);
}
