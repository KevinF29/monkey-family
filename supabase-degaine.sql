-- Monkey Family — La Dégaine (duel de western entre potes : le plus rapide à dégainer rafle les bananes)
-- À lancer une seule fois dans Supabase. Ne touche à aucune table existante :
-- crée mf_deg_cfg, mf_degaines, les fonctions mf_deg_* / _deg_* et une tâche pg_cron « mf-degaine » (délais).
-- Réutilise du Duel (supabase-duel.sql, déjà installé) : mf_seen (présence), _duel_name, _duel_today, _duel_people.
-- Le jeu reste visible par l'admin seulement tant que mf_deg_cfg.open = false. Jeu de l'Arène, toujours là (id 'degaine').
--
-- Règles (idée de Kévin le 02/12/2026 ; réglages repris du Duel, modifiables dans mf_deg_cfg) :
--  - on défie un pote avec une mise (5, 10, 25 ou 50 🍌), retirée tout de suite, et on joue son face-à-face aussitôt ;
--  - le serveur tire UN délai au hasard (2 à 6 s) au moment du défi : le même pour les deux joueurs, révélé à chacun
--    seulement quand il lance son face-à-face (équitable en asynchrone) ;
--  - le pote a 6 h pour relever le défi (sa mise est retirée quand il lance son face-à-face) ou refuser ;
--    refus ou pas de réponse : mise rendue, le duel ne compte pas dans la limite du jour ;
--  - meilleur temps de réaction = victoire, le gagnant rafle les deux mises ;
--    toucher avant le signal (ou en moins de 100 ms, anticipation) = faux départ = défaite ;
--    pas de tir dans les 2 s après le signal = « trop lent » (compté 2 000 ms) ;
--    quitter un face-à-face lancé = faux départ (pas de seconde chance : le délai est connu une fois lancé) ;
--  - deux faux départs ou temps identiques : match nul, chacun récupère sa mise ;
--  - 3 duels lancés par jour (heure de Paris), un seul duel en cours entre deux mêmes potes ;
--  - l'admin joue comme tout le monde, mais n'apparaît pas dans le fil d'actu (_feed).
-- Contrôle : le serveur note l'heure de départ de chaque face-à-face ; un temps annoncé impossible (tir reçu avant
-- départ + délai + temps annoncé) est compté comme faux départ.

create table if not exists public.mf_deg_cfg (
  id int primary key default 1 check (id = 1),
  open boolean not null default false,
  tiers int[] not null default '{5,10,25,50}',
  wait_min int not null default 360,           -- délai pour relever le défi (6 h)
  per_day int not null default 3,              -- duels lancés par jour et par joueur
  min_ms int not null default 2000,            -- délai du signal : entre min_ms…
  max_ms int not null default 6000,            -- …et max_ms
  slow_ms int not null default 2000,           -- pas de tir après ce temps = trop lent (temps compté = slow_ms)
  floor_ms int not null default 100,           -- en dessous : anticipation = faux départ
  grace_s int not null default 60,             -- face-à-face lancé sans tir après délai + slow_ms + grace_s : abandon = faux départ
  online_s int not null default 120,
  push boolean not null default true
);
alter table public.mf_deg_cfg enable row level security;   -- aucune politique : on passe uniquement par les fonctions
insert into public.mf_deg_cfg(id) values (1) on conflict do nothing;

create table if not exists public.mf_degaines (
  id bigserial primary key,
  a uuid not null,                             -- défieur
  b uuid not null,                             -- défié
  stake int not null,
  delay_ms int not null,                       -- délai du signal, le même pour les deux (secret tant qu'on n'a pas lancé son face-à-face)
  a_start timestamptz,                         -- départ du face-à-face de chacun (heure du serveur)
  b_start timestamptz,
  a_ms int,                                    -- temps de réaction (-1 = faux départ / abandon), secret pour l'autre jusqu'à la fin
  b_ms int,
  status text not null default 'invite',       -- invite (le défié n'a pas lancé) / play (les deux ont lancé) / done / draw / declined / expired
  winner uuid,
  day date not null,
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  ended_at timestamptz,
  seen_a boolean not null default false,
  seen_b boolean not null default false,
  check (a <> b)
);
alter table public.mf_degaines enable row level security;
create index if not exists mf_degaines_a on public.mf_degaines(a, created_at desc);
create index if not exists mf_degaines_b on public.mf_degaines(b, created_at desc);
create index if not exists mf_degaines_live on public.mf_degaines(due_at) where status in ('invite', 'play');

create or replace function public._deg_push(p_uid uuid, p_id bigint, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.mf_push_queue(uid, title, body, tag)
  select p_uid, 'La Dégaine 🤠', p_body, 'deg-' || p_id
  where (select push from public.mf_deg_cfg where id = 1) $$;

create or replace function public._deg_t(p_ms int) returns text language sql immutable as $$
  select case when p_ms is null then '?' when p_ms < 0 then 'faux départ' else p_ms || ' ms' end $$;

-- le joueur peut-il ouvrir le jeu ? (caché : l'admin, ou un pote qui a un duel en cours / un résultat à voir avec lui)
create or replace function public._deg_can(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select open from public.mf_deg_cfg where id = 1), false) and public._casino_on('degaine')
    or exists(select 1 from public.admins where uid = p_uid)
    or exists(select 1 from public.mf_degaines d where (d.a = p_uid or d.b = p_uid)
      and (d.status in ('invite', 'play') or (d.a = p_uid and not d.seen_a) or (d.b = p_uid and not d.seen_b))) $$;

create or replace function public.mf_deg_open()
returns boolean language sql security definer set search_path = public as $$
  select auth.uid() is not null and public._deg_can(auth.uid()) $$;

-- fin : p_win = gagnant ; null + 'draw' = nul (mises rendues) ; null + 'declined'/'expired' = annulé (mise du défieur rendue)
create or replace function public._deg_end(p_id bigint, p_win uuid, p_status text default 'done')
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_degaines; lose uuid; wm int; lm int;
begin
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  if p_win is not null then
    lose := case when p_win = d.a then d.b else d.a end;
    wm := case when p_win = d.a then d.a_ms else d.b_ms end;
    lm := case when p_win = d.a then d.b_ms else d.a_ms end;
    update public.pstate set bananas = bananas + 2 * d.stake, updated_at = now() where uid = p_win;
    update public.mf_degaines set status = 'done', winner = p_win, ended_at = now() where id = p_id;
    perform public._deg_push(p_win, p_id, case when lm < 0
      then public._duel_name(lose) || ' a fait un faux départ : tu gagnes la Dégaine, +' || (2 * d.stake) || ' 🍌 !'
      else 'Tu as dégainé plus vite que ' || public._duel_name(lose) || ' (' || wm || ' ms contre ' || lm || ' ms) : +' || (2 * d.stake) || ' 🍌 !' end);
    perform public._deg_push(lose, p_id, case when lm < 0
      then 'Faux départ contre ' || public._duel_name(p_win) || ' : Dégaine perdue (-' || d.stake || ' 🍌).'
      else public._duel_name(p_win) || ' a dégainé plus vite que toi (' || wm || ' ms contre ' || lm || ' ms) : -' || d.stake || ' 🍌. Prends ta revanche !' end);
    if (select open from public.mf_deg_cfg where id = 1) then
      perform public._feed(jsonb_build_object('kind', 'degaine', 'uid', p_win, 'with', lose, 'v', 2 * d.stake, 'wm', wm, 'lm', lm));
    end if;
  elsif p_status = 'draw' then
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid in (d.a, d.b);
    update public.mf_degaines set status = 'draw', ended_at = now() where id = p_id;
    perform public._deg_push(d.a, p_id, 'Match nul contre ' || public._duel_name(d.b) || ' (' || public._deg_t(d.a_ms) || ' partout) : mises rendues.');
    perform public._deg_push(d.b, p_id, 'Match nul contre ' || public._duel_name(d.a) || ' (' || public._deg_t(d.b_ms) || ' partout) : mises rendues.');
  else
    -- refusé / expiré : le défié n'a rien misé (il mise en lançant son face-à-face)
    update public.pstate set bananas = bananas + d.stake, updated_at = now() where uid = d.a;
    update public.mf_degaines set status = p_status, ended_at = now(), seen_b = true where id = p_id;
  end if;
end $$;

-- les deux ont tiré : on compare
create or replace function public._deg_resolve(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare d public.mf_degaines;
begin
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') or d.a_ms is null or d.b_ms is null then return; end if;
  if d.a_ms = d.b_ms then perform public._deg_end(p_id, null, 'draw');              -- deux faux départs ou même temps
  elsif d.a_ms < 0 then perform public._deg_end(p_id, d.b);
  elsif d.b_ms < 0 then perform public._deg_end(p_id, d.a);
  elsif d.a_ms < d.b_ms then perform public._deg_end(p_id, d.a);
  else perform public._deg_end(p_id, d.b); end if;
end $$;

-- délais d'un duel : face-à-face abandonné → faux départ ; invitation sans réponse → expirée
create or replace function public._deg_expire(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare c public.mf_deg_cfg; d public.mf_degaines; lim interval;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.status not in ('invite', 'play') then return; end if;
  lim := make_interval(secs => (d.delay_ms + c.slow_ms) / 1000.0 + c.grace_s);
  if d.a_ms is null and d.a_start is not null and d.a_start + lim <= now() then
    update public.mf_degaines set a_ms = -1 where id = p_id; end if;
  if d.b_ms is null and d.b_start is not null and d.b_start + lim <= now() then
    update public.mf_degaines set b_ms = -1 where id = p_id; end if;
  select * into d from public.mf_degaines where id = p_id;
  if d.a_ms is not null and d.b_ms is not null then perform public._deg_resolve(p_id); return; end if;
  if d.status = 'invite' and d.due_at <= now() then
    perform public._deg_end(p_id, null, 'expired');
    perform public._deg_push(d.a, p_id, public._duel_name(d.b) || ' n''a pas relevé ta Dégaine à temps : tes ' || d.stake || ' 🍌 te sont rendues.');
    perform public._deg_push(d.b, p_id, 'La Dégaine de ' || public._duel_name(d.a) || ' a expiré.');
  end if;
end $$;

create or replace function public._deg_tick()
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mf_deg_tick')) then return; end if;
  for r in select id from public.mf_degaines where status in ('invite', 'play') order by id loop
    perform public._deg_expire(r.id);
  end loop;
end $$;

create or replace function public._deg_tick_safe()
returns void language plpgsql security definer set search_path = public as $$
begin
  begin perform public._deg_tick(); exception when others then null; end;
end $$;

-- ce que voit un joueur d'un duel : son temps toujours, celui de l'autre et le délai seulement à la fin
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
    'endAt', case when d.ended_at is not null then (extract(epoch from d.ended_at) * 1000)::bigint end) $$;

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
    'slowMs', c.slow_ms, 'floorMs', c.floor_ms,
    'today', (select count(*) from public.mf_degaines where a = p_uid and day = t and status not in ('declined', 'expired')),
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
    'stats', (select jsonb_build_object('w', count(*) filter (where winner = p_uid), 'l', count(*) filter (where winner is not null and winner <> p_uid),
        'net', coalesce(sum(case when winner = p_uid then stake when winner is not null then -stake else 0 end), 0),
        'best', min(case when a = p_uid then a_ms else b_ms end) filter (where (case when a = p_uid then a_ms else b_ms end) > 0))
      from public.mf_degaines where status in ('done', 'draw') and (a = p_uid or b = p_uid)),
    'results', coalesce(res, '[]'::jsonb),
    'me_uid', p_uid,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'state', public._state(p_uid));
end $$;

-- invitations en attente (appelé chaque minute par l'appli ; la présence est déjà notée par mf_duel_ping)
create or replace function public.mf_deg_ping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._deg_can(u) then return jsonb_build_object('open', false); end if;
  perform public._deg_tick_safe();
  return jsonb_build_object('open', true,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', public._duel_name(d.a), 'stake', d.stake,
        'dueAt', (extract(epoch from d.due_at) * 1000)::bigint) order by d.id), '[]'::jsonb)
      from public.mf_degaines d where d.b = u and d.status = 'invite'),
    'results', (select count(*) from public.mf_degaines d where d.status not in ('invite', 'play')
      and ((d.a = u and not d.seen_a) or (d.b = u and not d.seen_b))));
end $$;

create or replace function public.mf_deg_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._deg_can(u) then raise exception 'deg_closed'; end if;
  insert into public.mf_seen(uid, at) values (u, now()) on conflict (uid) do update set at = now();
  perform public._deg_tick_safe();
  return public._deg_info(u);
end $$;

-- défier un pote : crée le duel, tire le délai commun et lance tout de suite le face-à-face du défieur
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
  select count(*) into n from public.mf_degaines where a = u and day = public._duel_today() and status not in ('declined', 'expired');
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

-- le défié relève le défi : sa mise est retirée et son face-à-face commence (même délai que le défieur)
create or replace function public.mf_deg_start(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_deg_cfg; d public.mf_degaines; n int;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'deg_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._deg_expire(p_id); return public._deg_info(u); end if;
  if d.status <> 'invite' then raise exception 'deg_over'; end if;
  update public.pstate set bananas = bananas - d.stake, updated_at = now() where uid = u and bananas >= d.stake;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'deg_poor'; end if;
  update public.mf_degaines set b_start = now(), status = 'play' where id = p_id;
  return public._deg_info(u) || jsonb_build_object('go', jsonb_build_object('id', p_id, 'delay', d.delay_ms, 'slow', c.slow_ms));
end $$;

-- tir : p_ms = temps mesuré par l'appli (-1 = touché avant le signal)
create or replace function public.mf_deg_shoot(p_id bigint, p_ms int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_deg_cfg; d public.mf_degaines; st timestamptz; el numeric; v int; side_a boolean;
begin
  select * into c from public.mf_deg_cfg where id = 1;
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or (d.a <> u and d.b <> u) then raise exception 'deg_none'; end if;
  side_a := d.a = u;
  st := case when side_a then d.a_start else d.b_start end;
  if st is null then raise exception 'deg_none'; end if;
  if d.status not in ('invite', 'play') or (case when side_a then d.a_ms else d.b_ms end) is not null then raise exception 'deg_shot'; end if;
  el := extract(epoch from now() - st) * 1000;
  if p_ms is null or p_ms < 0 or p_ms < c.floor_ms then v := -1;                          -- faux départ / anticipation
  elsif el > d.delay_ms + c.slow_ms + c.grace_s * 1000 then v := -1;                     -- face-à-face abandonné
  elsif el + 300 < d.delay_ms + least(p_ms, c.slow_ms) then v := -1;                     -- temps impossible (tir reçu trop tôt)
  else v := least(p_ms, c.slow_ms); end if;
  if side_a then update public.mf_degaines set a_ms = v where id = p_id;
  else update public.mf_degaines set b_ms = v where id = p_id; end if;
  perform public._deg_resolve(p_id);
  return public._deg_info(u) || jsonb_build_object('shot', jsonb_build_object('id', p_id, 'ms', v));
end $$;

create or replace function public.mf_deg_decline(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d public.mf_degaines;
begin
  select * into d from public.mf_degaines where id = p_id for update;
  if d.id is null or d.b <> u then raise exception 'deg_none'; end if;
  if d.status = 'invite' and d.due_at <= now() then perform public._deg_expire(p_id); return public._deg_info(u); end if;
  if d.status <> 'invite' then raise exception 'deg_over'; end if;
  perform public._deg_end(p_id, null, 'declined');
  perform public._deg_push(d.a, p_id, public._duel_name(u) || ' a refusé ta Dégaine : tes ' || d.stake || ' 🍌 te sont rendues.');
  return public._deg_info(u);
end $$;

create or replace function public.mf_deg_seen(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  update public.mf_degaines set seen_a = seen_a or a = u, seen_b = seen_b or b = u
    where id = p_id and status not in ('invite', 'play') and (a = u or b = u);
  return public._deg_info(u);
end $$;

-- classement des pistoleros : bilan en bananes, puis meilleur temps
create or replace function public._deg_board()
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select uid from public._duel_people()),
  res as (
    select d.id, x.uid, x.ms, d.status, d.winner, d.stake
    from public.mf_degaines d cross join lateral (values (d.a, d.a_ms), (d.b, d.b_ms)) x(uid, ms)
    where d.status in ('done', 'draw'))
  select coalesce(jsonb_agg(row order by (row->>'played')::int = 0, (row->>'net')::int desc, (row->>'best')::int nulls last, row->>'name'), '[]'::jsonb)
  from (
    select jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
      'played', count(r.id), 'w', count(r.id) filter (where r.winner = p.uid),
      'l', count(r.id) filter (where r.winner is not null and r.winner <> p.uid),
      'net', coalesce(sum(case when r.winner = p.uid then r.stake when r.winner is not null then -r.stake else 0 end), 0),
      'best', min(r.ms) filter (where r.ms > 0),
      'avg', round(avg(r.ms) filter (where r.ms > 0)),
      'fd', count(r.id) filter (where r.ms < 0)) as row
    from p left join res r on r.uid = p.uid
    group by p.uid) t $$;

create or replace function public.mf_deg_board()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public._deg_can(u) then raise exception 'deg_closed'; end if;
  return jsonb_build_object('board', public._deg_board(), 'me_uid', u);
end $$;

-- admin : 'open' / 'close', 'bananas' (+50 🍌 pour soi), 'expire' (fait expirer ses invitations en cours, pour tester)
create or replace function public.mf_deg_admin(p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); r record;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_action = 'open' then update public.mf_deg_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_deg_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'expire' then
    update public.mf_degaines set due_at = now() where status = 'invite' and (a = u or b = u);
    for r in select id from public.mf_degaines where status = 'invite' and (a = u or b = u) loop perform public._deg_expire(r.id); end loop;
  end if;
  return public._deg_info(u);
end $$;

revoke execute on function public._deg_push(uuid, bigint, text), public._deg_t(int), public._deg_can(uuid), public._deg_end(bigint, uuid, text),
  public._deg_resolve(bigint), public._deg_expire(bigint), public._deg_tick(), public._deg_tick_safe(),
  public._deg_pub(public.mf_degaines, uuid), public._deg_info(uuid), public._deg_board()
  from public, anon, authenticated;
revoke execute on function public.mf_deg_open(), public.mf_deg_ping(), public.mf_deg_status(), public.mf_deg_challenge(uuid, int),
  public.mf_deg_start(bigint), public.mf_deg_shoot(bigint, int), public.mf_deg_decline(bigint), public.mf_deg_seen(bigint),
  public.mf_deg_board(), public.mf_deg_admin(text) from public, anon;
grant execute on function public.mf_deg_open(), public.mf_deg_ping(), public.mf_deg_status(), public.mf_deg_challenge(uuid, int),
  public.mf_deg_start(bigint), public.mf_deg_shoot(bigint, int), public.mf_deg_decline(bigint), public.mf_deg_seen(bigint),
  public.mf_deg_board(), public.mf_deg_admin(text) to authenticated;

select cron.schedule('mf-degaine', '* * * * *', 'select public._deg_tick()');
