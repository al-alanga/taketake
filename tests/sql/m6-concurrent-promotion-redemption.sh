#!/usr/bin/env bash
set -euo pipefail

# Runs only after tests/sql/m6-loyalty-transactional.sql has created the disposable
# fixture in the isolated PostgreSQL service. Never target Supabase/production.
psql -v ON_ERROR_STOP=1 <<'SQL'
insert into public.promotions (
  id, tenant_id, code, name, discount_type, discount_value,
  minimum_subtotal_minor, usage_limit, usage_count, per_customer_limit,
  is_active, starts_at, ends_at
) values (
 'dededede-dede-4ded-8ded-dededededede',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'RACE1', 'Concurrent redemption fixture', 'fixed', 500, 0, 1, 0, 1,
 true, now() - interval '1 day', now() + interval '1 day'
);
SQL

checkout() {
  local phone="$1"
  local token="$2"
  psql -v ON_ERROR_STOP=1 -At <<SQL
select order_id from public.create_public_order(
  'tenant-a', 'Concurrent Customer', '$phone', 'pickup', null, '',
  '[{"productId":"abababab-abab-4bab-8bab-abababababab","quantity":1}]'::jsonb,
  '$token', 'RACE1'
);
SQL
}

set +e
checkout '+258 84 555 0101' "$(printf 'a%.0s' {1..64})" > /tmp/m6-race-a.log 2>&1 &
pid_a=$!
checkout '+258 84 555 0102' "$(printf 'b%.0s' {1..64})" > /tmp/m6-race-b.log 2>&1 &
pid_b=$!
wait "$pid_a"; status_a=$?
wait "$pid_b"; status_b=$?
set -e

successes=0
[[ "$status_a" -eq 0 ]] && successes=$((successes + 1))
[[ "$status_b" -eq 0 ]] && successes=$((successes + 1))
if [[ "$successes" -ne 1 ]]; then
  cat /tmp/m6-race-a.log /tmp/m6-race-b.log
  echo "Expected exactly one concurrent redemption to succeed; got $successes" >&2
  exit 1
fi

result="$(psql -v ON_ERROR_STOP=1 -At -F '|' -c "select usage_count, count(*) from public.promotions p join public.promotion_redemptions r on r.promotion_id = p.id and r.tenant_id = p.tenant_id where p.id = 'dededede-dede-4ded-8ded-dededededede' group by usage_count")"
if [[ "$result" != "1|1" ]]; then
  echo "Expected one usage and one redemption, got: $result" >&2
  exit 1
fi

echo "M6 concurrent redemption passed: exactly one checkout redeemed the one-use promotion."
