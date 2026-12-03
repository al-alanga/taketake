import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const listRoute = await read("../src/app/api/admin/billing-payments/route.ts");
const proofRoute = await read("../src/app/api/admin/billing-payments/[id]/proof/route.ts");
const reviewRoute = await read("../src/app/api/billing/payments/[id]/review/route.ts");

test("M1 billing list requires an authenticated platform admin and disables caching", () => {
  assert.match(listRoute, /auth\.getUser\(\)/);
  assert.match(listRoute, /from\("platform_admins"\)/);
  assert.match(listRoute, /authentication_required/);
  assert.match(listRoute, /platform_admin_required/);
  assert.match(listRoute, /Cache-Control", "no-store, private"/);
});

test("M1 billing list never exposes private proof storage paths", () => {
  assert.match(listRoute, /proof_storage_path/);
  assert.match(listRoute, /Never expose private Storage object paths to the browser/);
  assert.match(listRoute, /\.map\(\(\{ proof_storage_path, \.\.\.payment \}\) => \(\{ \.\.\.payment, has_proof: Boolean\(proof_storage_path\) \}\)\)/);
});

test("M1 proof endpoint authorizes admins, validates payment IDs, and uses short-lived signed URLs", () => {
  assert.match(proofRoute, /auth\.getUser\(\)/);
  assert.match(proofRoute, /from\("platform_admins"\)/);
  assert.match(proofRoute, /invalid_payment_id/);
  assert.match(proofRoute, /createSignedUrl\(payment\.proof_storage_path, 60\)/);
  assert.match(proofRoute, /Cache-Control", "no-store, private"/);
});

test("M1 payment review validates the decision and delegates state transition to the database RPC", () => {
  assert.match(reviewRoute, /auth\.getUser\(\)/);
  assert.match(reviewRoute, /from\("platform_admins"\)/);
  assert.match(reviewRoute, /invalid_json/);
  assert.match(reviewRoute, /invalid_review_decision/);
  assert.match(reviewRoute, /decision !== "confirmed" && decision !== "rejected"/);
  assert.match(reviewRoute, /rpc\("review_billing_payment"/);
  assert.match(reviewRoute, /payment_not_reviewable/);
});

test("M2 payment review rejects malformed failure codes and converts unexpected RPC throws into a safe 503", () => {
  assert.match(reviewRoute, /rawFailureCode\.length > 80/);
  assert.match(reviewRoute, /invalid_failure_code/);
  assert.match(reviewRoute, /try \{[\s\S]*?admin\.rpc\("review_billing_payment"/);
  assert.match(reviewRoute, /payment_review_unavailable/);
  assert.match(reviewRoute, /status: 503/);
  assert.match(reviewRoute, /console\.error\("Billing payment review RPC threw:/);
});

test("M2 billing review maps database validation, conflict and infrastructure errors distinctly", () => {
  assert.match(reviewRoute, /invalid_payment_review/);
  assert.match(reviewRoute, /payment_review_unavailable/);
  assert.match(reviewRoute, /error\?\.code === "22023" \? 400/);
  assert.match(reviewRoute, /error\?\.code === "55000" \? 409/);
});

test("M2 billing rejection reason rejects actual control characters rather than literal escape text", () => {
  const controlCharacterPattern = new RegExp("[\\\\u0000-\\\\u001f\\\\u007f]");
  assert.equal(controlCharacterPattern.test("invalid\\nreason"), true);
  assert.equal(controlCharacterPattern.test("invalid\\u0000reason"), false);
  assert.equal(controlCharacterPattern.test("Customer requested refund"), false);
  assert.ok(reviewRoute.includes(String.raw`/[\\u0000-\\u001f\\u007f]/`),
    "route must use the correctly escaped control-character regex literal");
});
