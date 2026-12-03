-- 03/12/2026 (migration banana_dozer_cadeaux), demande de Kévin : revoir les cadeaux, ajouter des cadeaux piégés, enlever la pluie de pièces.
-- Nouveaux cadeaux (poids dans mf_dozer_cfg.weights) :
--   b10 +10 🍌 40 · b15 +15 🍌 20 · b25 +25 🍌 5 · pack 1 booster 5 · rwheel roulette rareté 0,5
--   trap  piège −10 🍌 (jamais sous 0) 20 · thief piège : un singe vole 5 lancers 9,5
-- Les pièges ont la même boîte qu'un cadeau de bananes (dozer.js) : on ne les reconnaît qu'en tombant.
-- La pluie de pièces disparaît ; les pluies encore en attente deviennent des +10 🍌.

update public.mf_dozer_cfg set weights = '{"b10":40,"b15":20,"b25":5,"pack":5,"rwheel":0.5,"trap":20,"thief":9.5}'::jsonb where id = 1;
alter table public.mf_dozer_cfg alter column weights set default '{"b10":40,"b15":20,"b25":5,"pack":5,"rwheel":0.5,"trap":20,"thief":9.5}'::jsonb;

update public.mf_dozer set gifts = (select coalesce(jsonb_agg(case when x->>'t' = 'rain' then jsonb_set(x, '{t}', '"b10"') else x end), '[]'::jsonb) from jsonb_array_elements(gifts) x)
where gifts @> '[{"t":"rain"}]';
update public.mf_dozer set force = null where force = 'rain';

create or replace function public._dozer_pick()
returns text language plpgsql security definer set search_path = public as $$
declare w jsonb; k text; r numeric; tot numeric := 0; ks text[] := array['b10','b15','b25','pack','rwheel','trap','thief'];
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
  if k = 'b10' then update public.pstate set bananas = bananas + 10 where uid = u; txt := 'Cadeau : +10 🍌';
  elsif k = 'b15' then update public.pstate set bananas = bananas + 15 where uid = u; txt := 'Cadeau : +15 🍌';
  elsif k = 'b25' then update public.pstate set bananas = bananas + 25 where uid = u; txt := 'Cadeau : +25 🍌';
  elsif k = 'rain' then update public.pstate set bananas = bananas + 10 where uid = u; txt := 'Cadeau : +10 🍌';
  elsif k = 'trap' then update public.pstate set bananas = greatest(0, bananas - 10) where uid = u; txt := 'Piège : −10 🍌';
  elsif k = 'thief' then update public.mf_dozer set dd = least(c.max_drop, dd + 5) where uid = u; txt := 'Piège : un singe a volé 5 lancers';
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
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20, dd = 0, day = (now() at time zone 'Europe/Paris')::date where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b10','b15','b25','pack','rwheel','trap','thief') then p_v end where uid = u;
  elsif p_action = 'entry' then update public.mf_dozer set nb = 0 where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, dd = 0, gifts = '[]'::jsonb, force = null, nb = 0 where uid = u;
  end if;
  return public._dozer_info(u);
end $$;
