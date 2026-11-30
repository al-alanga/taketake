import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [middleware, signIn] = await Promise.all([
  read("../middleware.ts"),
  read("../src/app/acesso/actions.ts"),
]);

test("M1 middleware refreshes Supabase sessions and persists refreshed cookies", () => {
  assert.match(middleware, /createServerClient\(url, key/);
  assert.match(middleware, /request\.cookies\.getAll\(\)/);
  assert.match(middleware, /request\.cookies\.set\(name, value\)/);
  assert.match(middleware, /response\.cookies\.set\(name, value, options\)/);
  assert.match(middleware, /await supabase\.auth\.getUser\(\)/);
});

test("M1 middleware matcher skips Next static assets and common image assets", () => {
  assert.match(middleware, /matcher:/);
  assert.match(middleware, /_next\/static\|_next\/image/);
  assert.match(middleware, /svg\|png\|jpg\|jpeg\|gif\|webp/);
});

test("M1 middleware remains build-safe when public Supabase configuration is absent", () => {
  assert.match(middleware, /if \(!url \|\| !key\) return NextResponse\.next\(\{ request \}\)/);
});

test("M1 login rejects empty credentials and normalizes email before authentication", () => {
  assert.match(signIn, /String\(formData\.get\("email"\) \?\? ""\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(signIn, /if \(!email \|\| !password\) redirect\("\/acesso\?erro=campos"\)/);
  assert.match(signIn, /signInWithPassword\(\{ email, password \}\)/);
  assert.match(signIn, /redirect\("\/acesso\?erro=credenciais"\)/);
});

test("M1 login requires platform-admin membership for admin destinations and signs unauthorized users out", () => {
  assert.match(signIn, /if \(next\.startsWith\("\/admin"\)\)/);
  assert.match(signIn, /from\("platform_admins"\)/);
  assert.match(signIn, /await supabase\.auth\.signOut\(\)/);
  assert.match(signIn, /redirect\("\/admin\/acesso\?erro=sem-permissao"\)/);
  assert.match(signIn, /redirect\("\/acesso\?erro=sem-permissao"\)/);
});

test("M1 login blocks protocol-relative redirects and limits admin login to the admin landing page", () => {
  assert.match(signIn, /path\.startsWith\("\/"\) && !path\.startsWith\("\/\/"\)/);
  assert.match(signIn, /if \(next\.startsWith\("\/admin"\)\)[\s\S]*?redirect\("\/admin"\)/);
  assert.match(signIn, /const \{ data: membership \} = await supabase\.from\("memberships"\)/);
  assert.match(signIn, /redirect\(next\)/);
});
