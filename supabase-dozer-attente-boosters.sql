-- 03/12/2026 (migration banana_dozer_piege_attente_boosters), correction de Kévin : le piège « +1 h d'attente »
-- concerne l'attente des boosters gratuits, pas la machine. À l'avant : _cri_time(uid, -60) → le prochain booster arrive 1 h plus tard
-- (si les 3 boosters sont déjà là : 60 min retirées de la réserve de temps slot_bank). La machine n'est plus bloquée
-- (wait_until n'est plus jamais rempli ; on efface les attentes posées entre-temps).
update public.mf_dozer set wait_until = null where wait_until is not null;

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
  -- +1 h d'attente avant le prochain booster gratuit (même mécanisme que les pénalités de temps de la Criée : _cri_time)
  elsif k = 'wait' then perform public._cri_time(u, -60); txt := 'Piège : +1 h d''attente pour les boosters ⏳';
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

