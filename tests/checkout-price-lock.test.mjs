import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("checkout locks product rows before calculating totals and writing order-item snapshots", async () => {
  const source = await read("../supabase/migrations/20261129194500_checkout_price_lock.sql");
  const functionStart = source.indexOf("create or replace function public.create_public_order(");
  const functionEnd = source.indexOf("\n$$;", functionStart);
  assert.ok(functionStart >= 0 && functionEnd > functionStart, "canonical checkout function must be present");
  const fn = source.slice(functionStart, functionEnd);
  const firstProductRead = fn.indexOf("select * into v_product");
  const rowLock = fn.indexOf("for update;", firstProductRead);
  const subtotal = fn.indexOf("v_subtotal := v_subtotal +");
  const orderInsert = fn.indexOf("insert into public.orders");
  const itemInsert = fn.indexOf("insert into public.order_items");
  assert.ok(firstProductRead >= 0 && rowLock > firstProductRead, "published product rows must be locked");
  assert.ok(subtotal > rowLock, "price calculation must happen after acquiring the row lock");
  assert.ok(orderInsert > subtotal && itemInsert > orderInsert, "order and item snapshots must follow validation");
  assert.match(source, /revoke all on function public\.create_public_order[\s\S]*from public, anon, authenticated/i);
  assert.match(source, /grant execute on function public\.create_public_order[\s\S]*to service_role/i);
});
