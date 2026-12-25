#!/usr/bin/env bash
# Isolated Docker only. No port exposure, external DSN or production secrets.
set -euo pipefail
cid=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16)
tmp=$(mktemp -d)
trap 'docker stop "$cid" >/dev/null; rm -f "$tmp"/{a,b}; rmdir "$tmp"' EXIT
sql() { docker exec -i -e PGOPTIONS="-c search_path=public,extensions" "$cid" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
for _ in {1..60}; do
  if docker exec "$cid" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
sql < tests/sql/supabase-stub.sql
for m in supabase/migrations/*.sql; do sql -1 -f - < "$m"; done
seller=00000000-0000-4000-8000-000000000001
buyer=00000000-0000-4000-8000-000000000002
other=00000000-0000-4000-8000-000000000003
listing=00000000-0000-4000-8000-000000000004
sql <<SQL
insert into auth.users(id,raw_user_meta_data) values
  ('$seller','{"role":"farmer"}'), ('$buyer','{"role":"buyer"}'), ('$other','{"role":"buyer"}');
insert into public.listings(id,farmer_id,title,price,stock) values ('$listing','$seller','Corn',5000,1);
SQL
place() {
  sql <<SQL
begin;
set local role authenticated;
set local request.jwt.claim.sub = '$1';
select public.place_order('[{"listing_id":"$listing","quantity":1}]',
  '{"phone":"0912345678","full_name":"Buyer"}','payos','pickup');
select pg_sleep(0.6);
commit;
SQL
}
# Two connections contend for the last unit. Either buyer may win.
place "$buyer" >"$tmp/a" 2>&1 & a=$!
place "$other" >"$tmp/b" 2>&1 & b=$!
ok=0
if wait "$a"; then ok=$((ok+1)); fi
if wait "$b"; then ok=$((ok+1)); fi
test "$ok" -eq 1 || { cat "$tmp/a" "$tmp/b"; exit 1; }
grep -q OUT_OF_STOCK "$tmp/a" "$tmp/b"
test "$(sql -c 'select count(*) from public.orders')" = 1
test "$(sql -c 'select stock from public.listings')" = 0
echo "PASS: last unit, two buyers"
code=$(sql -c 'select payos_code from public.orders')
sql -c "select public.claim_payment_intent('$(sql -c 'select id from public.orders')'); select public.finish_payment_intent('$code','test-link',false);" >/dev/null
receive() {
  sql -c "begin; set local role service_role; select public.record_verified_payment('payos','$code','offline-fixture',5000,'test-link'); select pg_sleep(0.5); commit;"
}
receive >"$tmp/a" & a=$!
receive >"$tmp/b" & b=$!
wait "$a"; wait "$b"
test "$(cat "$tmp/a" "$tmp/b" | sed '/^$/d' | sort | paste -sd, -)" = applied,duplicate
test "$(sql -c "select count(*) from public.payment_receipts where disposition='applied'")" = 1
echo "PASS: simultaneous receipt retries"
order=$(sql -c 'select id from public.orders')
owner=$(sql -c 'select buyer_id from public.orders')
cancel() {
  sql -c "begin; set local role authenticated; set local request.jwt.claim.sub = '$owner'; select public.cancel_order('$order'); select pg_sleep(0.5); commit;"
}
cancel >"$tmp/a" 2>&1 & a=$!
cancel >"$tmp/b" 2>&1 & b=$!
ok=0
if wait "$a"; then ok=$((ok+1)); fi
if wait "$b"; then ok=$((ok+1)); fi
test "$ok" -eq 1
grep -q NOT_CANCELLABLE "$tmp/a" "$tmp/b"
test "$(sql -c 'select stock from public.listings')" = 1
test "$(sql -c 'select captured_amount-total_amount from public.orders')" = 5000
echo "PASS: simultaneous cancellation restores stock once"
