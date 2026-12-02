import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync("supabase/migrations/20261129060000_b6_tenant_analytics.sql", "utf8");
const page = readFileSync("src/app/painel/analytics/page.tsx", "utf8");
const workspace = readFileSync("src/app/painel/page.tsx", "utf8");

test("B6 analytics RPC is server-side and restricts execution to authenticated members", () => {
  assert.match(migration, /create or replace function public\.get_tenant_analytics\s*\(/i);
  assert.match(migration, /security definer\s+set search_path = ''/i);
  assert.match(migration, /m\.tenant_id = p_tenant_id[\s\S]*m\.user_id = auth\.uid\(\)[\s\S]*m\.role in \('owner'::public\.member_role, 'manager'::public\.member_role\)/i);
  assert.match(migration, /revoke all on function public\.get_tenant_analytics\(uuid, date, date\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.get_tenant_analytics\(uuid, date, date\) to authenticated, service_role/i);
});

test("B6 analytics limits query window and scopes all aggregates to the tenant", () => {
  assert.match(migration, /p_to < p_from or \(p_to - p_from\) > 365/i);
  assert.match(migration, /where o\.tenant_id = p_tenant_id/i);
  assert.match(migration, /where oi\.tenant_id = p_tenant_id/i);
  assert.match(migration, /where pr\.tenant_id = p_tenant_id/i);
  assert.match(migration, /where l\.tenant_id = p_tenant_id/i);
  assert.match(migration, /at time zone 'Africa\/Maputo'/i);
  assert.match(migration, /'gross_minor'/i);
  assert.match(migration, /'discount_minor'/i);
  assert.match(migration, /'net_minor'/i);
  assert.match(migration, /'points_reversed'/i);
  assert.match(migration, /create index if not exists orders_tenant_created_at_analytics_idx[\s\S]*on public\.orders \(tenant_id, created_at desc\)/i);
  assert.match(migration, /create index if not exists loyalty_ledger_tenant_created_at_analytics_idx[\s\S]*on public\.loyalty_points_ledger \(tenant_id, created_at desc\)/i);
  assert.match(migration, /create index if not exists orders_tenant_customer_idx[\s\S]*on public\.orders \(tenant_id, customer_id\)/i);
  assert.match(migration, /create index if not exists orders_tenant_promotion_idx[\s\S]*on public\.orders \(tenant_id, promotion_id\)/i);
  assert.match(migration, /create index if not exists promotions_created_by_idx[\s\S]*on public\.promotions \(created_by\)/i);
});

test("B6 merchant analytics UI calls the protected RPC and contains useful empty/error states", () => {
  assert.match(page, /auth\.getUser\(\)/);
  assert.match(page, /supabase\.rpc\("get_tenant_analytics"/);
  assert.match(page, /\/acesso\?next=\/painel\/analytics/);
  assert.match(page, /Não foi possível carregar as métricas/);
  assert.match(page, /Ainda não há vendas concluídas neste período/);
  assert.match(page, /Máximo de 366 dias por consulta/);
  assert.match(page, /const percentChange = \(current: number, previous: number\)/);
  assert.match(page, /Novo período com actividade/);
  assert.match(page, /período imediatamente anterior, de igual duração/);
  assert.match(page, /parsed\.toISOString\(\)\.slice\(0, 10\) === value/);
  assert.match(page, /function isAnalyticsPayload\(value: unknown\): value is Analytics/);
  assert.match(page, /isSummary\(value\.summary\)/);
  assert.match(page, /dailyValid && productsValid && promotionsValid && loyaltyValid/);
  assert.match(page, /Tenant analytics RPC returned an invalid payload/);
  assert.match(workspace, /\/painel\/analytics/);
});
