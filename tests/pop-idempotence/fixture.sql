-- PostgreSQL isolated fixture: no production connections or data.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table public.members(uid uuid primary key,pseudo text);
create table public.admins(uid uuid primary key);
create table public.pstate(uid uuid primary key,pseudo text,stock int default 3,next_at timestamptz,slot_bank int default 0,regen int default 0,pop_gift int default 1,pop_opened int default 0,updated_at timestamptz);
create table public.mf_pop_cfg(id int primary key,open boolean);
insert into public.mf_pop_cfg values(1,true);
create table public.docs(path text primary key,data jsonb);
create table public.inv(uid uuid,card_key text,n int,primary key(uid,card_key));
create table public.test_feed(data jsonb);
create function public.is_member() returns boolean language sql stable as $$ select exists(select 1 from public.members where uid=auth.uid()) $$;
create function public.is_admin() returns boolean language sql stable as $$ select exists(select 1 from public.admins where uid=auth.uid()) $$;
create function public._pack_hours() returns int language sql stable as $$ select 8 $$;
create function public._pop_rarity(k text) returns text language sql stable as $$ select data->>'rarity' from public.docs where path='popcards/'||k $$;
create function public._feed(x jsonb) returns void language sql as $$ insert into public.test_feed values(x) $$;
create function public._state(u uuid) returns jsonb language sql stable as $$ select jsonb_build_object('stock',stock,'popGift',pop_gift,'popOpened',pop_opened) from public.pstate where uid=u $$;
CREATE OR REPLACE FUNCTION public._check()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'not_member'; end if;
  perform public._ensure(auth.uid());
  return auth.uid();
end $function$
;
CREATE OR REPLACE FUNCTION public._ensure(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if exists (select 1 from public.pstate where uid = p_uid) then return; end if;
  insert into public.pstate(uid, pseudo) values (p_uid, coalesce((select pseudo from public.members where uid = p_uid), ''))
  on conflict (uid) do nothing;
end $function$
;
CREATE OR REPLACE FUNCTION public._pop_ok(p_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select open from public.mf_pop_cfg where id = 1), false)
      or exists (select 1 from public.admins where uid = p_uid) $function$
;
CREATE OR REPLACE FUNCTION public._pop_roll(k integer)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g text := case when k <= 2 then 's12' when k = 3 then 's3' else 's45' end; t jsonb; tot numeric := 0; x numeric; r text;
  ks text[] := array['rare','super-rare','ultra-rare','epique','legendaire','secret','ultime-secrete'];
begin
  select d.data->g into t from public.docs d where d.path = 'popconfig/rates';
  if t is null or jsonb_typeof(t) <> 'object' then
    t := (case g when 's12' then '{"rare":70,"super-rare":22,"ultra-rare":8}'
                 when 's3'  then '{"rare":60,"super-rare":27,"ultra-rare":12.5,"epique":0.5}'
                 else '{"super-rare":35,"ultra-rare":30,"epique":22,"legendaire":9,"secret":3.5,"ultime-secrete":0.5}' end)::jsonb;
  end if;
  foreach r in array ks loop
    begin tot := tot + greatest(0, coalesce((t->>r)::numeric, 0)); exception when others then null; end;
  end loop;
  if tot <= 0 then return 'rare'; end if;
  x := random() * tot;
  foreach r in array ks loop
    begin x := x - greatest(0, coalesce((t->>r)::numeric, 0)); exception when others then null; end;
    if x < 0 then return r; end if;
  end loop;
  return 'rare';
end $function$
;
CREATE OR REPLACE FUNCTION public._tick(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.pstate; h interval := make_interval(secs => public._pack_hours() * 3600); n int := 0;
begin
  select * into s from public.pstate where uid = p_uid for update;
  if s.uid is null then return; end if;
  if s.stock >= 3 then
    if s.next_at is not null then update public.pstate set next_at = null where uid = p_uid; end if;
    return;
  end if;
  if s.next_at is null then
    update public.pstate set next_at = now() + h - make_interval(mins => coalesce(s.slot_bank, 0)), slot_bank = 0 where uid = p_uid;
    if coalesce(s.slot_bank, 0) = 0 then return; end if;
    select * into s from public.pstate where uid = p_uid;
  end if;
  if s.next_at > now() + h then s.next_at := now() + h; end if;  -- un événement raccourcit l'attente en cours
  while s.stock < 3 and s.next_at <= now() loop
    s.stock := s.stock + 1; n := n + 1; s.next_at := s.next_at + h;
  end loop;
  update public.pstate set stock = s.stock, next_at = case when s.stock >= 3 then null else s.next_at end, regen = regen + n where uid = p_uid
    and (stock is distinct from s.stock
      or next_at is distinct from (case when s.stock >= 3 then null else s.next_at end)
      or n <> 0);
end $function$
;
CREATE OR REPLACE FUNCTION public.mf_pop_open(p_free boolean DEFAULT false, p_gift boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  u uuid := public._check(); free boolean := coalesce(p_free, false) and public.is_admin(); gift boolean := coalesce(p_gift, false);
  s public.pstate; k int; r text; ri int; ck text; got text[] := '{}'; fresh text[] := '{}';
  ks text[] := array['rare','super-rare','ultra-rare','epique','legendaire','secret','ultime-secrete'];
  h interval := make_interval(secs => public._pack_hours() * 3600);
begin
  if not gift and not public._pop_ok(u) then raise exception 'pop_closed'; end if;
  perform public._ensure(u); perform public._tick(u);
  if not exists (select 1 from public.docs where path like 'popcards/PC-%') then raise exception 'no_cards'; end if;
  if gift then
    select * into s from public.pstate where uid = u for update;
    if coalesce(s.pop_gift, 0) <= 0 then raise exception 'no_gift'; end if;
    update public.pstate set pop_gift = pop_gift - 1 where uid = u;
  elsif not free then
    select * into s from public.pstate where uid = u for update;
    if s.stock > 0 then update public.pstate set stock = stock - 1, next_at = coalesce(next_at, now() + h) where uid = u;
    else raise exception 'no_pack'; end if;
  end if;
  for k in 1..5 loop
    r := public._pop_roll(k); ri := array_position(ks, r); ck := null;
    while ck is null and ri >= 1 loop
      select substr(d.path, 10) into ck from public.docs d
       where d.path like 'popcards/PC-%' and d.data->>'rarity' = ks[ri] and coalesce(d.data->>'del', '') <> 'true'
         and coalesce(trim(d.data->>'name'), '') <> '' and not (substr(d.path, 10) = any(got))
       order by random() limit 1;
      if ck is null then ri := ri - 1; end if;
    end loop;
    if ck is null then
      ri := array_position(ks, r) + 1;
      while ck is null and ri <= array_length(ks, 1) loop
        select substr(d.path, 10) into ck from public.docs d
         where d.path like 'popcards/PC-%' and d.data->>'rarity' = ks[ri] and coalesce(d.data->>'del', '') <> 'true'
           and coalesce(trim(d.data->>'name'), '') <> '' and not (substr(d.path, 10) = any(got))
         order by random() limit 1;
        ri := ri + 1;
      end loop;
    end if;
    if ck is null then exit; end if;
    r := public._pop_rarity(ck);
    if not exists (select 1 from public.inv where uid = u and card_key = ck and n > 0) then fresh := fresh || ck; end if;
    insert into public.inv(uid, card_key, n) values (u, ck, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
    got := got || ck;
    if r in ('legendaire', 'secret', 'ultime-secrete') then
      perform public._feed(jsonb_build_object('kind', 'pop_pull', 'uid', u::text, 'rarity', r, 'card', ck));
    end if;
  end loop;
  update public.pstate set pop_opened = coalesce(pop_opened, 0) + 1, updated_at = now() where uid = u;
  return jsonb_build_object('cards', to_jsonb(got), 'fresh', to_jsonb(fresh), 'state', public._state(u));
end $function$
;
revoke all on function public.mf_pop_open(boolean,boolean) from public,anon;
grant execute on function public.mf_pop_open(boolean,boolean) to authenticated;
insert into public.members values
 ('00000000-0000-4000-8000-000000000001','Test A'),
 ('00000000-0000-4000-8000-000000000002','Test B');
insert into public.docs select 'popcards/PC-'||i,jsonb_build_object('name','Fictive '||i,'rarity',(array['rare','super-rare','ultra-rare','epique','legendaire','secret','ultime-secrete'])[(i%7)+1]) from generate_series(1,35) i;
