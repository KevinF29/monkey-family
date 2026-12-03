-- 03/12/2026 (migration banana_dozer_compteur_gains), demande de Kévin : compteur en haut des bananes et boosters gagnés.
-- mf_dozer.g_ban (bananes des cadeaux, pièges −10 compris) et g_pack (boosters : booster offert + roulette), remis à 0 à l'entrée du jour ;
-- _dozer_info renvoie gainB / gainP (0 si l'entrée n'est pas d'aujourd'hui).
alter table public.mf_dozer add column if not exists g_ban int not null default 0, add column if not exists g_pack int not null default 0;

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
    'gainB', case when today then t.g_ban else 0 end,
    'gainP', case when today then t.g_pack else 0 end,
    'waitUntil', case when t.wait_until > now() then (extract(epoch from t.wait_until) * 1000)::bigint end,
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
  update public.mf_dozer set jetons = c.jetons, dd = 0, g_ban = 0, g_pack = 0, buys = buys + 1, day = d, nb = played + 1 where uid = u;
  perform public._dozer_log(u, 'Entrée du jour : ' || c.price || ' 🍌 → ' || c.jetons || ' jetons');
  return public._dozer_info(u);
end $$;

create or replace function public.mf_dozer_claim(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); t public.mf_dozer; g jsonb; k text; rar text; txt text; c public.mf_dozer_cfg; gb int := 0; gp int := 0;
begin
  if not public.mf_dozer_open() and not public.is_admin() then raise exception 'dozer_closed'; end if;
  select * into t from public.mf_dozer where uid = u for update;
  if t.uid is null then raise exception 'dozer_gift'; end if;
  select x into g from jsonb_array_elements(t.gifts) x where x->>'id' = p_id limit 1;
  if g is null then raise exception 'dozer_gift'; end if;
  select * into c from public.mf_dozer_cfg where id = 1;
  k := g->>'t';
  update public.mf_dozer set gifts = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(t.gifts) x where x->>'id' <> p_id) where uid = u;
  if k = 'b3' then update public.pstate set bananas = bananas + 3 where uid = u; gb := 3; txt := 'Cadeau : +3 🍌';
  elsif k = 'b5' then update public.pstate set bananas = bananas + 5 where uid = u; gb := 5; txt := 'Cadeau : +5 🍌';
  elsif k in ('b10', 'rain') then update public.pstate set bananas = bananas + 10 where uid = u; gb := 10; txt := 'Cadeau : +10 🍌';
  -- piège : −10 🍌 même si le joueur passe sous 0 (demande de Kévin, 03/12 19 h 37)
  elsif k = 'trap' then update public.pstate set bananas = bananas - 10 where uid = u; gb := -10; txt := 'Piège : −10 🍌';
  elsif k = 'thief' then update public.mf_dozer set dd = least(c.max_drop, dd + 5) where uid = u; txt := 'Piège : un singe a volé 5 lancers';
  -- +1 h d'attente avant le prochain booster gratuit (même mécanisme que les pénalités de temps de la Criée : _cri_time)
  elsif k = 'wait' then perform public._cri_time(u, -60); txt := 'Piège : +1 h d''attente pour les boosters ⏳';
  elsif k = 'scam' then txt := 'Arnaque : faux booster, le singe t''a eu 🖕';
  elsif k = 'pack' then
    update public.pstate set stock = least(99, stock + 1), next_at = case when stock + 1 >= 3 then null else next_at end, updated_at = now() where uid = u;
    txt := 'Cadeau : 1 booster'; gp := 1;
  elsif k = 'rwheel' then
    rar := (array['Légendaire','Mythique','Secret','Originel'])[1 + floor(random() * 4)::int];
    perform public._give_rpack(u, rar); gp := 1;
    txt := 'Cadeau : roulette → booster ' || rar;
    perform public._feed(jsonb_build_object('kind', 'dozer', 'uid', u, 'v', rar));
  end if;
  -- compteur « gagné aujourd'hui » (remis à 0 à l'entrée du jour ; pas compté pour un cadeau d'une ancienne entrée)
  if gb <> 0 or gp <> 0 then
    update public.mf_dozer set g_ban = case when day = (now() at time zone 'Europe/Paris')::date then g_ban else 0 end + gb,
      g_pack = case when day = (now() at time zone 'Europe/Paris')::date then g_pack else 0 end + gp where uid = u;
  end if;
  perform public._dozer_log(u, txt);
  return jsonb_build_object('t', k, 'rarity', rar, 'info', public._dozer_info(u));
end $$;


-- 03/12/2026 (migration banana_dozer_entree_15), demande de Kévin : entrée à 15 🍌 (toujours 20 jetons).
update public.mf_dozer_cfg set price = 15 where id = 1;
alter table public.mf_dozer_cfg alter column price set default 15;

-- 03/12/2026 (migration banana_dozer_60_lancers), demande de Kévin : 60 pièces lâchées au plus par entrée (au lieu de 45) → 4 cadeaux avec every = 15.
update public.mf_dozer_cfg set max_drop = 60 where id = 1;
alter table public.mf_dozer_cfg alter column max_drop set default 60;

-- 03/12/2026 (migration banana_dozer_100_lancers), demande de Kévin : 100 pièces lâchées au plus par entrée → 6 cadeaux avec every = 15.
update public.mf_dozer_cfg set max_drop = 100 where id = 1;
alter table public.mf_dozer_cfg alter column max_drop set default 100;
