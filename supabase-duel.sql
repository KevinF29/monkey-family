-- Monkey Family — Duel (pierre-feuille-ciseaux entre potes, avec des bananes en jeu)
-- À lancer une seule fois dans Supabase. Ne touche à aucune table existante :
-- crée mf_duel_cfg, mf_duels, mf_seen (présence en ligne), les fonctions mf_duel_* / _duel_*
-- et une tâche pg_cron « mf-duel » qui gère les délais.
-- Le jeu reste visible par l'admin seulement tant que mf_duel_cfg.open = false.
-- Jeu de l'Arène, toujours là (son id 'duel' n'est dans aucune liste de rotation).
--
-- Règles (choix de Kévin le 30/11/2026, réglables dans mf_duel_cfg) :
--  - on défie un pote en choisissant une mise (5, 10, 25 ou 50 🍌) et son coup (pierre, feuille ou ciseaux), gardé secret ;
--    la mise est retirée tout de suite de la réserve du défieur ;
--  - le pote reçoit une invitation (notification + bandeau dans l'appli). Il a 6 h pour répondre :
--    il accepte en jouant son coup (sa mise est retirée à ce moment), ou il refuse ; sans réponse, l'invitation expire ;
--    refus ou expiration : la mise est rendue au défieur et le duel ne compte pas dans sa limite du jour ;
--  - une seule manche : le gagnant rafle les deux mises ;
--  - égalité : on rejoue, chacun a de nouveau 6 h pour jouer ; si un seul a joué à temps, il gagne par forfait ;
--    si aucun des deux n'a joué, le duel est annulé et chacun récupère sa mise ;
--  - 3 duels lancés par jour (heure de Paris) au maximum, un seul duel en cours entre deux mêmes potes ;
--  - l'admin joue comme tout le monde (duel volontaire en 1 contre 1), mais n'apparaît pas dans le fil d'actu (_feed).
-- Présence : l'appli appelle mf_duel_ping() chaque minute tant qu'elle est affichée → « en ligne » si vu il y a moins de 2 min.

create table if not exists public.mf_duel_cfg (
  id int primary key default 1 check (id = 1),
  open boolean not null default false,
  tiers int[] not null default '{5,10,25,50}',
  wait_min int not null default 360,           -- délai pour accepter / jouer (6 h)
  per_day int not null default 3,              -- duels lancés par jour et par joueur
  online_s int not null default 120,           -- « en ligne » si vu il y a moins de … secondes
  push boolean not null default true
);
alter table public.mf_duel_cfg enable row level security;   -- aucune politique : on passe uniquement par les fonctions
insert into public.mf_duel_cfg(id) values (1) on conflict do nothing;

create table if not exists public.mf_duels (
  id bigserial primary key,
  a uuid not null,                             -- défieur
  b uuid not null,                             -- défié
  stake int not null,
  a_move smallint,                             -- 1 pierre, 2 feuille, 3 ciseaux (secret tant que le duel n'est pas fini)
  b_move smallint,
  round int not null default 1,
  status text not null default 'invite',       -- invite / play (égalité, on rejoue) / done / declined / expired / cancelled
  winner uuid,
  forfeit boolean not null default false,
  rounds jsonb not null default '[]'::jsonb,   -- manches jouées : [{a,b}]
  day date not null,                           -- jour (Paris) du lancement, pour la limite
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  ended_at timestamptz,
  seen_a boolean not null default false,       -- résultat vu par chacun
  seen_b boolean not null default false,
  check (a <> b)
);
alter table public.mf_duels enable row level security;
create index if not exists mf_duels_a on public.mf_duels(a, created_at desc);
create index if not exists mf_duels_b on public.mf_duels(b, created_at desc);
create index if not exists mf_duels_live on public.mf_duels(due_at) where status in ('invite', 'play');

create table if not exists public.mf_seen (
  uid uuid primary key,
  at timestamptz not null default now()
);
alter table public.mf_seen enable row level security;

create or replace function public._duel_today(p_ts timestamptz default now()) returns date
language sql stable as $$ select (p_ts at time zone 'Europe/Paris')::date $$;

create or replace function public._duel_mv(p int) returns text language sql immutable as $$
  select case p when 1 then 'pierre' when 2 then 'feuille' when 3 then 'ciseaux' else '?' end $$;

-- 1 = a gagne, -1 = b gagne, 0 = égalité
create or replace function public._duel_beats(p_a int, p_b int) returns int language sql immutable as $$
  select case when p_a = p_b then 0 when (p_a - p_b + 3) % 3 = 1 then 1 else -1 end $$;

create or replace function public._duel_name(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select pseudo from public.pstate where uid = p_uid), (select pseudo from public.members where uid = p_uid), '?') $$;

create or replace function public._duel_push(p_uid uuid, p_id bigint, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.mf_push_queue(uid, title, body, tag)
  select p_uid, 'Duel ⚔️', p_body, 'duel-' || p_id
  where (select push from public.mf_duel_cfg where id = 1) $$;

-- potes qu'on peut défier : membres actifs et admin
create or replace function public._duel_people() returns table(uid uuid)
language sql stable security definer set search_path = public as $$
  select m.uid from public.members m where m.active union select a.uid from public.admins a $$;

-- fin du duel : p_win = gagnant (null = annulé, mises rendues)
create or replace function public._duel_end(p_id bigint, p_win uuid, p_forfeit boolean, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_duels; lose uuid;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_duels set status = 'done', winner = p_win, forfeit = p_forfeit, ended_at = now() where id = p_id;
    perform public._duel_push(p_win, p_id, case when p_forfeit then public._duel_name(lose) || ' n''a pas rejoué à temps : tu gagnes le duel par forfait, +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as battu ' || public._duel_name(lose) || ' en duel : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._duel_push(lose, p_id, case when p_forfeit then 'Tu n''as pas rejoué à temps contre ' || public._duel_name(p_win) || ' : duel perdu par forfait (-' || d.stake || ' 🍌).'
      else public._duel_name(p_win) || ' t''a battu en duel (-' || d.stake || ' 🍌). Prends ta revanche !' end);
    perform public._feed(jsonb_build_object('kind', 'duel', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'f', p_forfeit,
      'wm', case when p_win = d.a then d.a_move else d.b_move end, 'lm', case when p_win = d.a then d.b_move else d.a_move end));
  else
    -- annulé / refusé / expiré : chacun récupère ce qu'il avait misé (le défié n'a misé qu'après avoir accepté)
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    if d.status = 'play' then update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.b; end if;
    update public.mf_duels set status = p_status, ended_at = now(), seen_b = (p_status = 'declined' or seen_b) where id = p_id;
  end if;
end $$;

-- délais dépassés (chaque minute, et à chaque appel)
create or replace function public._duel_tick()
returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  for d in select * from public.mf_duels where status in ('invite', 'play') and due_at <= now() order by id loop
    if d.status = 'invite' then
      perform public._duel_end(d.id, null, false, 'expired');
      perform public._duel_push(d.a, d.id, public._duel_name(d.b) || ' n''a pas répondu à ton duel à temps : tes ' || d.stake || ' 🍌 te sont rendues.');
      perform public._duel_push(d.b, d.id, 'Le duel de ' || public._duel_name(d.a) || ' a expiré.');
    elsif d.a_move is not null and d.b_move is null then
      perform public._duel_end(d.id, d.a, true);
    elsif d.b_move is not null and d.a_move is null then
      perform public._duel_end(d.id, d.b, true);
    else
      perform public._duel_end(d.id, null, false, 'expired');
      perform public._duel_push(d.a, d.id, 'Personne n''a rejoué le duel contre ' || public._duel_name(d.b) || ' : duel annulé, mises rendues.');
      perform public._duel_push(d.b, d.id, 'Personne n''a rejoué le duel contre ' || public._duel_name(d.a) || ' : duel annulé, mises rendues.');
    end if;
  end loop;
end $$;

-- les deux coups sont là : on joue la manche
create or replace function public._duel_resolve(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare c public.mf_duel_cfg; d public.mf_duels; r int;
begin
  select * into c from public.mf_duel_cfg where id = 1;
  select * into d from public.mf_duels where id = p_id for update;
  if d.a_move is null or d.b_move is null or d.status not in ('invite', 'play') then return; end if;
  update public.mf_duels set rounds = rounds || jsonb_build_array(jsonb_build_object('a', d.a_move, 'b', d.b_move)) where id = p_id;
  r := public._duel_beats(d.a_move, d.b_move);
  if r = 0 then
    update public.mf_duels set status = 'play', round = round + 1, a_move = null, b_move = null,
      due_at = now() + make_interval(mins => c.wait_min) where id = p_id;
    perform public._duel_push(d.a, p_id, 'Égalité contre ' || public._duel_name(d.b) || ' (' || public._duel_mv(d.a_move) || ' partout) : rejoue ton coup !');
    perform public._duel_push(d.b, p_id, 'Égalité contre ' || public._duel_name(d.a) || ' (' || public._duel_mv(d.a_move) || ' partout) : rejoue ton coup !');
  else
    perform public._duel_end(p_id, case when r = 1 then d.a else d.b end, false);
  end if;
end $$;

create or replace function public.mf_duel_open()
returns boolean language sql security definer set search_path = public as $$
  select coalesce((select open from public.mf_duel_cfg where id = 1), false) and public._casino_on('duel') $$;

create or replace function public._duel_pub(d public.mf_duels, p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'a', d.a, 'b', d.b, 'me_a', d.a = p_uid, 'other', case when d.a = p_uid then d.b else d.a end,
    'name', public._duel_name(case when d.a = p_uid then d.b else d.a end),
    'stake', d.stake, 'round', d.round, 'status', d.status, 'winner', d.winner, 'forfeit', d.forfeit,
    'rounds', d.rounds,
    -- mon coup (toujours) ; celui de l'autre seulement une fois le duel fini
    'mine', case when d.a = p_uid then d.a_move else d.b_move end,
    'his', case when d.status = 'done' then case when d.a = p_uid then d.b_move else d.a_move end end,
    'hisDone', case when d.a = p_uid then d.b_move is not null else d.a_move is not null end,
    'dueAt', (extract(epoch from d.due_at) * 1000)::bigint,
    'at', (extract(epoch from d.created_at) * 1000)::bigint,
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end) $$;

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
    -- duels lancés aujourd'hui (refusés, expirés sans réponse ou retirés : ne comptent pas)
    'today', (select count(*) from public.mf_duels where a = p_uid and day = t and status not in ('declined', 'expired', 'cancelled')),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
        'seen', (select (extract(epoch from s.at) * 1000)::bigint from public.mf_seen s where s.uid = p.uid),
        'busy', exists(select 1 from public.mf_duels x where x.status in ('invite', 'play')
          and ((x.a = p_uid and x.b = p.uid) or (x.a = p.uid and x.b = p_uid))))
        order by (select s.at from public.mf_seen s where s.uid = p.uid) desc nulls last, public._duel_name(p.uid)), '[]'::jsonb)
      from public._duel_people() p where p.uid <> p_uid),
    'live', (select coalesce(jsonb_agg(public._duel_pub(d, p_uid) order by d.due_at), '[]'::jsonb)
      from public.mf_duels d where d.status in ('invite', 'play') and (d.a = p_uid or d.b = p_uid)),
    'hist', (select coalesce(jsonb_agg(public._duel_pub(d, p_uid) order by d.ended_at desc), '[]'::jsonb)
      from (select * from public.mf_duels where status not in ('invite', 'play') and (a = p_uid or b = p_uid) order by ended_at desc limit 15) d),
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0))
      from public.mf_duels where status = 'done' and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

-- présence + invitations en attente (appelé chaque minute par l'appli, même hors du jeu)
create or replace function public.mf_duel_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  if not public.mf_duel_open() and not public.is_admin() then return jsonb_build_object('open', false); end if;
  perform public._duel_tick();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_duels d where d.b = u and d.status = 'invite'),
    'turn', (select count(*) from public.mf_duels d where d.status in ('invite', 'play')
      and ((d.b = u and d.b_move is null) or (d.a = u and d.status = 'play' and d.a_move is null))),
    'results', (select count(*) from public.mf_duels d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))));
end $$;

create or replace function public.mf_duel_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.mf_duel_open() and not public.is_admin() then raise exception 'duel_closed'; end if;
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  perform public._duel_tick();
  return public._duel_info(u);
end $$;

-- défier un pote
create or replace function public.mf_duel_challenge(p_to uuid, p_stake int, p_move int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_duel_cfg; n int; id bigint;
begin
  if not public.mf_duel_open() and not public.is_admin() then raise exception 'duel_closed'; end if;
  select * into c from public.mf_duel_cfg where mf_duel_cfg.id = 1;
  if p_move not in (1, 2, 3) then raise exception 'duel_bad'; end if;
  if not (p_stake = any(c.tiers)) then raise exception 'duel_bad'; end if;
  if p_to = u or not exists(select 1 from public._duel_people() p where p.uid = p_to) then raise exception 'duel_who'; end if;
  perform pg_advisory_xact_lock(hashtext('mf_duel_' || least(u, p_to)::text || greatest(u, p_to)::text));
  perform pg_advisory_xact_lock(hashtext('mf_duel_day_' || u::text));
  perform public._duel_tick();
  if exists(select 1 from public.mf_duels where status in ('invite', 'play') and ((a = u and b = p_to) or (a = p_to and b = u))) then
    raise exception 'duel_busy'; end if;
  select count(*) into n from public.mf_duels where a = u and day = public._duel_today() and status not in ('declined', 'expired', 'cancelled');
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

-- accepter (en jouant son coup) ou rejouer après une égalité
create or replace function public.mf_duel_play(p_id bigint, p_move int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels; n int;
begin
  if p_move not in (1, 2, 3) then raise exception 'duel_bad'; end if;
  perform public._duel_tick();
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'duel_none'; end if;
  if d.status not in ('invite', 'play') then raise exception 'duel_over'; end if;
  if d.status = 'invite' then
    if d.b <> u then raise exception 'duel_wait'; end if;
    update public.pstate set bananas = bananas - d.stake, updated_at = now() where uid = u and bananas >= d.stake;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'duel_poor'; end if;
    update public.mf_duels set b_move = p_move where id = p_id;
  elsif d.a = u then
    if d.a_move is not null then raise exception 'duel_wait'; end if;
    update public.mf_duels set a_move = p_move where id = p_id;
  else
    if d.b_move is not null then raise exception 'duel_wait'; end if;
    update public.mf_duels set b_move = p_move where id = p_id;
  end if;
  select * into d from public.mf_duels where id = p_id;
  if d.a_move is not null and d.b_move is not null then
    perform public._duel_resolve(p_id);
  else
    perform public._duel_push(case when d.a = u then d.b else d.a end, p_id, public._duel_name(u) || ' a rejoué son coup dans votre duel : à toi !');
  end if;
  return public._duel_info(u);
end $$;

create or replace function public.mf_duel_decline(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'duel_none'; end if;
  if d.status <> 'invite' then raise exception 'duel_over'; end if;
  perform public._duel_end(p_id, null, false, 'declined');
  perform public._duel_push(d.a, p_id, public._duel_name(u) || ' a refusé ton duel : tes ' || d.stake || ' 🍌 te sont rendues.');
  return public._duel_info(u);
end $$;

-- le défieur retire son invitation (tant qu'elle n'est pas acceptée)
create or replace function public.mf_duel_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.a <> u then raise exception 'duel_none'; end if;
  if d.status <> 'invite' then raise exception 'duel_over'; end if;
  perform public._duel_end(p_id, null, false, 'cancelled');
  update public.mf_duels set seen_a = true, seen_b = true where id = p_id;
  return public._duel_info(u);
end $$;

create or replace function public.mf_duel_seen(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  update public.mf_duels set seen_a = seen_a or a = u, seen_b = seen_b or b = u
    where id = p_id and status not in ('invite', 'play') and (a = u or b = u);
  return public._duel_info(u);
end $$;

-- admin : 'open' / 'close', 'bananas' (+50 🍌 pour soi), 'expire' (fait expirer tout de suite ses duels en cours, pour tester les délais)
create or replace function public.mf_duel_admin(p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_action = 'open' then update public.mf_duel_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_duel_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'expire' then
    update public.mf_duels set due_at = now() where status in ('invite', 'play') and (a = u or b = u);
    perform public._duel_tick();
  end if;
  return public._duel_info(u);
end $$;

-- les fonctions internes ne s'appellent pas depuis le site
revoke execute on function public._duel_today(timestamptz), public._duel_mv(int), public._duel_beats(int, int), public._duel_name(uuid),
  public._duel_push(uuid, bigint, text), public._duel_people(), public._duel_end(bigint, uuid, boolean, text), public._duel_tick(),
  public._duel_resolve(bigint), public._duel_pub(public.mf_duels, uuid), public._duel_info(uuid)
  from public, anon, authenticated;
revoke execute on function public.mf_duel_open(), public.mf_duel_ping(), public.mf_duel_status(), public.mf_duel_challenge(uuid, int, int),
  public.mf_duel_play(bigint, int), public.mf_duel_decline(bigint), public.mf_duel_cancel(bigint), public.mf_duel_seen(bigint),
  public.mf_duel_admin(text) from public, anon;
grant execute on function public.mf_duel_open(), public.mf_duel_ping(), public.mf_duel_status(), public.mf_duel_challenge(uuid, int, int),
  public.mf_duel_play(bigint, int), public.mf_duel_decline(bigint), public.mf_duel_cancel(bigint), public.mf_duel_seen(bigint),
  public.mf_duel_admin(text) to authenticated;

select cron.schedule('mf-duel', '* * * * *', 'select public._duel_tick()');

-- 01/12/2026 vers 0 h 30 : correctifs après la campagne de tests
--  - coup / mise / adversaire vides refusés (un coup vide faisait perdre sa mise au défié à l'expiration) ;
--  - un duel dont le délai est passé ne peut plus être joué, refusé ou retiré : il expire tout de suite (avant : jusqu'à 1 min de grâce) ;
--  - jeu caché : un pote qui a un duel en cours ou un résultat à voir avec l'admin peut ouvrir le jeu (pour tester à deux sans tout ouvrir) ;
--    lancer un duel reste réservé à l'admin tant que le jeu est caché ;
--  - fil d'actu seulement quand le jeu est ouvert à tous ;
--  - un seul passage des délais à la fois (verrou), et ceux lancés pendant un appel de joueur ne peuvent jamais le faire échouer.

-- le joueur peut-il ouvrir le jeu ?
create or replace function public._duel_can(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select open from public.mf_duel_cfg where id = 1), false) and public._casino_on('duel')
    or exists(select 1 from public.admins where uid = p_uid)
    or exists(select 1 from public.mf_duels d where (d.a = p_uid or d.b = p_uid)
      and (d.status in ('invite', 'play') or (d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b))) $$;

create or replace function public.mf_duel_open()
returns boolean language sql security definer set search_path = public as $$
  select auth.uid() is not null and public._duel_can(auth.uid()) $$;

-- délai dépassé pour un duel (verrouille le duel)
create or replace function public._duel_expire(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_duels;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') or d.due_at > now() then return; end if;
  if d.status = 'invite' then
    perform public._duel_end(d.id, null, false, 'expired');
    perform public._duel_push(d.a, d.id, public._duel_name(d.b) || ' n''a pas répondu à ton duel à temps : tes ' || d.stake || ' 🍌 te sont rendues.');
    perform public._duel_push(d.b, d.id, 'Le duel de ' || public._duel_name(d.a) || ' a expiré.');
  elsif d.a_move is not null and d.b_move is null then
    perform public._duel_end(d.id, d.a, true);
  elsif d.b_move is not null and d.a_move is null then
    perform public._duel_end(d.id, d.b, true);
  else
    perform public._duel_end(d.id, null, false, 'expired');
    perform public._duel_push(d.a, d.id, 'Personne n''a rejoué le duel contre ' || public._duel_name(d.b) || ' : duel annulé, mises rendues.');
    perform public._duel_push(d.b, d.id, 'Personne n''a rejoué le duel contre ' || public._duel_name(d.a) || ' : duel annulé, mises rendues.');
  end if;
end $$;

create or replace function public._duel_tick()
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mf_duel_tick')) then return; end if;
  for r in select id from public.mf_duels where status in ('invite', 'play') and due_at <= now() order by id loop
    perform public._duel_expire(r.id);
  end loop;
end $$;

-- pendant un appel de joueur : un souci dans le passage des délais ne fait jamais échouer l'appel (la tâche de chaque minute rattrape)
create or replace function public._duel_tick_safe()
returns void language plpgsql security definer set search_path = public as $$
begin
  begin perform public._duel_tick(); exception when others then null; end;
end $$;

-- résultat d'un duel dans le fil : seulement si le jeu est ouvert à tous
create or replace function public._duel_end(p_id bigint, p_win uuid, p_forfeit boolean, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_duels; lose uuid;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_duels set status = 'done', winner = p_win, forfeit = p_forfeit, ended_at = now() where id = p_id;
    perform public._duel_push(p_win, p_id, case when p_forfeit then public._duel_name(lose) || ' n''a pas rejoué à temps : tu gagnes le duel par forfait, +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as battu ' || public._duel_name(lose) || ' en duel : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._duel_push(lose, p_id, case when p_forfeit then 'Tu n''as pas rejoué à temps contre ' || public._duel_name(p_win) || ' : duel perdu par forfait (-' || d.stake || ' 🍌).'
      else public._duel_name(p_win) || ' t''a battu en duel (-' || d.stake || ' 🍌). Prends ta revanche !' end);
    if (select open from public.mf_duel_cfg where id = 1) then
      perform public._feed(jsonb_build_object('kind', 'duel', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'f', p_forfeit,
        'wm', case when p_win = d.a then d.a_move else d.b_move end, 'lm', case when p_win = d.a then d.b_move else d.a_move end));
    end if;
  else
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    if d.status = 'play' then update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.b; end if;
    update public.mf_duels set status = p_status, ended_at = now(), seen_b = (p_status = 'declined' or seen_b) where id = p_id;
  end if;
end $$;

create or replace function public.mf_duel_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  if not public._duel_can(u) then return jsonb_build_object('open', false); end if;
  perform public._duel_tick_safe();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_duels d where d.b = u and d.status = 'invite'),
    'turn', (select count(*) from public.mf_duels d where d.status in ('invite', 'play')
      and ((d.b = u and d.b_move is null) or (d.a = u and d.status = 'play' and d.a_move is null))),
    'results', (select count(*) from public.mf_duels d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))));
end $$;

create or replace function public.mf_duel_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._duel_can(u) then raise exception 'duel_closed'; end if;
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  perform public._duel_tick_safe();
  return public._duel_info(u);
end $$;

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
  -- un duel expiré entre ces deux potes ne doit pas bloquer
  for x in select y.id from public.mf_duels y where y.status in ('invite', 'play') and y.due_at <= now()
      and ((y.a = u and y.b = p_to) or (y.a = p_to and y.b = u)) loop
    perform public._duel_expire(x);
  end loop;
  if exists(select 1 from public.mf_duels where status in ('invite', 'play') and ((a = u and b = p_to) or (a = p_to and b = u))) then
    raise exception 'duel_busy'; end if;
  select count(*) into n from public.mf_duels where a = u and day = public._duel_today() and status not in ('declined', 'expired', 'cancelled');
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

create or replace function public.mf_duel_play(p_id bigint, p_move int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels; n int;
begin
  if p_move is null or p_move not in (1, 2, 3) then raise exception 'duel_bad'; end if;
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'duel_none'; end if;
  if d.status in ('invite', 'play') and d.due_at <= now() then
    perform public._duel_expire(p_id);            -- trop tard : le duel expire (le résultat s'affiche chez le joueur)
    return public._duel_info(u);
  end if;
  if d.status not in ('invite', 'play') then raise exception 'duel_over'; end if;
  if d.status = 'invite' then
    if d.b <> u then raise exception 'duel_wait'; end if;
    update public.pstate set bananas = bananas - d.stake, updated_at = now() where uid = u and bananas >= d.stake;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'duel_poor'; end if;
    update public.mf_duels set b_move = p_move where id = p_id;
  elsif d.a = u then
    if d.a_move is not null then raise exception 'duel_wait'; end if;
    update public.mf_duels set a_move = p_move where id = p_id;
  else
    if d.b_move is not null then raise exception 'duel_wait'; end if;
    update public.mf_duels set b_move = p_move where id = p_id;
  end if;
  select * into d from public.mf_duels where id = p_id;
  if d.a_move is not null and d.b_move is not null then
    perform public._duel_resolve(p_id);
  else
    perform public._duel_push(case when d.a = u then d.b else d.a end, p_id, public._duel_name(u) || ' a rejoué son coup dans votre duel : à toi !');
  end if;
  return public._duel_info(u);
end $$;

create or replace function public.mf_duel_decline(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'duel_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._duel_expire(p_id); return public._duel_info(u); end if;
  if d.status <> 'invite' then raise exception 'duel_over'; end if;
  perform public._duel_end(p_id, null, false, 'declined');
  perform public._duel_push(d.a, p_id, public._duel_name(u) || ' a refusé ton duel : tes ' || d.stake || ' 🍌 te sont rendues.');
  return public._duel_info(u);
end $$;

create or replace function public.mf_duel_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_duels;
begin
  select * into d from public.mf_duels where id = p_id for update;
  if d.id is null or d.a <> u then raise exception 'duel_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._duel_expire(p_id); return public._duel_info(u); end if;
  if d.status <> 'invite' then raise exception 'duel_over'; end if;
  perform public._duel_end(p_id, null, false, 'cancelled');
  update public.mf_duels set seen_a = true, seen_b = true where id = p_id;
  return public._duel_info(u);
end $$;

revoke execute on function public._duel_can(uuid), public._duel_expire(bigint), public._duel_tick(), public._duel_tick_safe(),
  public._duel_end(bigint, uuid, boolean, text) from public, anon, authenticated;

-- 01/12/2026 vers 15 h : statistiques des duellistes (demande de Kévin : « voir qui est fort et qui est nul »)
--  - mf_duel_board() : classement de tous les potes (admin compris : il joue de vrais duels) à partir des duels terminés :
--    victoires, défaites, % de victoires, bilan en bananes, plus gros gain, série en cours, meilleure série de victoires,
--    forfaits (pas la répartition des coups : à la demande de Kévin, ce que chacun joue reste secret) ;
--    tri : bilan en bananes, puis % de victoires, puis nombre de victoires ; ceux qui n'ont pas encore joué à la fin ;
--  - _duel_info : chaque pote de la liste porte aussi le face-à-face avec moi (w = mes victoires contre lui, l = mes défaites).

create or replace function public._duel_board()
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select uid from public._duel_people()),
  res as (   -- un résultat par joueur et par duel terminé
    select d.id, d.ended_at, x.uid, d.winner = x.uid as won, d.stake, d.forfeit, d.winner <> x.uid and d.forfeit as ff
    from public.mf_duels d cross join lateral (values (d.a), (d.b)) x(uid)
    where d.status = 'done'),
  ord as (select r.*, row_number() over (partition by uid order by ended_at desc, id desc) rn,
      row_number() over (partition by uid order by ended_at, id) - row_number() over (partition by uid, won order by ended_at, id) grp from res r),
  cur as (   -- série en cours : nombre de résultats identiques au plus récent
    select f.uid, f.won as last_won,
      coalesce((select min(y.rn) from ord y where y.uid = f.uid and y.won <> f.won), (select max(z.rn) + 1 from ord z where z.uid = f.uid)) - 1 as streak
    from ord f where f.rn = 1),
  best as (select uid, max(n) as best from (select uid, grp, count(*) n from ord where won group by uid, grp) z group by uid)
  select coalesce(jsonb_agg(row order by (row->>'played')::int = 0, (row->>'net')::int desc, (row->>'pct')::numeric desc, (row->>'w')::int desc, row->>'name'), '[]'::jsonb)
  from (
    select jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
      'played', count(r.id), 'w', count(r.id) filter (where r.won), 'l', count(r.id) filter (where not r.won),
      'pct', case when count(r.id) > 0 then round(100.0 * count(r.id) filter (where r.won) / count(r.id)) else 0 end,
      'net', coalesce(sum(case when r.won then r.stake else -r.stake end), 0),
      'big', coalesce(max(case when r.won then 2 * r.stake end), 0),
      'ff', count(r.id) filter (where r.ff),
      'streak', coalesce((select case when c.last_won then c.streak else -c.streak end from cur c where c.uid = p.uid), 0),
      'best', coalesce((select b.best from best b where b.uid = p.uid), 0)) as row
    from p left join res r on r.uid = p.uid
    group by p.uid) t $$;

create or replace function public.mf_duel_board()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._duel_can(u) then raise exception 'duel_closed'; end if;
  return jsonb_build_object('board', public._duel_board(), 'me_uid', u);
end $$;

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
    'today', (select count(*) from public.mf_duels where a = p_uid and day = t and status not in ('declined', 'expired', 'cancelled')),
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
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0))
      from public.mf_duels where status = 'done' and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

revoke execute on function public._duel_board(), public._duel_info(uuid) from public, anon, authenticated;
revoke execute on function public.mf_duel_board() from public, anon;
grant execute on function public.mf_duel_board() to authenticated;

-- 01/12/2026 vers 19 h 30 : coup adverse renvoyé à l'admin dès qu'il est joué (demande de Kévin), aux autres seulement à la fin
create or replace function public._duel_pub(d public.mf_duels, p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'a', d.a, 'b', d.b, 'me_a', d.a = p_uid, 'other', case when d.a = p_uid then d.b else d.a end,
    'name', public._duel_name(case when d.a = p_uid then d.b else d.a end),
    'stake', d.stake, 'round', d.round, 'status', d.status, 'winner', d.winner, 'forfeit', d.forfeit,
    'rounds', d.rounds,
    'mine', case when d.a = p_uid then d.a_move else d.b_move end,
    'his', case when d.status = 'done' or exists(select 1 from public.admins where uid = p_uid)
      then case when d.a = p_uid then d.b_move else d.a_move end end,
    'hisDone', case when d.a = p_uid then d.b_move is not null else d.a_move is not null end,
    'dueAt', (extract(epoch from d.due_at) * 1000)::bigint,
    'at', (extract(epoch from d.created_at) * 1000)::bigint,
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end) $$;
revoke execute on function public._duel_pub(public.mf_duels, uuid) from public, anon, authenticated;

-- 01/12/2026 vers 19 h 40 : _duel_pub renvoie aussi « oa » (l'adversaire est l'admin) → phrase au hasard sur la carte de défaite (duel.js, GOD)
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
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end) $$;
revoke execute on function public._duel_pub(public.mf_duels, uuid) from public, anon, authenticated;
