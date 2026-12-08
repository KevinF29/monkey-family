-- Monkey Family — Revanche « Quitte ou double » pour le Duel et La Dégaine (demande de Kévin le 08/12/2026)
-- À lancer une seule fois dans Supabase, après supabase-duel.sql et supabase-degaine.sql.
--
-- Règles (choix de Kévin le 08/12/2026) :
--  - le perdant d'un duel terminé (victoire normale ou forfait ; pas un nul) peut demander UNE revanche au gagnant,
--    pour le double de la mise (duel à 10 🍌 perdu → revanche à 20 🍌), pendant 1 h après la fin du duel (rev_min) ;
--  - la revanche est un duel comme un autre : le perdant mise tout de suite (et joue son coup secret au Duel,
--    son face-à-face à La Dégaine), le gagnant a 6 h (wait_min) pour accepter (il mise autant) ou refuser ;
--    refus / pas de réponse / retrait : mise rendue ;
--  - elle NE COMPTE PAS dans les 3 duels lancés par jour ;
--  - une seule revanche : une revanche ne donne pas droit à une revanche, et on ne la demande qu'une fois par duel
--    (même si le gagnant la refuse) ;
--  - le fil d'actu précise « en revanche (quitte ou double) ».
-- Colonnes ajoutées : mf_duel_cfg.rev_min, mf_deg_cfg.rev_min ; mf_duels / mf_degaines .rev_of (id du duel d'origine,
-- rempli sur la revanche) et .rev_id (id de la revanche, rempli sur le duel d'origine).

alter table public.mf_duel_cfg add column if not exists rev_min int not null default 60;
alter table public.mf_deg_cfg add column if not exists rev_min int not null default 60;
alter table public.mf_duels add column if not exists rev_of bigint references public.mf_duels(id);
alter table public.mf_duels add column if not exists rev_id bigint;
alter table public.mf_degaines add column if not exists rev_of bigint references public.mf_degaines(id);
alter table public.mf_degaines add column if not exists rev_id bigint;

-- =====================================================================================================
-- DUEL
-- =====================================================================================================

-- jusqu'à quand p_uid peut demander la revanche de ce duel (null = pas possible)
create or replace function public._duel_rev_until(d public.mf_duels, p_uid uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select d.ended_at + make_interval(mins => (select rev_min from public.mf_duel_cfg where id = 1))
  where d.status = 'done' and d.winner is not null and d.winner <> p_uid and (d.a = p_uid or d.b = p_uid)
    and d.rev_of is null and d.rev_id is null
    and d.ended_at + make_interval(mins => (select rev_min from public.mf_duel_cfg where id = 1)) > now() $$;

create or replace function public._duel_pub(d public.mf_duels, p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'a', d.a, 'b', d.b, 'me_a', d.a = p_uid, 'other', case when d.a = p_uid then d.b else d.a end,
    'name', public._duel_name(case when d.a = p_uid then d.b else d.a end),
    'oa', exists(select 1 from public.admins where uid = case when d.a = p_uid then d.b else d.a end),
    'stake', d.stake, 'round', d.round, 'status', d.status, 'winner', d.winner, 'forfeit', d.forfeit,
    'rounds', d.rounds,
    'mine', case when d.a = p_uid then d.a_move else d.b_move end,
    'his', case when d.status = 'done' or exists(select 1 from public.admins where uid = p_uid)
      then case when d.a = p_uid then d.b_move else d.a_move end end,
    'hisDone', case when d.a = p_uid then d.b_move is not null else d.a_move is not null end,
    'dueAt', (extract(epoch from d.due_at) * 1000)::bigint,
    'at', (extract(epoch from d.created_at) * 1000)::bigint,
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end,
    'rev', d.rev_of is not null,                                   -- ce duel est une revanche
    'revAsked', d.rev_id is not null,                              -- la revanche de ce duel a été demandée
    'revUntil', (extract(epoch from public._duel_rev_until(d, p_uid)) * 1000)::bigint) $$;

create or replace function public._duel_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_duel_cfg; t date := public._duel_today(); res jsonb;
begin
  select * into c from public.mf_duel_cfg where id = 1;
  select jsonb_agg(public._duel_pub(d, p_uid) order by d.ended_at) into res
    from public.mf_duels d where d.status <> 'invite' and d.status <> 'play'
      and ((d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b));
  return jsonb_build_object(
    'open', coalesce(c.open, false), 'tiers', to_jsonb(c.tiers), 'waitMin', c.wait_min, 'perDay', c.per_day, 'onlineS', c.online_s,
    'revMin', c.rev_min,
    -- les revanches ne comptent pas dans la limite du jour
    'today', (select count(*) from public.mf_duels where a = p_uid and day = t and rev_of is null and status not in ('declined', 'expired', 'cancelled')),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
        'seen', (select (extract(epoch from s.at) * 1000)::bigint from public.mf_seen s where s.uid = p.uid),
        'busy', exists(select 1 from public.mf_duels x where x.status in ('invite', 'play')
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'w', (select count(*) from public.mf_duels x where x.status = 'done' and x.winner = p_uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'l', (select count(*) from public.mf_duels x where x.status = 'done' and x.winner = p.uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))))
        order by (select s.at from public.mf_seen s where s.uid = p.uid) desc nulls last, public._duel_name(p.uid)), '[]'::jsonb)
      from public._duel_people() p where p.uid <> p_uid),
    'live', (select coalesce(jsonb_agg(public._duel_pub(d, p_uid) order by d.due_at), '[]'::jsonb)
      from public.mf_duels d where d.status in ('invite', 'play') and (d.a = p_uid or d.b = p_uid)),
    'hist', (select coalesce(jsonb_agg(public._duel_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from (select * from public.mf_duels where status not in ('invite', 'play') and (a = p_uid or b = p_uid) order by ended_at desc limit 15) d),
    -- duels perdus dont je peux encore demander la revanche
    'revs', (select coalesce(jsonb_agg(public._duel_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from public.mf_duels d where d.status = 'done' and (d.a = p_uid or d.b = p_uid) and public._duel_rev_until(d, p_uid) is not null),
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0))
      from public.mf_duels where status = 'done' and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

create or replace function public.mf_duel_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  if not public._duel_can(u) then return jsonb_build_object('open', false); end if;
  perform public._duel_tick_safe();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake, 'rev', d.rev_of is not null,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_duels d where d.b = u and d.status = 'invite'),
    'turn', (select count(*) from public.mf_duels d where d.status in ('invite', 'play')
      and ((d.b = u and d.b_move is null) or (d.a = u and d.status = 'play' and d.a_move is null))),
    'results', (select count(*) from public.mf_duels d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))),
    'revs', (select count(*) from public.mf_duels d where d.status = 'done' and (d.a = u or d.b = u) and public._duel_rev_until(d, u) is not null));
end $$;

-- limite du jour : sans les revanches
create or replace function public.mf_duel_challenge(p_to uuid, p_stake int, p_move int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_duel_cfg; n int; id bigint; x bigint;
begin
  select * into c from public.mf_duel_cfg where mf_duel_cfg.id = 1;
  if not (c.open and public._casino_on('duel')) and not public.is_admin() then raise exception 'duel_closed'; end if;
  if p_move is null or p_move not in (1, 2, 3) then raise exception 'duel_bad'; end if;
  if p_stake is null or not (p_stake = any(c.tiers)) then raise exception 'duel_bad'; end if;
  if p_to is null or p_to = u or not exists(select 1 from public._duel_people() p where p.uid = p_to) then raise exception 'duel_who'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_duel_' || least(u, p_to)::text || greatest(u, p_to)::text));
  perform pg_advisory_xact_lock(hashtext('mf_duel_day_' || u::text));
  for x in select y.id from public.mf_duels y where y.status in ('invite', 'play') and y.due_at <= now()
      and ((y.a = u and y.b = p_to) or (y.a = p_to and y.b = u)) loop
    perform public._duel_expire(x);
  end loop;
  if exists(select 1 from public.mf_duels where status in ('invite', 'play') and ((a = u and b = p_to) or (a = p_to and b = u))) then
    raise exception 'duel_busy'; end if;
  select count(*) into n from public.mf_duels where a = u and day = public._duel_today() and rev_of is null and status not in ('declined', 'expired', 'cancelled');
  if n >= c.per_day then raise exception 'duel_limit'; end if;
  perform public._ensure(p_to);
  update public.pstate set bananas = bananas - p_stake, updated_at = now() where uid = u and bananas >= p_stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'duel_poor'; end if;
  insert into public.mf_duels(a, b, stake, a_move, day, due_at)
    values (u, p_to, p_stake, p_move, public._duel_today(), now() + make_interval(mins => c.wait_min)) returning mf_duels.id into id;
  perform public._duel_push(p_to, id, public._duel_name(u) || ' te défie en duel pour ' || p_stake || ' 🍌 ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour relever le défi.');
  return public._duel_info(u);
end $$;

-- le perdant demande sa revanche (quitte ou double) en jouant son coup secret
create or replace function public.mf_duel_revenge(p_id bigint, p_move int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_duel_cfg; d public.mf_duels; w uuid; n int; nid bigint; x bigint;
begin
  select * into c from public.mf_duel_cfg where mf_duel_cfg.id = 1;
  if p_move is null or p_move not in (1, 2, 3) then raise exception 'duel_bad'; end if;
  if not public._duel_can(u) then raise exception 'duel_closed'; end if;
  select * into d from public.mf_duels where id = p_id;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'duel_none'; end if;
  w := d.winner;
  if w is null or w = u or d.status <> 'done' or d.rev_of is not null then raise exception 'duel_rev_no'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_duel_' || least(u, w)::text || greatest(u, w)::text));
  select * into d from public.mf_duels where id = p_id for update;
  if d.rev_id is not null then raise exception 'duel_rev_asked'; end if;
  if public._duel_rev_until(d, u) is null then raise exception 'duel_rev_late'; end if;
  for x in select y.id from public.mf_duels y where y.status in ('invite', 'play') and y.due_at <= now()
      and ((y.a = u and y.b = w) or (y.a = w and y.b = u)) loop
    perform public._duel_expire(x);
  end loop;
  if exists(select 1 from public.mf_duels where status in ('invite', 'play') and ((a = u and b = w) or (a = w and b = u))) then
    raise exception 'duel_busy'; end if;
  update public.pstate set bananas = bananas - 2 * d.stake, updated_at = now() where uid = u and bananas >= 2 * d.stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'duel_poor'; end if;
  insert into public.mf_duels(a, b, stake, a_move, day, due_at, rev_of)
    values (u, w, 2 * d.stake, p_move, public._duel_today(), now() + make_interval(mins => c.wait_min), p_id) returning mf_duels.id into nid;
  update public.mf_duels set rev_id = nid where id = p_id;
  perform public._duel_push(w, nid, public._duel_name(u) || ' demande sa revanche, quitte ou double : ' || (2 * d.stake) || ' 🍌 en jeu ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour accepter.');
  return public._duel_info(u);
end $$;

create or replace function public._duel_end(p_id bigint, p_win uuid, p_forfeit boolean, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_duels; lose uuid; tail text;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    tail := case when d.rev_of is null then ' Revanche quitte ou double possible pendant '
        || (select case when rev_min % 60 = 0 then (rev_min / 60) || ' h' else rev_min || ' min' end from public.mf_duel_cfg where id = 1) || ' !'
      else '' end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_duels set status = 'done', winner = p_win, forfeit = p_forfeit, ended_at = now() where id = p_id;
    perform public._duel_push(p_win, p_id, case when p_forfeit then public._duel_name(lose) || ' n''a pas rejoué à temps : tu gagnes le duel par forfait, +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as battu ' || public._duel_name(lose) || case when d.rev_of is not null then ' en revanche' else ' en duel' end || ' : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._duel_push(lose, p_id, case when p_forfeit then 'Tu n''as pas rejoué à temps contre ' || public._duel_name(p_win) || ' : duel perdu par forfait (-' || d.stake || ' 🍌).' || tail
      else public._duel_name(p_win) || ' t''a battu' || case when d.rev_of is not null then ' en revanche' else ' en duel' end || ' (-' || d.stake || ' 🍌).' || tail end);
    if (select open from public.mf_duel_cfg where id = 1) then
      perform public._feed(jsonb_build_object('kind', 'duel', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'f', p_forfeit, 'r', d.rev_of is not null,
        'wm', case when p_win = d.a then d.a_move else d.b_move end, 'lm', case when p_win = d.a then d.b_move else d.a_move end));
    end if;
  else
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    if d.status = 'play' then update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.b; end if;
    update public.mf_duels set status = p_status, ended_at = now(), seen_b = (p_status = 'declined' or seen_b) where id = p_id;
  end if;
end $$;

-- =====================================================================================================
-- LA DÉGAINE
-- =====================================================================================================

create or replace function public._deg_rev_until(d public.mf_degaines, p_uid uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select d.ended_at + make_interval(mins => (select rev_min from public.mf_deg_cfg where id = 1))
  where d.status = 'done' and d.winner is not null and d.winner <> p_uid and (d.a = p_uid or d.b = p_uid)
    and d.rev_of is null and d.rev_id is null
    and d.ended_at + make_interval(mins => (select rev_min from public.mf_deg_cfg where id = 1)) > now() $$;

create or replace function public._deg_pub(d public.mf_degaines, p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'me_a', d.a = p_uid, 'other', case when d.a = p_uid then d.b else d.a end,
    'name', public._duel_name(case when d.a = p_uid then d.b else d.a end),
    'oa', exists(select 1 from public.admins where uid = case when d.a = p_uid then d.b else d.a end),
    'stake', d.stake, 'status', d.status, 'winner', d.winner,
    'mine', case when d.a = p_uid then d.a_ms else d.b_ms end,
    'started', case when d.a = p_uid then d.a_start is not null else d.b_start is not null end,
    'his', case when d.status in ('done', 'draw') then case when d.a = p_uid then d.b_ms else d.a_ms end end,
    'hisDone', case when d.a = p_uid then d.b_ms is not null else d.a_ms is not null end,
    'delay', case when d.status in ('done', 'draw') then d.delay_ms end,
    'dueAt', (extract(epoch from d.due_at) * 1000)::bigint,
    'at', (extract(epoch from d.created_at) * 1000)::bigint,
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end,
    'rev', d.rev_of is not null,
    'revAsked', d.rev_id is not null,
    'revUntil', (extract(epoch from public._deg_rev_until(d, p_uid)) * 1000)::bigint) $$;

create or replace function public._deg_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_deg_cfg; t date := public._duel_today(); res jsonb;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  select jsonb_agg(public._deg_pub(d, p_uid) order by d.ended_at) into res
    from public.mf_degaines d where d.status not in ('invite', 'play')
      and ((d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b));
  return jsonb_build_object(
    'open', coalesce(c.open, false), 'tiers', to_jsonb(c.tiers), 'waitMin', c.wait_min, 'perDay', c.per_day, 'onlineS', c.online_s,
    'slowMs', c.slow_ms, 'floorMs', c.floor_ms, 'revMin', c.rev_min,
    'today', (select count(*) from public.mf_degaines where a = p_uid and day = t and rev_of is null and status not in ('declined', 'expired')),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
        'seen', (select (extract(epoch from s.at) * 1000)::bigint from public.mf_seen s where s.uid = p.uid),
        'busy', exists(select 1 from public.mf_degaines x where x.status in ('invite', 'play')
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'w', (select count(*) from public.mf_degaines x where x.status = 'done' and x.winner = p_uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))),
        'l', (select count(*) from public.mf_degaines x where x.status = 'done' and x.winner = p.uid
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))))
        order by (select s.at from public.mf_seen s where s.uid = p.uid) desc nulls last, public._duel_name(p.uid)), '[]'::jsonb)
      from public._duel_people() p where p.uid <> p_uid),
    'live', (select coalesce(jsonb_agg(public._deg_pub(d, p_uid) order by d.due_at), '[]'::jsonb)
      from public.mf_degaines d where d.status in ('invite', 'play') and (d.a = p_uid or d.b = p_uid)),
    'hist', (select coalesce(jsonb_agg(public._deg_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from (select * from public.mf_degaines where status not in ('invite', 'play') and (a = p_uid or b = p_uid) order by ended_at desc limit 15) d),
    'revs', (select coalesce(jsonb_agg(public._deg_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from public.mf_degaines d where d.status = 'done' and (d.a = p_uid or d.b = p_uid) and public._deg_rev_until(d, p_uid) is not null),
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0),
        'best', min(case when a = p_uid then a_ms else b_ms end) filter (where (case when a = p_uid then a_ms else b_ms end) > 0))
      from public.mf_degaines where status in ('done', 'draw') and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

create or replace function public.mf_deg_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._deg_can(u) then return jsonb_build_object('open', false); end if;
  perform public._deg_tick_safe();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake, 'rev', d.rev_of is not null,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_degaines d where d.b = u and d.status = 'invite'),
    'results', (select count(*) from public.mf_degaines d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))),
    'revs', (select count(*) from public.mf_degaines d where d.status = 'done' and (d.a = u or d.b = u) and public._deg_rev_until(d, u) is not null));
end $$;

create or replace function public.mf_deg_challenge(p_to uuid, p_stake int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_deg_cfg; n int; nid bigint; x bigint; dl int;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  if not (c.open and public._casino_on('degaine')) and not public.is_admin() then raise exception 'deg_closed'; end if;
  if p_stake is null or not (p_stake = any(c.tiers)) then raise exception 'deg_bad'; end if;
  if p_to is null or p_to = u or not exists(select 1 from public._duel_people() p where p.uid = p_to) then raise exception 'deg_who'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_deg_' || least(u, p_to)::text || greatest(u, p_to)::text));
  perform pg_advisory_xact_lock(hashtext('mf_deg_day_' || u::text));
  for x in select y.id from public.mf_degaines y where y.status in ('invite', 'play')
      and ((y.a = u and y.b = p_to) or (y.a = p_to and y.b = u)) loop
    perform public._deg_expire(x);
  end loop;
  if exists(select 1 from public.mf_degaines where status in ('invite', 'play') and ((a = u and b = p_to) or (a = p_to and b = u))) then
    raise exception 'deg_busy'; end if;
  select count(*) into n from public.mf_degaines where a = u and day = public._duel_today() and rev_of is null and status not in ('declined', 'expired');
  if n >= c.per_day then raise exception 'deg_limit'; end if;
  perform public._ensure(p_to);
  update public.pstate set bananas = bananas - p_stake, updated_at = now() where uid = u and bananas >= p_stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'deg_poor'; end if;
  dl := c.min_ms + floor(random() * (c.max_ms - c.min_ms + 1))::int;
  insert into public.mf_degaines(a, b, stake, delay_ms, a_start, day, due_at)
    values (u, p_to, p_stake, dl, now(), public._duel_today(), now() + make_interval(mins => c.wait_min)) returning id into nid;
  perform public._deg_push(p_to, nid, public._duel_name(u) || ' te provoque à La Dégaine pour ' || p_stake || ' 🍌 ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour relever le défi.');
  return public._deg_info(u) || jsonb_build_object('go', jsonb_build_object('id', nid, 'delay', dl, 'slow', c.slow_ms));
end $$;

-- le perdant demande sa revanche (quitte ou double) : son face-à-face commence tout de suite, comme un défi
create or replace function public.mf_deg_revenge(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_deg_cfg; d public.mf_degaines; w uuid; n int; nid bigint; x bigint; dl int;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  if not public._deg_can(u) then raise exception 'deg_closed'; end if;
  select * into d from public.mf_degaines where id = p_id;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'deg_none'; end if;
  w := d.winner;
  if w is null or w = u or d.status <> 'done' or d.rev_of is not null then raise exception 'deg_rev_no'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_deg_' || least(u, w)::text || greatest(u, w)::text));
  select * into d from public.mf_degaines where id = p_id for update;
  if d.rev_id is not null then raise exception 'deg_rev_asked'; end if;
  if public._deg_rev_until(d, u) is null then raise exception 'deg_rev_late'; end if;
  for x in select y.id from public.mf_degaines y where y.status in ('invite', 'play')
      and ((y.a = u and y.b = w) or (y.a = w and y.b = u)) loop
    perform public._deg_expire(x);
  end loop;
  if exists(select 1 from public.mf_degaines where status in ('invite', 'play') and ((a = u and b = w) or (a = w and b = u))) then
    raise exception 'deg_busy'; end if;
  update public.pstate set bananas = bananas - 2 * d.stake, updated_at = now() where uid = u and bananas >= 2 * d.stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'deg_poor'; end if;
  dl := c.min_ms + floor(random() * (c.max_ms - c.min_ms + 1))::int;
  insert into public.mf_degaines(a, b, stake, delay_ms, a_start, day, due_at, rev_of)
    values (u, w, 2 * d.stake, dl, now(), public._duel_today(), now() + make_interval(mins => c.wait_min), p_id) returning id into nid;
  update public.mf_degaines set rev_id = nid where id = p_id;
  perform public._deg_push(w, nid, public._duel_name(u) || ' demande sa revanche à La Dégaine, quitte ou double : ' || (2 * d.stake) || ' 🍌 en jeu ! Tu as '
    || case when c.wait_min % 60 = 0 then (c.wait_min / 60) || ' h' else c.wait_min || ' min' end || ' pour accepter.');
  return public._deg_info(u) || jsonb_build_object('go', jsonb_build_object('id', nid, 'delay', dl, 'slow', c.slow_ms));
end $$;

create or replace function public._deg_end(p_id bigint, p_win uuid, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_degaines; lose uuid; wm int; lm int; tail text;
begin
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    wm := case when p_win = d.a then d.a_ms else d.b_ms end;
    lm := case when p_win = d.a then d.b_ms else d.a_ms end;
    tail := case when d.rev_of is null then ' Revanche quitte ou double possible pendant '
        || (select case when rev_min % 60 = 0 then (rev_min / 60) || ' h' else rev_min || ' min' end from public.mf_deg_cfg where id = 1) || ' !'
      else '' end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_degaines set status = 'done', winner = p_win, ended_at = now() where id = p_id;
    perform public._deg_push(p_win, p_id, case when lm < 0
      then public._duel_name(lose) || ' a fait un faux départ : tu gagnes la Dégaine' || case when d.rev_of is not null then ' (revanche)' else '' end || ', +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as dégainé plus vite que ' || public._duel_name(lose) || case when d.rev_of is not null then ' en revanche' else '' end || ' (' || wm || ' ms contre ' || lm || ' ms) : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._deg_push(lose, p_id, case when lm < 0
      then 'Faux départ contre ' || public._duel_name(p_win) || ' : ' || case when d.rev_of is not null then 'revanche' else 'Dégaine' end || ' perdue (-' || d.stake || ' 🍌).' || tail
      else public._duel_name(p_win) || ' a dégainé plus vite que toi' || case when d.rev_of is not null then ' en revanche' else '' end || ' (' || wm || ' ms contre ' || lm || ' ms) : -' || d.stake || ' 🍌.' || tail end);
    if (select open from public.mf_deg_cfg where id = 1) then
      perform public._feed(jsonb_build_object('kind', 'degaine', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'wm', wm, 'lm', lm, 'r', d.rev_of is not null));
    end if;
  elsif p_status = 'draw' then
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid in (d.a, d.b);
    update public.mf_degaines set status = 'draw', ended_at = now() where id = p_id;
    perform public._deg_push(d.a, p_id, 'Match nul contre ' || public._duel_name(d.b) || ' (' || public._deg_t(d.a_ms) || ' partout) : mises rendues.');
    perform public._deg_push(d.b, p_id, 'Match nul contre ' || public._duel_name(d.a) || ' (' || public._deg_t(d.b_ms) || ' partout) : mises rendues.');
  else
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    update public.mf_degaines set status = p_status, ended_at = now(), seen_b = true where id = p_id;
  end if;
end $$;

-- droits
revoke execute on function public._duel_rev_until(public.mf_duels, uuid), public._deg_rev_until(public.mf_degaines, uuid),
  public._duel_pub(public.mf_duels, uuid), public._duel_info(uuid), public._duel_end(bigint, uuid, boolean, text),
  public._deg_pub(public.mf_degaines, uuid), public._deg_info(uuid), public._deg_end(bigint, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.mf_duel_revenge(bigint, int), public.mf_deg_revenge(bigint) from public, anon;
grant execute on function public.mf_duel_revenge(bigint, int), public.mf_deg_revenge(bigint) to authenticated;
