import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const json = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Pedido inválido." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Pedido inválido." }, 400);
  }

  const input = body as Record<string, unknown>;
  // Quietly accept honeypot submissions without storing them.
  if (clean(input.website, 200)) return json({ ok: true }, 201);

  const name = clean(input.name, 100);
  const business = clean(input.business, 120);
  const phone = clean(input.phone, 30);
  const email = clean(input.email, 254).toLowerCase();
  const interest = clean(input.interest, 160);
  const selectedPlan = clean(input.selectedPlan, 30);
  const paymentPreference = clean(input.paymentPreference, 40);
  const contractIntent = input.contractIntent === true;
  const consent = input.consent === true;

  if (name.length < 2 || business.length < 2 || phone.replace(/\s/g, "").length < 7 || !consent) {
    return json({ error: "Verifique os campos obrigatórios e o consentimento." }, 400);
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "O endereço de email não é válido." }, 400);
  }
  const allowedInterests = [
    "Quero organizar as encomendas",
    "Quero criar uma loja digital para o meu menu",
    "Quero conhecer os planos e preços",
    "Quero melhorar a divulgação do meu negócio",
    "Quero contratar um plano",
  ];
  if (!allowedInterests.includes(interest)) {
    return json({ error: "Seleccione uma opção válida." }, 400);
  }

  if (!["Commerce", "Growth"].includes(selectedPlan)) return json({ error: "Seleccione um plano válido." }, 400);
  if (!["M-Pesa — API online", "M-Pesa — carteira manual", "e-Mola — carteira manual", "Transferência bancária"].includes(paymentPreference)) return json({ error: "Seleccione uma forma de pagamento válida." }, 400);
  if (contractIntent && interest !== "Quero contratar um plano") return json({ error: "O pedido de contratação é inválido." }, 400);

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
      return json({ error: "O registo de pedidos não está configurado." }, 503);
    }
    const supabase = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()) ?? [];
    const sourceIp = [...forwarded].reverse().find((candidate) => isIP(candidate) !== 0);
    if (!sourceIp) return json({ error: "Não foi possível validar a origem do pedido. Tente novamente." }, 503);
    const rateKey = createHash("sha256").update("tekateka-leads-v1:").update(sourceIp).digest("hex");
    const { data: allowed, error: rateError } = await supabase.rpc("consume_public_rate_limit", {
      p_key_hash: rateKey, p_limit: 5, p_window_seconds: 60,
    });
    if (rateError) {
      console.error("Public lead rate limit failed:", rateError.code);
      return json({ error: "O registo está temporariamente indisponível." }, 503);
    }
    if (allowed !== true) return json({ error: "Recebemos demasiados pedidos deste acesso. Tente novamente dentro de um minuto." }, 429);
    const { error } = await supabase.from("leads").insert({
      name,
      business_name: business,
      phone,
      email: email || null,
      interest,
      selected_plan: selectedPlan,
      payment_preference: paymentPreference,
      contract_intent: contractIntent,
      consent_at: new Date().toISOString(),
      source: "landing",
    });
    if (error) {
      console.error("Lead intake failed:", error.code);
      return json({ error: "Não foi possível registar o pedido." }, 503);
    }
    return json({ ok: true }, 201);
  } catch {
    return json({ error: "O registo de pedidos não está configurado." }, 503);
  }
}
