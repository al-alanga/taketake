import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return NextResponse.json({ error: "Ligação de acompanhamento inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "A consulta de encomendas não está configurada." }, { status: 503 });
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const hash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("get_public_order_status", { p_tracking_token_hash: hash });
  if (error) {
    console.error("Order tracking failed:", error.code);
    return NextResponse.json({ error: "Não foi possível consultar a encomenda." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  if (!Array.isArray(data) || !data[0]) return NextResponse.json({ error: "Encomenda não encontrada. Confirme a ligação privada." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ order: data[0] }, { headers: { "Cache-Control": "no-store" } });
}
