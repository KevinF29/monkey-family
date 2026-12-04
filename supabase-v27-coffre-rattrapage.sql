-- Coffre du Temple : rattrapage de jours manqués (ex. : un joueur arrivé après le lancement).
-- mf_chest_catchup(uid, days) : jours passés que le joueur peut encore ouvrir, du plus ancien au plus récent,
-- AVANT le coffre du jour. Le niveau suit la série comme d'habitude (02/12 bois → 03/12 fer → aujourd'hui bronze).
-- Ajout : insert into public.mf_chest_catchup(uid, days) values ('<uid>', array['2026-12-02','2026-12-03']::date[])
--         on conflict (uid) do update set days = excluded.days;

create table if not exists public.mf_chest_catchup(
  uid uuid primary key references auth.users(id) on delete cascade,
  days date[] not null default '{}'
);
alter table public.mf_chest_catchup enable row level security;  -- pas de politique : accès par les fonctions

-- jour du coffre à ouvrir : le plus ancien jour de rattrapage pas encore ouvert, sinon aujourd'hui
create or replace function public._chest_day(p_uid uuid)
returns date language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select min(x) from public.mf_chest_catchup c, unnest(c.days) x
    where c.uid = p_uid and x < public._chest_today()
      and not exists (select 1 from public.mf_chest_claims k where k.uid = p_uid and k.day = x)
  ), public._chest_today())
$$;
revoke all on function public._chest_day(uuid) from public, anon, authenticated;

-- état du coffre : identique, mais pour le jour donné par _chest_day ; 'catchup' = vrai pour un jour de rattrapage
create or replace function public._chest_status(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare d date := public._chest_day(p_uid); c public.mf_chest_cfg; adm boolean := public.is_admin();
        c_today public.mf_chest_claims; tier int; streak int := 0; dd date; track jsonb := '[]'::jsonb; k int;
begin
  select * into c from public.mf_chest_cfg where id = 1;
  select * into c_today from public.mf_chest_claims where uid = p_uid and day = d;
  tier := coalesce(c_today.tier, public._chest_tier(p_uid, d));
  if c_today.tier is null and adm and c.force_tier is not null then tier := c.force_tier; end if;
  dd := case when c_today.uid is null then d - 1 else d end;
  while streak < 1000 and exists (select 1 from public.mf_chest_claims where uid = p_uid and day = dd) loop
    streak := streak + 1; dd := dd - 1;
  end loop;
  for k in 1..7 loop
    track := track || jsonb_build_array(jsonb_build_object('t', k, 's',
      case when k < tier or (k = tier and c_today.uid is not null) then 'done' when k = tier then 'today' else 'future' end));
  end loop;
  return jsonb_build_object(
    'active', c.open or adm,
    'open', c.open, 'admin', adm, 'force', c.force_tier,
    'day', d, 'dow', extract(isodow from d)::int, 'tier', tier, 'streak', streak,
    'catchup', d < public._chest_today(),
    'lots', public._chest_lots(tier),
    'claimed', case when c_today.uid is null then null
               else jsonb_build_object('slot', c_today.slot, 'prize', c_today.prize, 'lots', c_today.lots) end,
    'track', track);
end $function$;

-- ouverture : identique, mais pour le jour donné par _chest_day
create or replace function public.mf_chest_claim(p_slot integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare u uuid := public._check(); d date; c public.mf_chest_cfg;
        t int; lots jsonb; pz jsonb; k text; o int; n int;
begin
  perform public._ensure(u);
  perform public._tick(u);
  d := public._chest_day(u);
  select * into c from public.mf_chest_cfg where id = 1;
  if not c.open and not public.is_admin() then raise exception 'chest_closed'; end if;
  if p_slot is null or p_slot < 0 or p_slot > 2 then raise exception 'bad_slot'; end if;
  t := public._chest_tier(u, d);
  if public.is_admin() and c.force_tier is not null then t := c.force_tier; end if;
  select jsonb_agg(x order by random()) into lots from jsonb_array_elements(public._chest_lots(t)) x;
  pz := lots -> p_slot;
  if pz ->> 0 = 'rwheel' then
    pz := jsonb_build_array('rwheel', (array['Légendaire','Mythique','Secret','Originel'])[1 + floor(random() * 4)::int]);
    lots := jsonb_set(lots, array[p_slot::text], pz);
  end if;
  begin
    insert into public.mf_chest_claims (uid, day, tier, slot, prize, lots) values (u, d, t, p_slot, pz, lots);
  exception when unique_violation then
    raise exception 'already';
  end;
  k := pz ->> 0;
  if k = 'ban' then
    update public.pstate set bananas = bananas + (pz ->> 1)::int, updated_at = now() where uid = u;
  elsif k = 'pack' then
    -- au-delà de 99, le reste est mis de côté (mf_feed_quiet.owed) et rentre dans le stock quand il baisse
    select stock into o from public.pstate where uid = u for update;
    n := least((pz ->> 1)::int, greatest(0, 99 - o));
    update public.pstate set stock = stock + n,
           next_at = case when stock + n >= 3 then null else next_at end, updated_at = now() where uid = u;
    if (pz ->> 1)::int > n then
      insert into public.mf_feed_quiet(uid, packs, owed) values (u, 0, (pz ->> 1)::int - n)
        on conflict (uid) do update set owed = public.mf_feed_quiet.owed + excluded.owed;
    end if;
  elsif k in ('rpack', 'rwheel') then
    perform public._give_rpack(u, pz ->> 1);
  end if;
  return jsonb_build_object('prize', pz, 'slot', p_slot, 'lots', lots, 'tier', t,
                            'status', public._chest_status(u), 'state', public._state(u));
end $function$;
