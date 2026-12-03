-- 03/12/2026 (migration banana_dozer_bananes_3_5_10), demande de Kévin : cadeaux de bananes +3, +5 et +10 ;
-- le piège −10 🍌 peut faire passer le joueur sous 0 (les bananes manquantes sont retirées de son total).
-- Poids : b3 40 · b5 20 · b10 5 (mêmes places que les anciens +10 / +15 / +25). Cadeaux en attente : b15 → b5, b25 → b10.
update public.mf_dozer_cfg set weights = (weights - 'b15' - 'b25') || '{"b3":40,"b5":20,"b10":5}'::jsonb where id = 1;
alter table public.mf_dozer_cfg alter column weights set default '{"b3":40,"b5":20,"b10":5,"pack":5,"rwheel":0.5,"trap":15,"thief":9.5,"scam":5}'::jsonb;
update public.mf_dozer set gifts = (select coalesce(jsonb_agg(case x->>'t' when 'b15' then jsonb_set(x, '{t}', '"b5"') when 'b25' then jsonb_set(x, '{t}', '"b10"') else x end), '[]'::jsonb) from jsonb_array_elements(gifts) x)
where gifts::text like '%"b15"%' or gifts::text like '%"b25"%';
update public.mf_dozer set force = null where force in ('b15', 'b25');

create or replace function public._dozer_pick()
returns text language plpgsql security definer set search_path = public as $$
declare w jsonb; k text; r numeric; tot numeric := 0; ks text[] := array['b3','b5','b10','pack','rwheel','trap','thief','scam'];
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
  elsif p_action = 'jetons' then update public.mf_dozer set jetons = jetons + 20, dd = 0, day = (now() at time zone 'Europe/Paris')::date where uid = u;
  elsif p_action = 'force' then update public.mf_dozer set force = case when p_v in ('b3','b5','b10','pack','rwheel','trap','thief','scam') then p_v end where uid = u;
  elsif p_action = 'entry' then update public.mf_dozer set nb = 0 where uid = u;
  elsif p_action = 'reset' then update public.mf_dozer set jetons = 0, dd = 0, gifts = '[]'::jsonb, force = null, nb = 0 where uid = u;
  end if;
  return public._dozer_info(u);
end $$;
