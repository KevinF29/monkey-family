-- Monkey Family — Stop 10 secondes (duel entre potes : arrêter un chrono caché le plus près possible de 10,00 s)
-- Idée de Kévin le 12/12/2026. À lancer une seule fois dans Supabase. Ne touche à aucune table existante :
-- crée mf_stop_cfg, mf_stops, les fonctions mf_stop_* / _stop_* et une tâche pg_cron « mf-stop » (délais).
-- Réutilise du Duel (supabase-duel.sql, déjà installé) : mf_seen (présence), _duel_name, _duel_today, _duel_people.
-- Le jeu reste visible par l'admin seulement tant que mf_stop_cfg.open = false. Jeu de l'Arène, toujours là (id 'stop').
--
-- Règles (mécanique et réglages repris de La Dégaine, revanche comprise ; modifiables dans mf_stop_cfg) :
--  - on défie un pote avec une mise (5, 10, 25 ou 50 🍌), retirée tout de suite, et on joue sa manche aussitôt ;
--  - décompte 3, 2, 1 puis le chrono part, CACHÉ : on touche l'écran quand on pense que 10,00 s sont passées ;
--  - le pote a 6 h pour relever le défi (sa mise est retirée quand il lance sa manche) ou refuser ;
--    refus ou pas de réponse : mise rendue, le duel ne compte pas dans la limite du jour ;
--  - le plus proche de 10,00 s (au centième) gagne et rafle les deux mises ; même écart = match nul (mises rendues) ;
--  - pas d'arrêt au bout de 20 s : chrono arrêté à 20,00 s ; quitter une manche lancée = abandon = défaite ;
--    deux abandons = nul ;
--  - 3 duels lancés par jour (heure de Paris), un seul duel en cours entre deux mêmes potes ;
--  - revanche quitte ou double : le perdant a 1 h pour la demander (mise doublée, hors limite du jour, une seule fois) ;
--  - classement : bilan en bananes puis meilleur écart ; le 1er porte le badge « ⏱️ Maître du temps » (affiché par l'appli) ;
--  - l'admin joue comme tout le monde, mais n'apparaît ni dans le fil d'actu (_feed) ni dans le classement.
-- Contrôle : le serveur note l'heure de départ de chaque manche ; un temps annoncé plus long que le temps réellement
-- écoulé (départ + décompte + temps annoncé, 300 ms de marge) est compté comme abandon.

create table if not exists public.mf_stop_cfg (
  id int primary key default 1 check (id = 1),
  open boolean not null default false,
  tiers int[] not null default '{5,10,25,50}',
  wait_min int not null default 360,           -- délai pour relever le défi (6 h)
  per_day int not null default 3,              -- duels lancés par jour et par joueur
  target_ms int not null default 10000,        -- la cible : 10,00 s
  count_ms int not null default 3000,          -- décompte 3, 2, 1 avant le départ du chrono
  max_ms int not null default 20000,           -- chrono arrêté tout seul à 20,00 s
  grace_s int not null default 60,             -- manche lancée sans arrêt reçu après décompte + max_ms + grace_s : abandon
  online_s int not null default 120,
  push boolean not null default true,
  rev_min int not null default 60,             -- revanche quitte ou double à demander dans l'heure
  titles jsonb not null default '{}'::jsonb    -- titres permanents { "<uid>": "<titre>" }
);
alter table public.mf_stop_cfg enable row level security;   -- aucune politique : on passe uniquement par les fonctions
insert into public.mf_stop_cfg(id) values (1) on conflict do nothing;

create table if not exists public.mf_stops (
  id bigserial primary key,
  a uuid not null,                             -- défieur
  b uuid not null,                             -- défié
  stake int not null,
  a_start timestamptz,                         -- départ de la manche de chacun (heure du serveur)
  b_start timestamptz,
  a_ms int,                                    -- chrono arrêté, en ms arrondies au centième (-1 = abandon), secret jusqu'à la fin
  b_ms int,
  status text not null default 'invite',       -- invite / play / done / draw / declined / expired
  winner uuid,
  day date not null,
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  ended_at timestamptz,
  seen_a boolean not null default false,
  seen_b boolean not null default false,
  rev_of bigint references public.mf_stops(id),   -- sur une revanche : id du duel d'origine
  rev_id bigint,                                  -- sur le duel d'origine : id de la revanche
  check (a <> b)
);
alter table public.mf_stops enable row level security;
create index if not exists mf_stops_a on public.mf_stops(a, created_at desc);
create index if not exists mf_stops_b on public.mf_stops(b, created_at desc);
create index if not exists mf_stops_live on public.mf_stops(due_at) where status in ('invite', 'play');

create or replace function public._stop_push(p_uid uuid, p_id bigint, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.mf_push_queue(uid, title, body, tag)
  select p_uid, 'Stop 10 secondes ⏱️', p_body, 'stop-' || p_id
  where (select push from public.mf_stop_cfg where id = 1) $$;

-- « 9,98 s », « abandon »
create or replace function public._stop_t(p_ms int) returns text language sql immutable as $$
  select case when p_ms is null then '?' when p_ms < 0 then 'abandon'
    else replace(to_char(p_ms / 1000.0, 'FM990.00'), '.', ',') || ' s' end $$;

-- écart à la cible (null = abandon)
create or replace function public._stop_gap(p_ms int) returns int language sql stable security definer set search_path = public as $$
  select case when p_ms is null or p_ms < 0 then null else abs(p_ms - (select target_ms from public.mf_stop_cfg where id = 1)) end $$;

create or replace function public._stop_can(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select open from public.mf_stop_cfg where id = 1), false) and public._casino_on('stop')
    or exists(select 1 from public.admins where uid = p_uid)
    or exists(select 1 from public.mf_stops d where (d.a = p_uid or d.b = p_uid)
      and (d.status in ('invite', 'play') or (d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b))) $$;

create or replace function public.mf_stop_open()
returns boolean language sql security definer set search_path = public as $$
  select auth.uid() is not null and public._stop_can(auth.uid()) $$;

create or replace function public._stop_rev_until(d public.mf_stops, p_uid uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select d.ended_at + make_interval(mins => (select rev_min from public.mf_stop_cfg where id = 1))
  where d.status = 'done' and d.winner is not null and d.winner <> p_uid and (d.a = p_uid or d.b = p_uid)
    and d.rev_of is null and d.rev_id is null
    and d.ended_at + make_interval(mins => (select rev_min from public.mf_stop_cfg where id = 1)) > now() $$;

-- fin : p_win = gagnant ; null + 'draw' = nul (mises rendues) ; null + 'declined'/'expired' = annulé (mise du défieur rendue)
create or replace function public._stop_end(p_id bigint, p_win uuid, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_stops; lose uuid; wm int; lm int; tail text; rv text;
begin
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    wm := case when p_win = d.a then d.a_ms else d.b_ms end;
    lm := case when p_win = d.a then d.b_ms else d.a_ms end;
    rv := case when d.rev_of is not null then ' en revanche' else '' end;
    tail := case when d.rev_of is null then ' Revanche quitte ou double possible pendant '
        || (select case when rev_min % 60 = 0 then (rev_min / 60) || ' h' else rev_min || ' min' end from public.mf_stop_cfg where id = 1) || ' !'
      else '' end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_stops set status = 'done', winner = p_win, ended_at = now() where id = p_id;
    perform public._stop_push(p_win, p_id, case when lm < 0
      then public._duel_name(lose) || ' a abandonné' || rv || ' : tu gagnes Stop 10 secondes, +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as été plus près des 10 s que ' || public._duel_name(lose) || rv || ' (' || public._stop_t(wm) || ' contre ' || public._stop_t(lm) || ') : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._stop_push(lose, p_id, case when lm < 0
      then 'Abandon contre ' || public._duel_name(p_win) || ' : ' || case when d.rev_of is not null then 'revanche' else 'duel' end || ' perdu (-' || d.stake || ' 🍌).' || tail
      else public._duel_name(p_win) || ' a été plus près des 10 s que toi' || rv || ' (' || public._stop_t(wm) || ' contre ' || public._stop_t(lm) || ') : -' || d.stake || ' 🍌.' || tail end);
    if (select open from public.mf_stop_cfg where id = 1) then
      perform public._feed(jsonb_build_object('kind', 'stop', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'wm', wm, 'lm', lm, 'r', d.rev_of is not null));
    end if;
  elsif p_status = 'draw' then
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid in (d.a, d.b);
    update public.mf_stops set status = 'draw', ended_at = now() where id = p_id;
    perform public._stop_push(d.a, p_id, 'Match nul contre ' || public._duel_name(d.b) || ' (' || public._stop_t(d.a_ms) || ' contre ' || public._stop_t(d.b_ms) || ') : mises rendues.');
    perform public._stop_push(d.b, p_id, 'Match nul contre ' || public._duel_name(d.a) || ' (' || public._stop_t(d.b_ms) || ' contre ' || public._stop_t(d.a_ms) || ') : mises rendues.');
  else
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    update public.mf_stops set status = p_status, ended_at = now(), seen_b = true where id = p_id;
  end if;
end $$;

create or replace function public._stop_resolve(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_stops; ga int; gb int;
begin
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') or d.a_ms is null or d.b_ms is null then return; end if;
  ga := public._stop_gap(d.a_ms); gb := public._stop_gap(d.b_ms);
  if ga is null and gb is null then perform public._stop_end(p_id, null, 'draw');   -- deux abandons
  elsif ga is null then perform public._stop_end(p_id, d.b);
  elsif gb is null then perform public._stop_end(p_id, d.a);
  elsif ga = gb then perform public._stop_end(p_id, null, 'draw');                    -- même écart au centième
  elsif ga < gb then perform public._stop_end(p_id, d.a);
  else perform public._stop_end(p_id, d.b); end if;
end $$;

create or replace function public._stop_expire(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare c public.mf_stop_cfg; d public.mf_stops; lim interval;
begin
  select * into c from public.mf_stop_cfg where id = 1;
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  lim := make_interval(secs => (c.count_ms + c.max_ms) / 1000.0 + c.grace_s);
  if d.a_ms is null and d.a_start is not null and d.a_start + lim <= now() then
    update public.mf_stops set a_ms = -1 where id = p_id; end if;
  if d.b_ms is null and d.b_start is not null and d.b_start + lim <= now() then
    update public.mf_stops set b_ms = -1 where id = p_id; end if;
  select * into d from public.mf_stops where id = p_id;
  if d.a_ms is not null and d.b_ms is not null then perform public._stop_resolve(p_id); return; end if;
  if d.status = 'invite' and d.due_at <= now() then
    perform public._stop_end(p_id, null, 'expired');
    perform public._stop_push(d.a, p_id, public._duel_name(d.b) || ' n''a pas relevé ton défi Stop 10 secondes à temps : tes ' || d.stake || ' 🍌 te sont rendues.');
    perform public._stop_push(d.b, p_id, 'Le défi Stop 10 secondes de ' || public._duel_name(d.a) || ' a expiré.');
  end if;
end $$;

create or replace function public._stop_tick()
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mf_stop_tick')) then return; end if;
  for r in select id from public.mf_stops where status in ('invite', 'play') order by id loop
    perform public._stop_expire(r.id);
  end loop;
end $$;

create or replace function public._stop_tick_safe()
returns void language plpgsql security definer set search_path = public as $$
begin
  begin perform public._stop_tick(); exception when others then null; end;
end $$;

-- ce que voit un joueur : son temps toujours, celui de l'autre seulement à la fin
create or replace function public._stop_pub(d public.mf_stops, p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'me_a', d.a = p_uid, 'other', case when d.a = p_uid then d.b else d.a end,
    'name', public._duel_name(case when d.a = p_uid then d.b else d.a end),
    'oa', exists(select 1 from public.admins where uid = case when d.a = p_uid then d.b else d.a end),
    'stake', d.stake, 'status', d.status, 'winner', d.winner,
    'mine', case when d.a = p_uid then d.a_ms else d.b_ms end,
    'started', case when d.a = p_uid then d.a_start is not null else d.b_start is not null end,
    'his', case when d.status in ('done', 'draw') then case when d.a = p_uid then d.b_ms else d.a_ms end end,
    'hisDone', case when d.a = p_uid then d.b_ms is not null else d.a_ms is not null end,
    'dueAt', (extract(epoch from d.due_at) * 1000)::bigint,
    'at', (extract(epoch from d.created_at) * 1000)::bigint,
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end,
    'rev', d.rev_of is not null,
    'revAsked', d.rev_id is not null,
    'revUntil', (extract(epoch from public._stop_rev_until(d, p_uid)) * 1000)::bigint) $$;

create or replace function public._stop_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_stop_cfg; t date := public._duel_today(); res jsonb;
begin
  select * into c from public.mf_stop_cfg where id = 1;
  select jsonb_agg(public._stop_pub(d, p_uid) order by d.ended_at) into res
    from public.mf_stops d where d.status not in ('invite', 'play')
      and ((d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b));
  return jsonb_build_object(
    'open', coalesce(c.open, false), 'tiers', to_jsonb(c.tiers), 'waitMin', c.wait_min, 'perDay', c.per_day, 'onlineS', c.online_s,
    'targetMs', c.target_ms, 'countMs', c.count_ms, 'maxMs', c.max_ms, 'revMin', c.rev_min,
    'today', (select count(*) from public.mf_stops where a = p_uid and day = t and rev_of is null and status not in ('declined', 'expired')),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
        'seen', (select (extract(epoch from s.at) * 1000)::bigint from public.mf_seen s where s.uid = p.uid),
        'busy', exists(select 1 from public.mf_stops x where x.status in ('invite', 'play')
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'w', (select count(*) from public.mf_stops x where x.status = 'done' and x.winner = p_uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'l', (select count(*) from public.mf_stops x where x.status = 'done' and x.winner = p.uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))))
        order by (select s.at from public.mf_seen s where s.uid = p.uid) desc nulls last, public._duel_name(p.uid)), '[]'::jsonb)
      from public._duel_people() p where p.uid <> p_uid),
    'live', (select coalesce(jsonb_agg(public._stop_pub(d, p_uid) order by d.due_at), '[]'::jsonb)
      from public.mf_stops d where d.status in ('invite', 'play') and (d.a = p_uid or d.b = p_uid)),
    'hist', (select coalesce(jsonb_agg(public._stop_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from (select * from public.mf_stops where status not in ('invite', 'play') and (a = p_uid or b = p_uid) order by ended_at desc limit 15) d),
    'revs', (select coalesce(jsonb_agg(public._stop_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from public.mf_stops d where d.status = 'done' and (d.a = p_uid or d.b = p_uid) and public._stop_rev_until(d, p_uid) is not null),
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0),
        'best', min(public._stop_gap(case when a = p_uid then a_ms else b_ms end)))
      from public.mf_stops where status in ('done', 'draw') and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

create or replace function public.mf_stop_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._stop_can(u) then return jsonb_build_object('open', false); end if;
  perform public._stop_tick_safe();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake, 'rev', d.rev_of is not null,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_stops d where d.b = u and d.status = 'invite'),
    'results', (select count(*) from public.mf_stops d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))),
    'revs', (select count(*) from public.mf_stops d where d.status = 'done' and (d.a = u or d.b = u) and public._stop_rev_until(d, u) is not null));
end $$;

create or replace function public.mf_stop_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._stop_can(u) then raise exception 'stop_closed'; end if;
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  perform public._stop_tick_safe();
  return public._stop_info(u);
end $$;

create or replace function public._stop_go(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p_id, 'count', c.count_ms, 'max', c.max_ms, 'target', c.target_ms) from public.mf_stop_cfg c where c.id = 1 $$;

-- défier un pote : crée le duel et lance tout de suite la manche du défieur
create or replace function public.mf_stop_challenge(p_to uuid, p_stake int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_stop_cfg; n int; nid bigint; x bigint;
begin
  select * into c from public.mf_stop_cfg where id = 1;
  if not (c.open and public._casino_on('stop')) and not public.is_admin() then raise exception 'stop_closed'; end if;
  if p_stake is null or not (p_stake = any(c.tiers)) then raise exception 'stop_bad'; end if;
  if p_to is null or p_to = u or not exists(select 1 from public._duel_people() p where p.uid = p_to) then raise exception 'stop_who'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_stop_' || least(u, p_to)::text || greatest(u, p_to)::text));
  perform pg_advisory_xact_lock(hashtext('mf_stop_day_' || u::text));
  for x in select y.id from public.mf_stops y where y.status in ('invite', 'play')
      and ((y.a = u and y.b = p_to) or (y.a = p_to and y.b = u)) loop
    perform public._stop_expire(x);
  end loop;
  if exists(select 1 from public.mf_stops where status in ('invite', 'play') and ((a = u and b = p_to) or (a = p_to and b = u))) then
    raise exception 'stop_busy'; end if;
  select count(*) into n from public.mf_stops where a = u and day = public._duel_today() and rev_of is null and status not in ('declined', 'expired');
  if n >= c.per_day then raise exception 'stop_limit'; end if;
  perform public._ensure(p_to);
  update public.pstate set bananas = bananas - p_stake, updated_at = now() where uid = u and bananas >= p_stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'stop_poor'; end if;
  insert into public.mf_stops(a, b, stake, a_start, day, due_at)
    values (u, p_to, p_stake, now(), public._duel_today(), now() + make_interval(mins => c.wait_min)) returning id into nid;
  perform public._stop_push(p_to, nid, public._duel_name(u) || ' te défie à Stop 10 secondes pour ' || p_stake || ' 🍌 ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour relever le défi.');
  return public._stop_info(u) || jsonb_build_object('go', public._stop_go(nid));
end $$;

-- le défié relève le défi : sa mise est retirée et sa manche commence
create or replace function public.mf_stop_start(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_stops; n int;
begin
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'stop_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._stop_expire(p_id); return public._stop_info(u); end if;
  if d.status <> 'invite' then raise exception 'stop_over'; end if;
  update public.pstate set bananas = bananas - d.stake, updated_at = now() where uid = u and bananas >= d.stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'stop_poor'; end if;
  update public.mf_stops set b_start = now(), status = 'play' where id = p_id;
  return public._stop_info(u) || jsonb_build_object('go', public._stop_go(p_id));
end $$;

-- le perdant demande sa revanche (quitte ou double) : sa manche commence tout de suite, comme un défi
create or replace function public.mf_stop_revenge(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_stop_cfg; d public.mf_stops; w uuid; n int; nid bigint; x bigint;
begin
  select * into c from public.mf_stop_cfg where id = 1;
  if not public._stop_can(u) then raise exception 'stop_closed'; end if;
  select * into d from public.mf_stops where id = p_id;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'stop_none'; end if;
  w := d.winner;
  if w is null or w = u or d.status <> 'done' or d.rev_of is not null then raise exception 'stop_rev_no'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_stop_' || least(u, w)::text || greatest(u, w)::text));
  select * into d from public.mf_stops where id = p_id for update;
  if d.rev_id is not null then raise exception 'stop_rev_asked'; end if;
  if public._stop_rev_until(d, u) is null then raise exception 'stop_rev_late'; end if;
  for x in select y.id from public.mf_stops y where y.status in ('invite', 'play')
      and ((y.a = u and y.b = w) or (y.a = w and y.b = u)) loop
    perform public._stop_expire(x);
  end loop;
  if exists(select 1 from public.mf_stops where status in ('invite', 'play') and ((a = u and b = w) or (a = w and b = u))) then
    raise exception 'stop_busy'; end if;
  update public.pstate set bananas = bananas - 2 * d.stake, updated_at = now() where uid = u and bananas >= 2 * d.stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'stop_poor'; end if;
  insert into public.mf_stops(a, b, stake, a_start, day, due_at, rev_of)
    values (u, w, 2 * d.stake, now(), public._duel_today(), now() + make_interval(mins => c.wait_min), p_id) returning id into nid;
  update public.mf_stops set rev_id = nid where id = p_id;
  perform public._stop_push(w, nid, public._duel_name(u) || ' demande sa revanche à Stop 10 secondes, quitte ou double : ' || (2 * d.stake) || ' 🍌 en jeu ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour accepter.');
  return public._stop_info(u) || jsonb_build_object('go', public._stop_go(nid));
end $$;

-- arrêt du chrono : p_ms = temps mesuré par l'appli (-1 = abandon)
create or replace function public.mf_stop_stop(p_id bigint, p_ms int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_stop_cfg; d public.mf_stops; st timestamptz; el numeric; v int; side_a boolean;
begin
  select * into c from public.mf_stop_cfg where id = 1;
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'stop_none'; end if;
  side_a := d.a = u;
  st := case when side_a then d.a_start else d.b_start end;
  if st is null then raise exception 'stop_none'; end if;
  if d.status not in ('invite', 'play') or (case when side_a then d.a_ms else d.b_ms end) is not null then raise exception 'stop_done'; end if;
  el := extract(epoch from now() - st) * 1000;
  if p_ms is null or p_ms < 0 then v := -1;                                                -- abandon
  elsif el > c.count_ms + c.max_ms + c.grace_s * 1000 then v := -1;                         -- manche abandonnée
  elsif el + 300 < c.count_ms + least(p_ms, c.max_ms) then v := -1;                          -- temps impossible (reçu trop tôt)
  else v := (round(least(p_ms, c.max_ms) / 10.0) * 10)::int; end if;                         -- au centième
  if side_a then update public.mf_stops set a_ms = v where id = p_id;
  else update public.mf_stops set b_ms = v where id = p_id; end if;
  perform public._stop_resolve(p_id);
  return public._stop_info(u) || jsonb_build_object('shot', jsonb_build_object('id', p_id, 'ms', v));
end $$;

create or replace function public.mf_stop_decline(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_stops;
begin
  select * into d from public.mf_stops where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'stop_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._stop_expire(p_id); return public._stop_info(u); end if;
  if d.status <> 'invite' then raise exception 'stop_over'; end if;
  perform public._stop_end(p_id, null, 'declined');
  perform public._stop_push(d.a, p_id, public._duel_name(u) || ' a refusé ton défi Stop 10 secondes : tes ' || d.stake || ' 🍌 te sont rendues.');
  return public._stop_info(u);
end $$;

create or replace function public.mf_stop_seen(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  update public.mf_stops set seen_a = seen_a or a = u, seen_b = seen_b or b = u
    where id = p_id and status not in ('invite', 'play') and (a = u or b = u);
  return public._stop_info(u);
end $$;

-- classement : bilan en bananes, puis meilleur écart (admin exclu) ; le 1er = « Maître du temps »
create or replace function public._stop_board()
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select x.uid from public._duel_people() x where not exists (select 1 from public.admins a where a.uid = x.uid)),
  res as (
    select d.id, x.uid, x.ms, public._stop_gap(x.ms) as gap, d.status, d.winner, d.stake
    from public.mf_stops d cross join lateral (values (d.a, d.a_ms), (d.b, d.b_ms)) x(uid, ms)
    where d.status in ('done', 'draw')),
  tt as (select titles from public.mf_stop_cfg where id = 1)
  select coalesce(jsonb_agg(row order by (row->>'played')::int = 0, (row->>'net')::int desc, (row->>'best')::int nulls last, row->>'name'), '[]'::jsonb)
  from (
    select jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
      'played', count(r.id), 'w', count(r.id) filter (where r.winner = p.uid),
      'l', count(r.id) filter (where r.winner is not null and r.winner <> p.uid),
      'net', coalesce(sum(case when r.winner = p.uid then r.stake when r.winner is not null then -r.stake else 0 end), 0),
      'best', min(r.gap),
      'avg', round(avg(r.gap)),
      'perfect', count(r.id) filter (where r.gap = 0),
      'ab', count(r.id) filter (where r.ms < 0),
      'title', (select tt.titles ->> p.uid::text from tt)) as row
    from p left join res r on r.uid = p.uid
    group by p.uid) t $$;

create or replace function public.mf_stop_board()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._stop_can(u) then raise exception 'stop_closed'; end if;
  return jsonb_build_object('board', public._stop_board(), 'me_uid', u);
end $$;

-- admin : 'open' / 'close', 'bananas' (+50 🍌 pour soi), 'expire' (fait expirer ses invitations en cours, pour tester)
create or replace function public.mf_stop_admin(p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); r record;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_action = 'open' then update public.mf_stop_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_stop_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'expire' then
    update public.mf_stops set due_at = now() where status = 'invite' and (a = u or b = u);
    for r in select id from public.mf_stops where status = 'invite' and (a = u or b = u) loop perform public._stop_expire(r.id); end loop;
  end if;
  return public._stop_info(u);
end $$;

revoke execute on function public._stop_push(uuid, bigint, text), public._stop_t(int), public._stop_gap(int), public._stop_can(uuid),
  public._stop_rev_until(public.mf_stops, uuid), public._stop_end(bigint, uuid, text), public._stop_resolve(bigint),
  public._stop_expire(bigint), public._stop_tick(), public._stop_tick_safe(), public._stop_pub(public.mf_stops, uuid),
  public._stop_info(uuid), public._stop_go(bigint), public._stop_board()
  from public, anon, authenticated;
revoke execute on function public.mf_stop_open(), public.mf_stop_ping(), public.mf_stop_status(), public.mf_stop_challenge(uuid, int),
  public.mf_stop_start(bigint), public.mf_stop_revenge(bigint), public.mf_stop_stop(bigint, int), public.mf_stop_decline(bigint),
  public.mf_stop_seen(bigint), public.mf_stop_board(), public.mf_stop_admin(text) from public, anon;
grant execute on function public.mf_stop_open(), public.mf_stop_ping(), public.mf_stop_status(), public.mf_stop_challenge(uuid, int),
  public.mf_stop_start(bigint), public.mf_stop_revenge(bigint), public.mf_stop_stop(bigint, int), public.mf_stop_decline(bigint),
  public.mf_stop_seen(bigint), public.mf_stop_board(), public.mf_stop_admin(text) to authenticated;

select cron.schedule('mf-stop', '* * * * *', 'select public._stop_tick()');
