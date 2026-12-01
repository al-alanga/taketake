import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("order status changes stay behind the guarded RPC and tenant scope", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  const workflow = await read("../src/lib/order-workflow.ts");
  assert.match(source, /supabase\.rpc\("transition_order_status"/);
  assert.match(source, /p_tenant_id:\s*membership\.tenant_id/);
  assert.match(source, /canKitchenTransition\(nextStatus\)/);
  assert.match(workflow, /KITCHEN_TARGET_STATUSES = \["preparing", "ready"\]/);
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
  const workflow = await read("../src/lib/order-workflow.ts");
  assert.match(source, /\.eq\("tenant_id",\s*membership\.tenant_id\)/);
  assert.match(source, /KITCHEN_ACTIVE_STATUSES/);
  assert.match(source, /\.in\("status",\s*\[\.\.\.KITCHEN_ACTIVE_STATUSES\]\)/);
  assert.match(source, /\.range\(\(currentPage-1\)\*pageSize,page\*pageSize-1\)/);
  assert.match(workflow, /KITCHEN_ACTIVE_STATUSES = \["accepted", "preparing", "ready"\]/);
});

test("kitchen query errors are not rendered as an empty queue", async () => {
  const source = await read("../src/app/cozinha/page.tsx");
  assert.match(source, /error:ordersError/);
  assert.match(source, /kitchenUnavailable=Boolean\(countError\|\|ordersError\)/);
  assert.match(source, /kitchenUnavailable \?/);
  assert.match(source, /Não foi possível carregar a cozinha/);
  assert.match(source, /Não interprete esta lista como vazia/);
});

test("team invitation validates role, tenant and email before privileged operations", async () => {
  const source = await read("../src/app/admin/actions.ts");
  const teamAction = source.slice(source.indexOf("export async function inviteTeamMemberAction"));
  assert.match(teamAction, /!\["owner", "manager", "staff", "kitchen"\]\.includes\(role\)/);
  assert.match(teamAction, /!uuidPattern\.test\(tenantId\)/);
  assert.match(teamAction, /!\/\^\[\^\\s@\]\+@\[\^\\s@\]\+\\\.\[\^\\s@\]\+\$\//);
  assert.ok(
    teamAction.indexOf("const { data: tenant") < teamAction.indexOf("inviteUserByEmail"),
    "tenant must be verified before sending an invitation",
  );
  assert.ok(
    teamAction.indexOf("await requirePlatformAdmin()") < teamAction.indexOf("inviteUserByEmail"),
    "platform admin identity must be verified before privileged invitation",
  );
});

test("new client onboarding compensates for a failed tenant creation after inviting", async () => {
  const source = await read("../src/app/admin/actions.ts");
  const createAction = source.slice(source.indexOf("export async function createTenantAction"), source.indexOf("export async function inviteTeamMemberAction"));
  assert.match(createAction, /if \(invitationSent && ownerId\)[\s\S]*?auth\.admin\.deleteUser\(ownerId\)/);
  assert.match(createAction, /slugConflict[\s\S]*?inviteUserByEmail/);
});

test("catalog inputs reject unsafe image URLs and scope every mutation to the tenant", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.ok(source.includes("function isSafeImageUrl(value: string)"));
  assert.ok(source.includes("price > 10000000"));
  assert.match(source, /\.eq\("id", productId\)\s*\.eq\("tenant_id", tenantId\)/);
  assert.match(source, /\.eq\("id", categoryId\)\s*\.eq\("tenant_id", tenantId\)/);
  assert.ok(source.includes('["draft", "published", "archived"].includes(status)'));
});
test("platform invitations never expose service-role key to public client variables", async () => {
  const source = await read("../src/app/admin/actions.ts");
  assert.match(source, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(source, /process\.env\.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(source, /auth\.admin\.inviteUserByEmail/);
  assert.match(source, /from\("memberships"\)\.upsert/);
});

test("application and database enforce the same guarded order state machine", async () => {
  const workflow = await read("../src/lib/order-workflow.ts");
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  for (const [from, to] of [
    ["received", "accepted"], ["received", "cancelled"], ["accepted", "preparing"],
    ["accepted", "cancelled"], ["preparing", "ready"], ["preparing", "cancelled"],
    ["ready", "completed"], ["ready", "cancelled"],
  ]) {
    assert.ok(workflow.includes(from + ": ["), "missing source state " + from);
    assert.ok(workflow.includes('"' + to + '"'), "missing target state " + to);
    assert.ok(migration.includes("v_current_status = '" + from + "'::public.order_status") && migration.includes("'" + to + "'::public.order_status"), "missing DB transition " + from + " -> " + to);
  }
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(migration, /grant execute on function public\.transition_order_status\(uuid, uuid, text\) to authenticated/i);
  assert.match(migration, /where id = p_order_id and tenant_id = p_tenant_id and status = v_current_status/i);
  const lifecycle = await read("../supabase/migrations/20261130165000_enforce_tenant_lifecycle_on_order_transition.sql");
  assert.match(lifecycle, /revoke update on table public\.orders from public, anon, authenticated/i);
});

test("kitchen role cannot cancel orders or perform lifecycle transitions outside preparation", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  const workflow = await read("../src/lib/order-workflow.ts");
  const guard = source.indexOf('membership.role === "kitchen" && !canKitchenTransition(nextStatus)');
  const rpc = source.indexOf('supabase.rpc("transition_order_status"');
  assert.ok(guard >= 0 && rpc > guard);
  assert.match(workflow, /KITCHEN_TARGET_STATUSES = \["preparing", "ready"\]/);
  assert.match(source.slice(guard, rpc), /erro=permissao/);
});

test("order updates reject malformed identifiers and invalid target states before calling the RPC", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  const action = source.slice(source.indexOf("export async function updateOrderStatus"));
  const idGuard = action.indexOf("test(orderId)");
  const statusGuard = action.indexOf("includes(nextStatus)");
  const rpc = action.indexOf('supabase.rpc("transition_order_status"');
  assert.ok(idGuard >= 0 && statusGuard > idGuard && rpc > statusGuard);
  assert.match(action.slice(idGuard, statusGuard), /erro=dados/);
  assert.match(action.slice(statusGuard, rpc), /ORDER_STATUSES/);
  assert.match(action.slice(statusGuard, rpc), /erro=transicao/);
});

test("failed or rejected order transition RPC never reports success", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  assert.match(source, /if \(transitionError\) redirect/);
  assert.match(source, /if \(changed !== true\) redirect/);
  assert.ok(source.indexOf("if (transitionError)") < source.indexOf("if (changed !== true)"));
  assert.ok(source.indexOf("if (changed !== true)") < source.indexOf("revalidatePath"));
});

test("merchant workspace keeps daily operations discoverable without duplicating catalog management", async () => {
  const source = await read("../src/app/painel/page.tsx");
  assert.match(source, /Acompanhe as encomendas, coordene a cozinha, actualize o menu/);
  assert.ok(source.includes('href={`/painel/encomendas?tenant=${membership.tenant_id}`}'));
  assert.ok(source.includes('href={`/cozinha?tenant=${membership.tenant_id}`}'));
  assert.ok(source.includes('href={`/painel/catalogo?tenant=${membership.tenant_id}`}'));
  assert.doesNotMatch(source, /<h3>Gestão do catálogo<\/h3>/);
});

test("kitchen and orders query failures expose an explicit recovery action", async () => {
  const kitchen = await read("../src/app/cozinha/page.tsx");
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(kitchen, /Tentar novamente/);
  assert.match(kitchen, /href=\{["/]cozinha\?tenant=\+membership\.tenant_id/);
  assert.match(orders, /const retryHref=/);
  assert.match(orders, /href=\{retryHref\}/);
});

test("operational screens provide manual refresh and retain automatic refresh", async () => {
  const source = await read("../src/app/cozinha/operations-refresh.tsx");
  assert.match(source, /window\.setInterval/);
  assert.match(source, /router\.refresh\(\)/);
  assert.match(source, /onClick=\{refresh\}/);
  assert.match(source, /disabled=\{isRefreshing\}/);
  assert.match(source, /Actualização automática a cada/);
  assert.match(source, /visibilitychange/);
  assert.match(source, /clearInterval/);
});

test("merchant orders screen filters active, completed, cancelled and all orders", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  for (const filter of ["activas", "todas", "concluidas", "canceladas"]) {
    assert.ok(source.includes(`id:"${filter}"`), `missing ${filter} order filter`);
  }
  assert.match(source, /visibleOrders=\(orders\?\?\[\]\)\.filter/);
  assert.match(source, /aria-label="Filtrar encomendas"/);
  assert.match(source, /Nenhuma encomenda encontrada/);
});

test("merchant can search orders by reference, customer name or phone within the selected status filter", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(source, /name="q"/);
  assert.match(source, /name="estado" value=\{filter\}/);
  assert.match(source, /o\.public_reference,o\.customer_name,o\.customer_phone/);
  assert.match(source, /Altere a pesquisa ou limpe o termo/);
});

test("merchant order status badges have distinct visual states", async () => {
  const source = await read("../src/app/globals.css");
  for (const status of ["received", "accepted", "preparing", "ready", "completed", "cancelled"]) {
    assert.match(source, new RegExp(`\\.status-${status}\\{`), `missing visual status for ${status}`);
  }
});

test("merchant order history paginates beyond 100 records without hiding older orders", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(source, /count:"exact"/);
  assert.match(source, /\.range\(\(page-1\)\*100,page\*100-1\)/);
  assert.match(source, /totalPages/);
  assert.match(source, /order-pagination/);
  assert.match(source, /Página \{page\} de \{totalPages\}/);
});

test("changing order status filters preserves the current search term", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(source, /const filterHref=\(id:string\)=>/);
  assert.match(source, /if \(searchTerm\) next\.set\("q",searchTerm\)/);
  assert.match(source, /next\.toString\(\)/);
});

test("kitchen operation feedback is announced to assistive technology", async () => {
  const source = await read("../src/app/cozinha/page.tsx");
  assert.match(source, /operations-alert" role="alert"/);
  assert.match(source, /operations-success" role="status"/);
});

test("order filters and operation controls expose visible keyboard focus", async () => {
  const source = await read("../src/app/globals.css");
  assert.match(source, /\.order-filters a:focus-visible/);
  assert.match(source, /\.operations-actions \.btn:focus-visible/);
  assert.match(source, /outline:3px solid/);
});

test("kitchen queue paginates active orders and discloses the active count", async () => {
  const source = await read("../src/app/cozinha/page.tsx");
  assert.match(source, /count:"exact"/);
  assert.match(source, /pageSize=50/);
  assert.match(source, /\.range\(\(currentPage-1\)\*pageSize,page\*pageSize-1\)/);
  assert.match(source, /Página \{currentPage\} de \{totalPages\}/);
  assert.match(source, /encomendas activas/);
});

test("merchant order screen defaults invalid status filters safely and tolerates missing item relations", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(source, /const requestedFilter=params\.estado\?\?"activas"/);
  assert.match(source, /includes\(requestedFilter\)\?requestedFilter:"activas"/);
  assert.match(source, /o\.order_items\?\?\[\]/);
});

test("order status action rejects malformed UUIDs before authorization or database calls", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  assert.match(source, /\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-8\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}/i);
  const action = source.slice(source.indexOf("export async function updateOrderStatus"));
  assert.ok(action.indexOf("if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8]") < action.indexOf("authorizedTenant("));
});


test("kitchen screen tolerates missing order-item relations without crashing", async () => {
  const source = await read("../src/app/cozinha/page.tsx");
  assert.match(source, /\(\(o\.order_items\?\?\[\]\) as \{product_name_snapshot:string;quantity:number\}\[\]\)\.map/);
});

test("catalog page distinguishes failed category and product queries from an empty catalog", async () => {
  const source = await read("../src/app/painel/catalogo/page.tsx");
  assert.match(source, /const categoriesError = categoryResult\.error/);
  assert.match(source, /const productsError = productResult\.error/);
  assert.match(source, /categoriesError \|\| productsError/);
  assert.match(source, /Não foi possível carregar todo o catálogo/);
  assert.match(source, /Os dados não foram alterados/);
  assert.ok(source.includes('href={`/painel/catalogo?tenant=${membership.tenant_id}`}>Tentar novamente'));
});

test("orders page explains invalid input, permission and concurrent transition failures separately", async () => {
  const source = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(source, /Os dados enviados são inválidos/);
  assert.match(source, /O seu perfil não tem autorização/);
  assert.match(source, /A transição de estado solicitada não é permitida/);
  assert.match(source, /A encomenda pode ter sido alterada por outro utilizador/);
});

test("catalog validation rejects control characters, malformed monetary precision and credentialed image URLs", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.match(source, /function isSafeImageUrl\(value: string\)/);
  assert.match(source, /url\.protocol === "https:"[\s\S]*?!url\.username[\s\S]*?!url\.password/);
  assert.ok(source.includes("priceText") && source.includes("Number.isFinite(price)"));
  assert.ok(source.includes("u0000") && source.includes("u001f") && source.includes("u007f"));
  assert.match(source, /!isSafeImageUrl\(imageUrl\)/);
});

test("catalog validation rejects unsafe image credentials, malformed prices and control characters", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.match(source, /function isSafeImageUrl\(value: string\)/);
  assert.match(source, /url\.protocol === "https:"[\s\S]*?!url\.username[\s\S]*?!url\.password/);
  assert.match(source, /!isSafeImageUrl\(imageUrl\)/);
  assert.ok(source.includes("priceText") && source.includes("Number.isFinite(price)"));
  assert.ok(source.includes("u0000") && source.includes("u001f") && source.includes("u007f"));
});

test("catalog page centralizes loading failures and prevents partial management", async () => {
  const source = await read("../src/app/painel/catalogo/page.tsx");
  assert.match(source, /const loadFailed = Boolean\(categoriesError \|\| productsError\)/);
  assert.match(source, /loadFailed \?/);
  assert.match(source, /Os dados não foram alterados/);
});

test("catalog prices accept one or two decimal places and reject malformed precision", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.match(source, /\(\?:\\\.\\d\{1,2\}\)/);
  assert.match(source, /price > 10000000/);
});

test("catalog manager mutations require the explicitly selected operational tenant", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.ok(source.includes('.in("role", ["owner", "manager"])'));
  assert.ok(source.includes('const selected = membership.find((candidate) => candidate.tenant_id === requestedTenantId)'));
  assert.ok(source.includes('isTenantOperational(membership.tenant_id)'));
  assert.ok(source.includes('return { supabase, tenantId: membership.tenant_id as string }'));
});


test("order and kitchen workspaces select an operational membership instead of blindly taking the first", async () => {
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  const kitchen = await read("../src/app/cozinha/page.tsx");
  const action = await read("../src/app/painel/encomendas/actions.ts");
  assert.match(orders, /eligibleMemberships\\.find\\(\\(m\\)=>m\\.tenant_id===requestedTenant\\)/);
  assert.match(kitchen, /eligibleMemberships\\.find\\(m=>m\\.tenant_id===requestedTenant\\)/);
  assert.match(action, /const eligible = memberships\.filter/);
  assert.match(action, /const membership = eligible\[0\]/);
  assert.match(action, /isTenantOperational\(membership\.tenant_id\)/);
});

test("product price validation accepts decimal precision with a literal decimal point", async () => {
  const source = await read("../src/app/painel/catalogo/actions.ts");
  assert.ok(source.includes('/^(?:\\d+)(?:\\.\\d{1,2})?$/'));
});


test("order mutations are bound to the exact tenant selected by the operational workspace", async () => {
  const action = await read("../src/app/painel/encomendas/actions.ts");
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  const kitchen = await read("../src/app/cozinha/page.tsx");
  assert.match(action, /const tenantId = String\(formData\.get\("tenantId"\) \?\? ""\)/);
  assert.match(action, /authorizedTenant\(\["owner", "manager", "staff", "kitchen"\], tenantId\)/);
  assert.match(action, /row\.tenant_id === requestedTenantId && allowedRoles\.includes\(row\.role\)/);
  assert.match(action, /if \(!\(await isTenantOperational\(membership\.tenant_id\)\)\)/);
  assert.match(orders, /name="tenantId" value=\{membership\.tenant_id\}/);
  assert.match(kitchen, /name="tenantId" value=\{membership\.tenant_id\}/);
  assert.doesNotMatch(action, /for \(const membership of eligible\)/);
});


test("multi-tenant order and kitchen workspaces preserve an explicitly selected tenant", async () => {
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  const kitchen = await read("../src/app/cozinha/page.tsx");
  const action = await read("../src/app/painel/encomendas/actions.ts");
  assert.match(orders, /tenant\?:string/);
  assert.match(orders, /eligibleMemberships\.find\(\(m\)=>m\.tenant_id===requestedTenant\)/);
  assert.match(kitchen, /tenant\?:string/);
  assert.match(kitchen, /eligibleMemberships\.find\(m=>m\.tenant_id===requestedTenant\)/);
  assert.match(action, /tenant=\$\{membership\.tenant_id\}&actualizada=1/);
});


test("order filters, search, retry and kitchen navigation preserve the selected tenant", async () => {
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  const kitchen = await read("../src/app/cozinha/page.tsx");
  assert.match(orders, /name="tenant" value=\{membership\.tenant_id\}/);
  assert.match(orders, /\?tenant=\$\{membership\.tenant_id\}.*estado=/);
  assert.match(orders, /href=\{\x60\/cozinha\?tenant=\$\{membership\.tenant_id\}\x60\}/);
  assert.match(kitchen, /href=\{\x60\/painel\/encomendas\?tenant=\$\{membership\.tenant_id\}\x60\}/);
  assert.match(kitchen, /href=\{\x60\/cozinha\?tenant=\$\{membership\.tenant_id\}\x60\}/);
});


test("order transition errors preserve tenant context and return to the correct operational surface", async () => {
  const action = await read("../src/app/painel/encomendas/actions.ts");
  const orders = await read("../src/app/painel/encomendas/page.tsx");
  assert.match(action, /erro=transicao/);
  assert.match(action, /erro=actualizar/);
  assert.match(action, /membership.role === "kitchen" \?/);
  assert.match(action, /encodeURIComponent\(requestedTenantId\).*erro=permissao/);
  assert.match(orders, /encodeURIComponent\(requestedTenant\).*erro=permissao/);
});


test("database transition RPC independently restricts order mutations to operational roles", async () => {
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  assert.match(migration, /v_role is null or v_role not in \([\s\S]*?owner[\s\S]*?manager[\s\S]*?staff[\s\S]*?kitchen/);
  assert.match(migration, /v_role = .kitchen.[\s\S]*?v_next_status not in/);
  assert.match(migration, /for update/);
  assert.match(migration, /where id = p_order_id and tenant_id = p_tenant_id and status = v_current_status/);
  assert.match(migration, /return v_rows = 1/);
});


test("database transition RPC rejects mutations for suspended or inactive tenants", async () => {
  const migration = await read("../supabase/migrations/20261130165000_enforce_tenant_lifecycle_on_order_transition.sql");
  assert.match(migration, /from public\.tenants t[\s\S]*?where t\.id = p_tenant_id/);
  assert.match(migration, /v_tenant_status is null or v_tenant_status not in \('trial', 'active'\)/);
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/);
  assert.match(migration, /where id = p_order_id and tenant_id = p_tenant_id and status = v_current_status/);
  assert.match(migration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/);
});
