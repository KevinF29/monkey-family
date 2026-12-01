-- =====================================================================
-- Extension Pop-Culture : nouvelle rareté « Ultime Secrète » (clé ultime-secrete), décidée par Kévin le 01/12/2026
-- Au-dessus de Secret : 0,5 % dans les cartes 4 et 5 (Secret passe de 4 à 3,5 %), recyclage 250 bananes,
-- annoncée dans le fil d'actu comme les Légendaires et les Secrètes.
-- =====================================================================

create or replace function public._pop_rarity(p_key text) returns text
language sql stable security definer set search_path to 'public' as $$
  select d.data->>'rarity' from public.docs d
  where d.path = 'popcards/' || p_key and p_key ~ '^PC-[0-9]+$'
    and coalesce(d.data->>'del', '') <> 'true' and coalesce(trim(d.data->>'name'), '') <> ''
    and d.data->>'rarity' in ('rare','super-rare','ultra-rare','epique','legendaire','secret','ultime-secrete') $$;

create or replace function public._pop_value(r text) returns integer
language sql immutable as $$
  select case r when 'rare' then 2 when 'super-rare' then 4 when 'ultra-rare' then 8
    when 'epique' then 20 when 'legendaire' then 50 when 'secret' then 100 when 'ultime-secrete' then 250 else 0 end $$;

create or replace function public._pop_rname(r text) returns text
language sql immutable as $$
  select case r when 'rare' then 'Rare' when 'super-rare' then 'Super Rare' when 'ultra-rare' then 'Ultra Rare'
    when 'epique' then 'Épique' when 'legendaire' then 'Légendaire' when 'secret' then 'Secret'
    when 'ultime-secrete' then 'Ultime Secrète' else r end $$;

create or replace function public._pop_roll(k int) returns text
language plpgsql stable security definer set search_path to 'public' as $$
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
end $$;

create or replace function public.mf_pop_open(p_free boolean default false, p_gift boolean default false)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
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
    -- une carte de la rareté tirée, pas deux fois la même dans un booster ; sinon la rareté juste en dessous, puis au-dessus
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
end $function$;

-- taux validés : Secret 3,5 % + Ultime Secrète 0,5 % dans les cartes 4 et 5 (0 ailleurs)
update public.docs set data = jsonb_set(jsonb_set(jsonb_set(jsonb_set(data,
    '{s45,secret}', '3.5'), '{s45,ultime-secrete}', '0.5'), '{s12,ultime-secrete}', '0'), '{s3,ultime-secrete}', '0')
  where path = 'popconfig/rates';
update public.docs set data = data || '{"ultime-secrete":"Pop:hyper"}'::jsonb
  where path = 'popconfig/anim' and not (data ? 'ultime-secrete');
