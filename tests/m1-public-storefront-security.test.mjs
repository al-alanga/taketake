import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261130143000_hide_non_production_storefronts.sql", import.meta.url), "utf8");
const storefront = await readFile(new URL("../src/app/loja/[slug]/page.tsx", import.meta.url), "utf8");

test("M1 public storefront RLS excludes tenants explicitly marked non-production", () => {
  assert.match(migration, /create policy tenants_public_storefront_select[\s\S]*?brand->>'non_production'\) is distinct from 'true'/);
});

test("M1 public storefront RLS excludes categories and products owned by non-production tenants", () => {
  const categoryPolicy = migration.slice(migration.indexOf("create policy categories_public_storefront_select"), migration.indexOf("drop policy if exists products_public_storefront_select"));
  const productPolicy = migration.slice(migration.indexOf("create policy products_public_storefront_select"));
  assert.match(categoryPolicy, /t\.status in \('trial', 'active'\)/);
  assert.match(categoryPolicy, /t\.brand->>'non_production'\) is distinct from 'true'/);
  assert.match(productPolicy, /status = 'published'/);
  assert.match(productPolicy, /t\.brand->>'non_production'\) is distinct from 'true'/);
});

test("M1 storefront page continues to require an eligible tenant before loading catalogue data", () => {
  assert.match(storefront, /\.in\("status", \["trial", "active"\]\)/);
  assert.match(storefront, /if \(error\) \{/);
  assert.match(storefront, /if \(!tenant\) notFound\(\)/);
});
