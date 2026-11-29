import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" } });
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return response({ error: "Ligação de acompanhamento inválida." }, 400);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return response({ error: "A consulta de encomendas não está configurada." }, 503);

  // Use the right-most valid address: proxies append their observed client address.
  // Never trust x-real-ip, which may be supplied by the caller.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()) ?? [];
  const sourceIp = [...forwarded].reverse().find((candidate) => isIP(candidate) !== 0);
  if (!sourceIp) return response({ error: "Não foi possível validar a origem da consulta." }, 503);
  const clientKey = createHash("sha256").update("taketake-track-v1:").update(sourceIp).digest("hex");
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: allowed, error: rateError } = await supabase.rpc("consume_public_rate_limit", {
    p_key_hash: clientKey,
    p_limit: 30,
    p_window_seconds: 60,
  });
  if (rateError) {
    console.error("Order tracking rate limit failed:", rateError.code);
    return response({ error: "A consulta está temporariamente indisponível." }, 503);
  }
  if (allowed !== true) return response({ error: "Demasiadas consultas. Aguarde um minuto e tente novamente." }, 429);

  const hash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("get_public_order_status", { p_tracking_token_hash: hash });
  if (error) {
    console.error("Order tracking failed:", error.code);
    return response({ error: "A consulta está temporariamente indisponível. Tente novamente." }, 503);
  }
  if (!Array.isArray(data) || !data[0]) return response({ error: "Encomenda não encontrada. Confirme a ligação privada." }, 404);
  return response({ order: data[0] }, 200);
}
