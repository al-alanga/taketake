import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ORDER_STATUSES } from "@/lib/order-workflow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(body: Record<string, unknown>, status: number, extraHeaders: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", ...extraHeaders } });
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return response({ error: "O pedido deve ser enviado em formato JSON." }, 415);
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 4096) return response({ error: "O pedido excede o tamanho permitido." }, 413);

  let body: unknown;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 4096) return response({ error: "O pedido excede o tamanho permitido." }, 413);
    body = JSON.parse(rawBody);
  } catch {
    return response({ error: "Pedido inválido." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Pedido inválido." }, 400);
  const token = (body as Record<string, unknown>).token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return response({ error: "Ligação de acompanhamento inválida." }, 400);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return response({ error: "A consulta de encomendas não está configurada." }, 503);

  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()) ?? [];
  const sourceIp = [...forwarded].reverse().find((candidate) => isIP(candidate) !== 0);
  if (!sourceIp) return response({ error: "Não foi possível validar a origem da consulta." }, 503);
  const clientKey = createHash("sha256").update("taketake-track-v1:").update(sourceIp).digest("hex");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  let allowed: unknown = false;
  let rateError: { code?: string } | null = null;
  try {
    const rateResult = await supabase.rpc("consume_public_rate_limit", {
      p_key_hash: clientKey,
      p_limit: 30,
      p_window_seconds: 60,
    });
    allowed = rateResult.data;
    rateError = rateResult.error;
  } catch (error) {
    console.error("Order tracking rate limit threw:", error instanceof Error ? error.name : "unknown");
    return response({ error: "A consulta está temporariamente indisponível." }, 503);
  }
  if (rateError) {
    console.error("Order tracking rate limit failed:", rateError.code);
    return response({ error: "A consulta está temporariamente indisponível." }, 503);
  }
  if (allowed !== true) return response({ error: "Demasiadas consultas. Aguarde um minuto e tente novamente.", retryAfterSeconds: 60 }, 429, { "Retry-After": "60" });

  const hash = createHash("sha256").update(token).digest("hex");
  let data: unknown = null;
  let error: { code?: string } | null = null;
  try {
    const statusResult = await supabase.rpc("get_public_order_status", { p_tracking_token_hash: hash });
    data = statusResult.data;
    error = statusResult.error;
  } catch (error) {
    console.error("Order tracking RPC threw:", error instanceof Error ? error.name : "unknown");
    return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
  }
  if (error) {
    console.error("Order tracking failed:", error.code);
    return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
  }
  if (!Array.isArray(data) || !data[0]) return response({ error: "Encomenda não encontrada. Confirme a ligação privada." }, 404);

  // Treat the RPC response as an external boundary: only expose the public
  // tracking contract, even if the database function later gains new columns.
  const row = data[0] as Record<string, unknown>;
  const allowedStatuses = new Set<string>(ORDER_STATUSES);
  const allowedFulfillment = new Set(["pickup", "delivery"]);
  if (
    typeof row.public_reference !== "string"
    || row.public_reference.length < 1
    || row.public_reference.length > 80
    || typeof row.status !== "string"
    || !allowedStatuses.has(row.status)
    || typeof row.fulfillment !== "string"
    || !allowedFulfillment.has(row.fulfillment)
    || !Number.isSafeInteger(row.total_minor)
    || Number(row.total_minor) < 0
    || typeof row.currency !== "string"
    || !/^[A-Z]{3}$/.test(row.currency)
    || typeof row.created_at !== "string"
    || !Number.isFinite(Date.parse(row.created_at))
    || typeof row.updated_at !== "string"
    || !Number.isFinite(Date.parse(row.updated_at))
    || !Array.isArray(row.items)
    || row.items.length > 50
  ) {
    console.error("Order tracking RPC returned an invalid public payload");
    return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
  }

  const items: { name: string; quantity: number; lineTotalMinor: number }[] = [];
  for (const candidate of row.items) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
    }
    const item = candidate as Record<string, unknown>;
    if (
      typeof item.name !== "string"
      || item.name.length < 1
      || item.name.length > 200
      || !Number.isSafeInteger(item.quantity)
      || Number(item.quantity) < 1
      || !Number.isSafeInteger(item.lineTotalMinor)
      || Number(item.lineTotalMinor) < 0
    ) {
      return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
    }
    items.push({
      name: item.name.slice(0, 200),
      quantity: Number(item.quantity),
      lineTotalMinor: Number(item.lineTotalMinor),
    });
  }

  return response({
    order: {
      public_reference: row.public_reference,
      status: row.status,
      fulfillment: row.fulfillment,
      total_minor: Number(row.total_minor),
      currency: row.currency,
      created_at: row.created_at,
      updated_at: row.updated_at,
      items,
    },
  }, 200);
}
