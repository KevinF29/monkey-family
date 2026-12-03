-- 03/12/2026 (migration banana_dozer_piege_attente), demande de Kévin : piège « +1 h d'attente ».
-- Nouveau piège 'wait' (boîte de bananes, comme trap/thief) : à l'avant, plus aucune pièce ne peut être lâchée pendant 1 h
-- (mf_dozer.wait_until ; sync refuse avec 'dozer_wait' ; _dozer_info renvoie waitUntil en ms). Le piège 'thief' (−5 lancers) reste.
-- Poids : wait 5, pris sur trap (15 → 10).
alter table public.mf_dozer add column if not exists wait_until timestamptz;
update public.mf_dozer_cfg set weights = weights || '{"trap":10,"wait":5}'::jsonb where id = 1;
alter table public.mf_dozer_cfg alter column weights set default '{"b3":40,"b5":20,"b10":5,"pack":5,"rwheel":0.5,"trap":10,"thief":9.5,"wait":5,"scam":5}'::jsonb;

create or replace function public._dozer_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_dozer_cfg; t public.mf_dozer; d date := (now() at time zone 'Europe/Paris')::date; today boolean;
begin
  select * into c from public.mf_dozer_cfg where id = 1;
  select * into t from public.mf_dozer where uid = p_uid;
  today := t.day = d;
  return jsonb_build_object(
    'open', c.open, 'price', c.price, 'start', c.jetons, 'every', c.every, 'weights', c.weights, 'perDay', c.per_day,
    'maxDrop', c.max_drop,
    'left', greatest(0, c.per_day - case when today then t.nb else 0 end),
    'nextDay', (extract(epoch from ((d + 1)::timestamp at time zone 'Europe/Paris')) * 1000)::bigint,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'jetons', case when today then t.jetons else 0 end,
    'lancers', case when today then greatest(0, c.max_drop - t.dd) else 0 end,
    'waitUntil', case when t.wait_until > now() then (extract(epoch from t.wait_until) * 1000)::bigint end,
    'dropped', t.dropped, 'won', t.won,
    'next', c.every - (t.dropped % c.every),
    'gifts', t.gifts, 'hist', t.hist,
    'force', case when public.is_admin() then t.force end,
    'state', public._state(p_uid));
end $$;

create or replace function public.mf_dozer_sync(p_drop int, p_win int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_dozer_cfg; t public.mf_dozer; w int; nd bigint; sp int; i int; k text; nw jsonb := '[]'::jsonb; g jsonb;
  d date := (now() at time zone 'Europe/Paris')::date; j int;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  if p_drop is null or p_win is null or p_drop < 0 or p_win < 0 or p_drop > 300 then raise exception 'dozer_bad'; end if;
  select * into c from public.mf_dozer_cfg where id = 1;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  select * into t from public.mf_dozer where uid = u for update;
  -- jetons d'un autre jour : perdus
  j := case when t.day = d then t.jetons else 0 end;
  if p_drop > 0 and t.wait_until > now() then raise exception 'dozer_wait'; end if;   -- piège « +1 h d'attente »
  if p_drop > 0 and (t.day is distinct from d or t.dd + p_drop > c.max_drop) then raise exception 'dozer_jetons'; end if;
  nd := t.dropped + p_drop;
  w := least(p_win, c.max_win, greatest(0, (nd + 12 * t.rains + c.slack - t.won)::int));
  if j + w - p_drop < 0 then raise exception 'dozer_jetons'; end if;
  sp := (nd / c.every)::int;
  g := t.gifts;
  for i in t.spawned + 1 .. sp loop
    k := coalesce(t.force, public._dozer_pick()); t.force := null;
    nw := nw || jsonb_build_object('id', substr(md5(random()::text || clock_timestamp()::text), 1, 10), 't', k);
  end loop;
  g := g || nw;
  if jsonb_array_length(g) > 40 then
    g := (select jsonb_agg(x order by o) from jsonb_array_elements(g) with ordinality a(x, o) where o > jsonb_array_length(g) - 40);
  end if;
  update public.mf_dozer set dropped = nd, dd = dd + p_drop, won = won + w, spawned = greatest(spawned, sp),
    jetons = least(c.max_jetons, j + w - p_drop), gifts = g, force = t.force where uid = u;
  return public._dozer_info(u) || jsonb_build_object('new', nw, 'win', w);
end $$;

create or replace function public._dozer_pick()
returns text language plpgsql security definer set search_path = public as $$
declare w jsonb; k text; r numeric; tot numeric := 0; ks text[] := array['b3','b5','b10','pack','rwheel','trap','thief','wait','scam'];
begin
  select weights into w from public.mf_dozer_cfg where id = 1;
  foreach k in array ks loop tot := tot + coalesce((w->>k)::numeric, 0); end loop;
  r := random() * tot;
  foreach k in array ks loop
    r := r - coalesce((w->>k)::numeric, 0);
    if r < 0 then return k; end if;
  end loop;
  return 'b10';
end $$;

create or replace function public.mf_dozer_claim(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); t public.mf_dozer; g jsonb; k text; rar text; txt text; c public.mf_dozer_cfg;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  select * into t from public.mf_dozer where uid = u for update;
  if t.uid is null then raise exception 'dozer_gift'; end if;
  select x into g from jsonb_array_elements(t.gifts) x where x->>'id' = p_id limit 1;
  if g is null then raise exception 'dozer_gift'; end if;
  select * into c from public.mf_dozer_cfg where id = 1;
  k := g->>'t';
  update public.mf_dozer set gifts = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(t.gifts) x where x->>'id' <> p_id) where uid = u;
  if k = 'b3' then update public.pstate set bananas = bananas + 3 where uid = u; txt := 'Cadeau : +3 🍌';
  elsif k = 'b5' then update public.pstate set bananas = bananas + 5 where uid = u; txt := 'Cadeau : +5 🍌';
  elsif k in ('b10', 'rain') then update public.pstate set bananas = bananas + 10 where uid = u; txt := 'Cadeau : +10 🍌';
  -- piège : −10 🍌 même si le joueur passe sous 0 (demande de Kévin, 03/12 19 h 37)
  elsif k = 'trap' then update public.pstate set bananas = bananas - 10 where uid = u; txt := 'Piège : −10 🍌';
  elsif k = 'thief' then update public.mf_dozer set dd = least(c.max_drop, dd + 5) where uid = u; txt := 'Piège : un singe a volé 5 lancers';
  elsif k = 'wait' then update public.mf_dozer set wait_until = now() + interval '1 hour' where uid = u; txt := 'Piège : machine bloquée 1 h ⏳';
  elsif k = 'scam' then txt := 'Arnaque : faux booster, le singe t''a eu 🖕';
  elsif k = 'pack' then
    update public.pstate set stock = least(99, stock + 1), next_at = case when stock + 1 >= 3 then null else next_at end, updated_at = now() where uid = u;
    txt := 'Cadeau : 1 booster';
  elsif k = 'rwheel' then
    rar := (array['Légendaire','Mythique','Secret','Originel'])[1 + floor(random() * 4)::int];
    perform public._give_rpack(u, rar);
    txt := 'Cadeau : roulette → booster ' || rar;
    perform public._feed(jsonb_build_object('kind', 'dozer', 'uid', u, 'v', rar));
  end if;
  perform public._dozer_log(u, txt);
  return jsonb_build_object('t', k, 'rarity', rar, 'info', public._dozer_info(u));
end $$;

create or replace function public.mf_dozer_admin(p_action text, p_v text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  if p_action = 'open' then update public.mf_dozer_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_dozer_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20, dd = 0, wait_until = null, day = (now() at time zone 'Europe/Paris')::date where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b3','b5','b10','pack','rwheel','trap','thief','wait','scam') then p_v end where uid = u;
  elsif p_action = 'entry' then update public.mf_dozer set nb = 0 where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, dd = 0, gifts = '[]'::jsonb, force = null, nb = 0, wait_until = null where uid = u;
  end if;
  return public._dozer_info(u);
end $$;
