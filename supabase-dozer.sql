-- Monkey Family — Banana Dozer (coin dozer 3D du Casino : on lâche des pièces, un pousseur les fait tomber, des cadeaux tombent aussi)
-- À lancer une seule fois dans Supabase. Ne touche à aucune table existante :
-- crée deux tables (mf_dozer, mf_dozer_cfg) et les fonctions mf_dozer_* / _dozer_*.
-- Jeu fixe du Casino (hors rotation : 'dozer' n'est ni dans pool ni dans arena_pool).
--
-- Règles (réglables dans mf_dozer_cfg) :
--  - entrée : 20 🍌 → 20 jetons, UNE FOIS PAR JOUR (heure de Paris, depuis le 03/12) ; seulement quand on n'a plus de jeton
--  - chaque pièce lâchée coûte 1 jeton ; chaque pièce qui tombe à l'avant rend 1 jeton
--  - la physique tourne sur le téléphone : la page envoie par paquets les pièces lâchées et gagnées (mf_dozer_sync) ;
--    le serveur refuse de lâcher plus de jetons qu'on n'en a, et plafonne les pièces gagnées
--    (jamais plus que les pièces lâchées + 12 par pluie de pièces + une marge de départ)
--  - toutes les 15 pièces lâchées, le SERVEUR crée un cadeau et tire son contenu :
--      +10 🍌 45 % · +15 🍌 30 % · pluie de 12 pièces 20 % · booster 4,5 % · roulette des boosters de rareté 0,5 %
--    le cadeau tombe sur le plateau ; s'il tombe à l'avant, la page le réclame (mf_dozer_claim) et le serveur paie
--  - roulette : Légendaire, Mythique, Secret ou Originel, 1 chance sur 4 chacun (comme au Plinko et au Coffre)

create table if not exists public.mf_dozer (
  uid uuid primary key,
  jetons int not null default 0,
  dropped bigint not null default 0,   -- pièces lâchées depuis toujours
  won bigint not null default 0,       -- pièces tombées à l'avant depuis toujours
  spawned int not null default 0,      -- cadeaux créés (= dropped / every, arrondi en dessous)
  rains int not null default 0,        -- pluies de pièces gagnées (12 pièces de plus sur le plateau chacune)
  buys int not null default 0,         -- entrées payées
  gifts jsonb not null default '[]'::jsonb,   -- cadeaux sur le plateau, pas encore tombés : [{id, t}]
  force text,                          -- admin : contenu du prochain cadeau
  hist jsonb not null default '[]'::jsonb     -- 10 derniers événements (texte)
);
alter table public.mf_dozer enable row level security;   -- aucune politique : on passe uniquement par les fonctions

create table if not exists public.mf_dozer_cfg (
  id int primary key default 1 check (id = 1),
  open boolean not null default false,
  price int not null default 20,
  jetons int not null default 20,
  every int not null default 15,
  weights jsonb not null default '{"b10":45,"b15":30,"rain":20,"pack":4.5,"rwheel":0.5}'::jsonb,
  slack int not null default 100,       -- pièces du plateau de départ qui peuvent tomber sans avoir été lâchées
  max_win int not null default 60,     -- pièces gagnées au plus par envoi
  max_jetons int not null default 500
);
alter table public.mf_dozer_cfg enable row level security;
insert into public.mf_dozer_cfg(id) values (1) on conflict do nothing;

create or replace function public._dozer_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_dozer_cfg; t public.mf_dozer;
begin
  select * into c from public.mf_dozer_cfg where id = 1;
  select * into t from public.mf_dozer where uid = p_uid;
  return jsonb_build_object(
    'open', c.open, 'price', c.price, 'start', c.jetons, 'every', c.every, 'weights', c.weights,
    'jetons', t.jetons, 'dropped', t.dropped, 'won', t.won,
    'next', c.every - (t.dropped % c.every),
    'gifts', t.gifts, 'hist', t.hist,
    'force', case when public.is_admin() then t.force end,
    'state', public._state(p_uid));
end $$;

create or replace function public._dozer_log(p_uid uuid, txt text)
returns void language sql security definer set search_path = public as $$
  update public.mf_dozer set hist = (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select x from jsonb_array_elements(jsonb_build_array(txt) || hist) with ordinality a(x, o) order by o limit 10) z)
  where uid = p_uid $$;

-- tirage pondéré du contenu d'un cadeau
create or replace function public._dozer_pick()
returns text language plpgsql security definer set search_path = public as $$
declare w jsonb; k text; r numeric; tot numeric := 0;
begin
  select weights into w from public.mf_dozer_cfg where id = 1;
  foreach k in array array['b10','b15','rain','pack','rwheel'] loop tot := tot + coalesce((w->>k)::numeric, 0); end loop;
  r := random() * tot;
  foreach k in array array['b10','b15','rain','pack','rwheel'] loop
    r := r - coalesce((w->>k)::numeric, 0);
    if r < 0 then return k; end if;
  end loop;
  return 'b10';
end $$;

create or replace function public.mf_dozer_open()
returns boolean language sql security definer set search_path = public as $$
  select coalesce((select open from public.mf_dozer_cfg where id = 1), false) and public._casino_on('dozer') $$;

create or replace function public.mf_dozer_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  return public._dozer_info(u);
end $$;

-- entrée : 20 🍌 → 20 jetons (seulement quand il ne reste plus de jeton)
create or replace function public.mf_dozer_buy()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_dozer_cfg; t public.mf_dozer; s public.pstate;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  select * into t from public.mf_dozer where uid = u for update;
  select * into c from public.mf_dozer_cfg where id = 1;
  if t.jetons > 0 then raise exception 'dozer_has_jetons'; end if;
  select * into s from public.pstate where uid = u for update;
  if s.bananas < c.price then raise exception 'no_bananas'; end if;
  update public.pstate set bananas = bananas - c.price where uid = u;
  update public.mf_dozer set jetons = c.jetons, buys = buys + 1 where uid = u;
  perform public._dozer_log(u, 'Entrée : ' || c.price || ' 🍌 → ' || c.jetons || ' jetons');
  return public._dozer_info(u);
end $$;

-- la page envoie les pièces lâchées et gagnées depuis le dernier envoi ; le serveur crée les cadeaux
create or replace function public.mf_dozer_sync(p_drop int, p_win int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_dozer_cfg; t public.mf_dozer; w int; nd bigint; sp int; i int; k text; nw jsonb := '[]'::jsonb; g jsonb;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  if p_drop is null or p_win is null or p_drop < 0 or p_win < 0 or p_drop > 300 then raise exception 'dozer_bad'; end if;
  select * into c from public.mf_dozer_cfg where id = 1;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  select * into t from public.mf_dozer where uid = u for update;
  nd := t.dropped + p_drop;
  -- pièces gagnées plafonnées : jamais plus que ce qui a pu entrer sur le plateau
  w := least(p_win, c.max_win, greatest(0, (nd + 12 * t.rains + c.slack - t.won)::int));
  if t.jetons + w - p_drop < 0 then raise exception 'dozer_jetons'; end if;
  sp := (nd / c.every)::int;
  g := t.gifts;
  for i in t.spawned + 1 .. sp loop
    k := coalesce(t.force, public._dozer_pick()); t.force := null;
    nw := nw || jsonb_build_object('id', substr(md5(random()::text || clock_timestamp()::text), 1, 10), 't', k);
  end loop;
  g := g || nw;
  -- au plus 40 cadeaux en attente (les plus anciens sont oubliés)
  if jsonb_array_length(g) > 40 then
    g := (select jsonb_agg(x order by o) from jsonb_array_elements(g) with ordinality a(x, o) where o > jsonb_array_length(g) - 40);
  end if;
  update public.mf_dozer set dropped = nd, won = won + w, spawned = greatest(spawned, sp),
    jetons = least(c.max_jetons, jetons + w - p_drop), gifts = g, force = t.force where uid = u;
  return public._dozer_info(u) || jsonb_build_object('new', nw, 'win', w);
end $$;

-- un cadeau est tombé à l'avant : le serveur paie ce qu'il avait tiré
create or replace function public.mf_dozer_claim(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); t public.mf_dozer; g jsonb; k text; rar text; txt text;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  select * into t from public.mf_dozer where uid = u for update;
  if t.uid is null then raise exception 'dozer_gift'; end if;
  select x into g from jsonb_array_elements(t.gifts) x where x->>'id' = p_id limit 1;
  if g is null then raise exception 'dozer_gift'; end if;
  k := g->>'t';
  update public.mf_dozer set gifts = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(t.gifts) x where x->>'id' <> p_id) where uid = u;
  if k = 'b10' then update public.pstate set bananas = bananas + 10 where uid = u; txt := 'Cadeau : +10 🍌';
  elsif k = 'b15' then update public.pstate set bananas = bananas + 15 where uid = u; txt := 'Cadeau : +15 🍌';
  elsif k = 'rain' then update public.mf_dozer set rains = rains + 1 where uid = u; txt := 'Cadeau : pluie de pièces';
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

-- un cadeau est tombé sur le côté : il disparaît sans rien rapporter
create or replace function public.mf_dozer_lost(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  update public.mf_dozer set gifts = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(gifts) x where x->>'id' <> p_id) where uid = u;
  return public._dozer_info(u);
end $$;

-- admin : 'open' / 'close', 'bananas' (+50 🍌), 'jetons' (+20 jetons pour soi), 'force' (p_v = contenu du prochain cadeau, vide = hasard), 'reset' (jetons et cadeaux remis à zéro)
create or replace function public.mf_dozer_admin(p_action text, p_v text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into public.mf_dozer(uid) values (u) on conflict do nothing;
  if p_action = 'open' then update public.mf_dozer_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_dozer_cfg set open = false where id = 1;
  elsif p_action = 'bananas' then update public.pstate set bananas = bananas + 50 where uid = u;
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20 where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b10','b15','rain','pack','rwheel') then p_v end where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, gifts = '[]'::jsonb, force = null where uid = u;
  end if;
  return public._dozer_info(u);
end $$;

revoke execute on function public._dozer_info(uuid), public._dozer_log(uuid, text), public._dozer_pick() from public, anon, authenticated;
revoke execute on function public.mf_dozer_open(), public.mf_dozer_status(), public.mf_dozer_buy(), public.mf_dozer_sync(int, int),
  public.mf_dozer_claim(text), public.mf_dozer_lost(text), public.mf_dozer_admin(text, text) from public, anon;
grant execute on function public.mf_dozer_open(), public.mf_dozer_status(), public.mf_dozer_buy(), public.mf_dozer_sync(int, int),
  public.mf_dozer_claim(text), public.mf_dozer_lost(text), public.mf_dozer_admin(text, text) to authenticated;

-- 03/12/2026 (migration banana_dozer_une_entree_par_jour) : une seule entrée par jour (heure de Paris), demande de Kévin
alter table public.mf_dozer add column if not exists day date, add column if not exists nb int not null default 0;
alter table public.mf_dozer_cfg add column if not exists per_day int not null default 1;
-- _dozer_info renvoie en plus perDay, left (entrées restantes aujourd'hui), nextDay (minuit suivant, ms), now ;
-- mf_dozer_buy refuse avec 'dozer_limit' quand l'entrée du jour est déjà prise ; mf_dozer_admin('entry') la rend à l'admin.

create or replace function public._dozer_info(p_uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.mf_dozer_cfg; t public.mf_dozer; d date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into c from public.mf_dozer_cfg where id = 1;
  select * into t from public.mf_dozer where uid = p_uid;
  return jsonb_build_object(
    'open', c.open, 'price', c.price, 'start', c.jetons, 'every', c.every, 'weights', c.weights, 'perDay', c.per_day,
    'left', greatest(0, c.per_day - case when t.day = d then t.nb else 0 end),
    'nextDay', (extract(epoch from ((d + 1)::timestamp at time zone 'Europe/Paris')) * 1000)::bigint,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'jetons', t.jetons, 'dropped', t.dropped, 'won', t.won,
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
  if t.jetons > 0 then raise exception 'dozer_has_jetons'; end if;
  played := case when t.day = d then t.nb else 0 end;
  if played >= c.per_day then raise exception 'dozer_limit'; end if;
  select * into s from public.pstate where uid = u for update;
  if s.bananas < c.price then raise exception 'no_bananas'; end if;
  update public.pstate set bananas = bananas - c.price where uid = u;
  update public.mf_dozer set jetons = c.jetons, buys = buys + 1, day = d, nb = played + 1 where uid = u;
  perform public._dozer_log(u, 'Entrée du jour : ' || c.price || ' 🍌 → ' || c.jetons || ' jetons');
  return public._dozer_info(u);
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
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20 where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b10','b15','rain','pack','rwheel') then p_v end where uid = u;
  elsif p_action = 'entry' then update public.mf_dozer set nb = 0 where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, gifts = '[]'::jsonb, force = null, nb = 0 where uid = u;
  end if;
  return public._dozer_info(u);
end $$;

-- 03/12/2026 vers 0 h 50 (demande de Kévin) : le Banana Dozer passe dans la rotation des jeux du jour du Casino
update public.mf_casino_cfg set pool = array_append(pool, 'dozer') where id = 1 and not ('dozer' = any(pool));
