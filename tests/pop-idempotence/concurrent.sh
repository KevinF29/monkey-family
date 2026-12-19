#!/usr/bin/env bash
set -euo pipefail
export PGHOST="${PGHOST:-localhost}" PGUSER="${PGUSER:-postgres}" PGDATABASE="${PGDATABASE:-postgres}"
# Only this temporary PostgreSQL fixture must be used. No production config.
psql -v ON_ERROR_STOP=1 -c "insert into public.members values ('00000000-0000-4000-8000-000000000003','Concurrent');"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sql="set role authenticated; set test.uid='00000000-0000-4000-8000-000000000003'; select public.mf_pop_open_safe('20000000-0000-4000-8000-000000000001')->'cards';"
# Two separate connections, first transaction held open so the second waits on the row lock.
psql -qAt -v ON_ERROR_STOP=1 -c "begin; $sql select pg_sleep(1); commit;" >"$tmp/a" &
a=$!
sleep .2
psql -qAt -v ON_ERROR_STOP=1 -c "$sql" >"$tmp/b" &
b=$!
wait "$a"; wait "$b"
grep -v '^$' "$tmp/a" >"$tmp/cards-a"
grep -v '^$' "$tmp/b" >"$tmp/cards-b"
cmp "$tmp/cards-a" "$tmp/cards-b"
psql -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin
  if (select stock from public.pstate where uid='00000000-0000-4000-8000-000000000003') <> 2
     or (select sum(n) from public.inv where uid='00000000-0000-4000-8000-000000000003') <> 5
     or (select count(*) from mf_pop_private.open_receipts where uid='00000000-0000-4000-8000-000000000003') <> 1
  then raise exception 'concurrent duplicate debit'; end if;
end $$;
SQL
echo "OK: two simultaneous sessions, one debit, five cards, same receipt"
