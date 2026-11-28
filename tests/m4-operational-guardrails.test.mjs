import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("order status changes stay behind the guarded RPC and tenant scope", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  assert.match(source, /supabase\.rpc\("transition_order_status"/);
  assert.match(source, /p_tenant_id:\s*membership\.tenant_id/);
  assert.match(source, /membership\.role === "kitchen"[\s\S]*?\["preparing", "ready"\]/);
  assert.doesNotMatch(source, /from\(["']orders["']\)\.update\(/);
});

test("catalog mutations require owner/manager and attach the authenticated tenant", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.match(source, /\.in\("role",\s*\["owner",\s*"manager"\]\)/);
  assert.match(source, /tenant_id:\s*tenantId/);
  assert.match(source, /\.eq\("tenant_id",\s*tenantId\)/);
  assert.match(source, /price_minor:\s*Math\.round\(price \* 100\)/);
  assert.match(source, /!\["draft", "published"\]\.includes\(status\)/);
});

test("platform tenant provisioning and team invitations require platform-admin identity", async () => {
  const source = await read("../src/app/admin/actions.ts");
  assert.match(source, /async function requirePlatformAdmin\(/);
  assert.match(source, /from\("platform_admins"\)[\s\S]*?\.eq\("user_id", user\.id\)/);
  assert.match(source, /await requirePlatformAdmin\(\)/);
  assert.match(source, /supabase\.rpc\("admin_create_tenant"/);
  assert.match(source, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(source, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
});

test("kitchen queue is limited to active workflow states and the current tenant", async () => {
  const source = await read("../src/app/cozinha/page.tsx");
  assert.match(source, /\.eq\("tenant_id",\s*membership\.tenant_id\)/);
  assert.match(source, /\.in\("status",\s*\["accepted",\s*"preparing",\s*"ready"\]\)/);
  assert.match(source, /limit\(80\)/);
});

test("team invitation validates role, tenant UUID and email before privileged operations", async () => {
  const source = await read("../src/app/admin/actions.ts");
  assert.match(source, /!\["owner", "manager", "staff", "kitchen"\]\.includes\(role\)/);
  assert.match(source, /!uuidPattern\.test\(tenantId\)/);
  assert.match(source, /!\/\^\[\^\\s@\]\+@\[\^\\s@\]\+\\\.\[\^\\s@\]\+\$\//);
  assert.ok(
    source.indexOf("const { data: tenant") < source.indexOf("inviteUserByEmail"),
    "tenant must be verified before sending an invitation",
  );
  assert.ok(
    source.indexOf("await requirePlatformAdmin()") < source.indexOf("inviteUserByEmail"),
    "platform admin identity must be verified before privileged invitation",
  );
});

test("catalog inputs reject unsafe image URLs and scope every mutation to the tenant", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.match(source, /!\/^https:\\/\\//i\.test\(imageUrl\)/);
  assert.match(source, /price > 10000000/);
  assert.match(source, /\.eq\("id",\s*productId\)\.eq\("tenant_id",\s*tenantId\)/);
  assert.match(source, /\.eq\("id",\s*categoryId\)\.eq\("tenant_id",\s*tenantId\)/);
  assert.match(source, /\["draft", "published", "archived"\]\.includes\(status\)/);
});

test("platform invitations never expose service-role key to public client variables", async () => {
  const source = await read("../src/app/admin/actions.ts");
  assert.match(source, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(source, /process\.env\.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(source, /auth\.admin\.inviteUserByEmail/);
  assert.match(source, /from\("memberships"\)\.upsert/);
});
