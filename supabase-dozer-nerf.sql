-- 03/12/2026 (migration banana_dozer_nerf) : le Banana Dozer rendait ~99 % des pièces (Sweevy : 1 038 lâchées, 1 029 gagnées,
-- 69 cadeaux pour une seule entrée de 20 🍌). Demande de Kévin : « il faut nerf le jeu ».
--  - au plus max_drop pièces lâchées par entrée (45 = 3 cadeaux avec every = 15) : colonne dd (pièces lâchées depuis l'entrée) ;
--  - les jetons ne valent que le jour de l'entrée (heure de Paris) : ils ne sont plus gardés pour le lendemain ;
--  - _dozer_info renvoie en plus 'lancers' (pièces encore lâchables aujourd'hui) et 'maxDrop'.

alter table public.mf_dozer add column if not exists dd int not null default 0;
alter table public.mf_dozer_cfg add column if not exists max_drop int not null default 45;

-- les entrées déjà prises aujourd'hui comptent ce qui a déjà été lâché (Sweevy, déjà bien au-delà : plus de lancer aujourd'hui)
update public.mf_dozer set dd = least(dropped, 45) where day = (now() at time zone 'Europe/Paris')::date;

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
    'dropped', t.dropped, 'won', t.won,
    'next', c.every - (t.dropped % c.every),
    'gifts', t.gifts, 'hist', t.hist,
    'force', case when public.is_admin() then t.force end,
    'state', public._state(p_uid));
end $$;

create or replace function public.mf_dozer_buy()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_dozer_cfg; t public.mf_dozer; s public.pstate; d date := (now() at time zone 'Europe/Paris')::date; played int;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  select * into t from public.mf_dozer where uid = u for update;
  select * into c from public.mf_dozer_cfg where id = 1;
  -- des jetons d'un autre jour ne comptent plus
  if t.day = d and t.jetons > 0 and t.dd < c.max_drop then raise exception 'dozer_has_jetons'; end if;
  played := case when t.day = d then t.nb else 0 end;
  if played >= c.per_day then raise exception 'dozer_limit'; end if;
  select * into s from public.pstate where uid = u for update;
  if s.bananas < c.price then raise exception 'no_bananas'; end if;
  update public.pstate set bananas = bananas - c.price where uid = u;
  update public.mf_dozer set jetons = c.jetons, dd = 0, buys = buys + 1, day = d, nb = played + 1 where uid = u;
  perform public._dozer_log(u, 'Entrée du jour : ' || c.price || ' 🍌 → ' || c.jetons || ' jetons');
  return public._dozer_info(u);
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

create or replace function public.mf_dozer_admin(p_action text, p_v text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  if p_action = 'open' then update public.mf_dozer_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_dozer_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20, dd = 0, day = (now() at time zone 'Europe/Paris')::date where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b10','b15','rain','pack','rwheel') then p_v end where uid = u;
  elsif p_action = 'entry' then update public.mf_dozer set nb = 0 where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, dd = 0, gifts = '[]'::jsonb, force = null, nb = 0 where uid = u;
  end if;
  return public._dozer_info(u);
end $$;
