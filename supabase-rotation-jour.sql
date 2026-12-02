-- Monkey Family — « Jeux du jour » au lieu de « jeux de la semaine » (demande de Kévin le 02/12/2026)
-- Changement chaque jour à 18 h (heure de Paris), à la même heure que les résultats des jeux compétitifs.
--   Casino : 3 jeux tirés au hasard (jamais ceux de la veille).
--   Arène  : 1 seul jeu compétitif par jour, chacun son tour : Monkey Rush, Monkey Jump, Flying Monkey, Coco Ninja, Rush…
--            (le 1er jour, 02/12 18 h, Monkey Rush : il n'a pas encore tourné). Monkey Run (et Duel quand il sera ouvert) restent fixes.
-- Un « jour » D va de D 18 h à D+1 18 h ; il est rangé dans mf_casino_week sous la date D (la colonne s'appelle toujours week).
-- Transition : jusqu'au 02/12 18 h on garde la semaine du 30/11 telle quelle.

-- jour de rotation en cours (le nom _casino_monday est gardé : toutes les fonctions qui l'appellent suivent)
create or replace function public._casino_monday() returns date
language sql stable as $$
  select case when now() < timestamp '2026-12-02 18:00' at time zone 'Europe/Paris' then date '2026-11-30'
    else ((now() at time zone 'Europe/Paris') - interval '18 hours')::date end $$;

-- prochain changement
create or replace function public._casino_next() returns timestamptz
language sql stable as $$
  select case when now() < timestamp '2026-12-02 18:00' at time zone 'Europe/Paris' then timestamp '2026-12-02 18:00' at time zone 'Europe/Paris'
    else ((public._casino_monday() + 1)::timestamp + interval '18 hours') at time zone 'Europe/Paris' end $$;

alter table public.mf_casino_cfg add column if not exists arena_from date default date '2026-12-02';
alter table public.mf_casino_cfg add column if not exists arena_start int default 2;  -- index (0 = 1er) du jeu du 1er jour dans arena_pool

create or replace function public._casino_featured() returns text[]
language plpgsql security definer set search_path to 'public' as $$
declare c public.mf_casino_cfg; w date := public._casino_monday(); g text[]; prev text[]; cand text[];
  cg text[]; ag text[]; n int; k int; j int; i int;
begin
  select * into c from public.mf_casino_cfg where id = 1;
  if not coalesce(c.enabled, false) and c.enabled_from is not null and now() >= c.enabled_from then
    update public.mf_casino_cfg set enabled = true, enabled_from = null where id = 1;
    select * into c from public.mf_casino_cfg where id = 1;
  end if;
  if not coalesce(c.enabled, false) then return c.pool || c.arena_pool; end if;
  select games into g from public.mf_casino_week where week = w;
  if g is not null then return g; end if;
  if c.manual is not null and cardinality(c.manual) > 0 then
    cg := array(select x from unnest(c.manual) x where x = any(c.pool));
    ag := array(select x from unnest(c.manual) x where x = any(c.arena_pool));
    update public.mf_casino_cfg set manual = null where id = 1;
  end if;
  if coalesce(cardinality(cg), 0) = 0 and cardinality(c.pool) > 0 then
    k := least(c.slots, cardinality(c.pool));
    select games into prev from public.mf_casino_week where week < w order by week desc limit 1;
    cand := array(select x from unnest(c.pool) x where not (x = any(coalesce(prev, '{}'))));
    if cardinality(cand) < k then cand := c.pool; end if;
    cg := array(select y from (select x as y from unnest(cand) x order by random() limit k) s order by array_position(c.pool, y));
  end if;
  if coalesce(cardinality(ag), 0) = 0 and cardinality(c.arena_pool) > 0 then
    n := cardinality(c.arena_pool); k := least(c.arena_slots, n); ag := '{}';
    i := (w - coalesce(c.arena_from, date '2026-12-02')) * k + coalesce(c.arena_start, 0);
    for j in 0..k-1 loop ag := ag || c.arena_pool[(((i + j) % n) + n) % n + 1]; end loop;
  end if;
  g := coalesce(cg, '{}') || coalesce(ag, '{}');
  insert into public.mf_casino_week(week, games) values (w, g) on conflict (week) do nothing;
  if found then
    select games into g from public.mf_casino_week where week = w;
    perform public._feed(jsonb_build_object('kind', 'casino_week', 'day', true, 'games', to_jsonb(g),
      'arena', to_jsonb(array(select x from unnest(g) x where x = any(c.arena_pool)))));
  else
    select games into g from public.mf_casino_week where week = w;
  end if;
  return g;
end $$;

create or replace function public.mf_casino_status() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c public.mf_casino_cfg; w date := public._casino_monday(); f text[]; a text; an text;
begin
  perform public._check();
  f := public._casino_featured();
  select * into c from public.mf_casino_cfg where id = 1;
  a := public._arena_alt(w); an := public._arena_alt(w + 7);
  f := f || case when a is null then c.arena_alt else array[a] end;
  return jsonb_build_object('enabled', c.enabled, 'pool', to_jsonb(c.pool), 'arena_pool', to_jsonb(c.arena_pool), 'featured', to_jsonb(f),
    'arena_alt', to_jsonb(c.arena_alt), 'alt', a, 'alt_next', an, 'alt_from', c.alt_from, 'daily', true,
    'week', w, 'next', (extract(epoch from public._casino_next()) * 1000)::bigint,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'from', case when c.enabled_from is not null then (extract(epoch from c.enabled_from) * 1000)::bigint end,
    'slots', c.slots, 'arena_slots', c.arena_slots, 'manual', case when public.is_admin() then to_jsonb(c.manual) end);
end $$;
