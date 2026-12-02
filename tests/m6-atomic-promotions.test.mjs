import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128231000_m6_atomic_checkout_promotions.sql", import.meta.url), "utf8");
const api = readFileSync(new URL("../src/app/api/orders/route.ts", import.meta.url), "utf8");
const checkout = readFileSync(new URL("../src/app/loja/[slug]/storefront-checkout.tsx", import.meta.url), "utf8");

test("M6 compatibility RPC uses valid PostgreSQL dollar quoting", () => {
  assert.match(migration, /language sql\s+security definer\s+set search_path = ''\s+as \$\$[\s\S]*?\) result;\s+\$\$;/i);
  assert.doesNotMatch(migration, /\bas \$\s*select result\.order_id/i);
});

test("M6 checkout rejects SQL NULL and JSON null instead of creating an empty order", () => {
  assert.match(migration, /p_items is null[\s\S]*?jsonb_typeof\(p_items\) is distinct from 'array'/i);
  assert.match(migration, /p_fulfillment is null[\s\S]*?p_fulfillment not in \('pickup', 'delivery'\)/i);
  assert.match(migration, /p_tracking_token_hash is null[\s\S]*?length\(p_tracking_token_hash\) <> 64/i);
  assert.match(migration, /jsonb_array_length\(p_items\) < 1/i);
});

test("M6 applies promotion validity, limits and discount calculation inside atomic checkout", () => {
  assert.match(migration, /for update[\s\S]*promotion_unavailable/i);
  assert.match(migration, /v_subtotal < v_promotion\.minimum_subtotal_minor/i);
  assert.match(migration, /v_promotion\.usage_count >= v_promotion\.usage_limit/i);
  assert.match(migration, /v_existing_uses >= v_promotion\.per_customer_limit/i);
  assert.match(migration, /floor\(\(v_subtotal::numeric \* v_promotion\.discount_value\) \/ 100\)::integer/i);
  assert.match(migration, /least\(v_subtotal, v_promotion\.discount_value\)/i);
  assert.match(migration, /promotion_discount_zero/i);
  assert.match(migration, /insert into public\.promotion_redemptions/i);
  assert.match(migration, /usage_count = usage_count \+ 1/i);
  assert.match(migration, /revoke all on function public\.create_public_order[\s\S]*from public, anon, authenticated/i);
});

test("M6 checkout passes a validated promotion code and returns server-calculated discount", () => {
  assert.match(api, /promotionCode = text\(input\.promotionCode, 40\)\.toUpperCase\(\)/);
  assert.match(api, /p_promotion_code: promotionCode \|\| null/);
  assert.match(api, /discountMinor: Number\(candidate\.discount_minor\)/);
  assert.match(api, /promotion_customer_limit/);
  assert.match(checkout, /Código promocional/);
  assert.match(checkout, /discountMinor: Number\(data\.discountMinor \?\? 0\)/);
  assert.match(checkout, /Desconto aplicado/);
});
