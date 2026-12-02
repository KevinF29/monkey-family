-- =====================================================================
-- Monkey Family — Le Coffre du Temple (récompense de connexion quotidienne)
-- Une fois par jour (heure de Paris, à partir de minuit), le joueur choisit 1 coffre sur 3.
-- Les 3 coffres sont du même niveau et cachent 3 lots différents (mélangés au moment du choix).
-- Le niveau suit les jours de connexion d'affilée, quel que soit le jour de la semaine :
-- 1er jour bois, 2e fer, 3e bronze, 4e argent, 5e or, 6e platine, 7e diamant ; le 8e jour un nouveau tour
-- repart du bois. Un jour sans ouvrir de coffre = la série repart du bois.
-- =====================================================================

create table if not exists public.mf_chest_claims (
  uid   uuid not null,
  day   date not null,
  tier  int  not null check (tier between 1 and 7),
  slot  int  not null check (slot between 0 and 2),
  prize jsonb not null,
  lots  jsonb not null,
  at    timestamptz not null default now(),
  primary key (uid, day)
);
alter table public.mf_chest_claims enable row level security;  -- aucun accès direct : tout passe par les fonctions

create table if not exists public.mf_chest_cfg (
  id         int primary key default 1 check (id = 1),
  open       boolean not null default false,
  force_tier int check (force_tier between 1 and 7)   -- test admin : niveau imposé pour les coffres de l'admin seulement
);
alter table public.mf_chest_cfg enable row level security;
insert into public.mf_chest_cfg (id) values (1) on conflict do nothing;

-- Lots de chaque niveau (choix de Kévin le 02/12) : ['ban', n] bananes, ['pack', n] boosters normaux,
-- ['rwheel'] roulette des boosters de rareté (comme au Plinko Banana : Légendaire, Mythique, Secret ou Originel,
-- 1 chance sur 4 chacun ; la rareté est tirée par le serveur à l'ouverture et enregistrée : ['rwheel', rareté])
create or replace function public._chest_lots(p_tier int)
returns jsonb language sql immutable as $$
  select (case p_tier
    when 1 then '[["ban",5],["ban",10],["ban",20]]'
    when 2 then '[["ban",10],["ban",20],["ban",30]]'
    when 3 then '[["ban",20],["ban",30],["pack",1]]'
    when 4 then '[["ban",30],["ban",40],["pack",1]]'
    when 5 then '[["ban",40],["ban",50],["pack",1]]'
    when 6 then '[["ban",50],["pack",1],["pack",2]]'
    else        '[["ban",70],["pack",2],["rwheel"]]' end)::jsonb
$$;

create or replace function public._chest_today()
returns date language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;

-- niveau du coffre d'un jour donné : coffre de la veille ouvert → niveau suivant (après le diamant, retour au bois) ; sinon bois
create or replace function public._chest_tier(p_uid uuid, p_day date)
returns int language plpgsql stable security definer set search_path = public as $$
declare t int;
begin
  select tier into t from public.mf_chest_claims where uid = p_uid and day = p_day - 1;
  return case when t is null then 1 else (t % 7) + 1 end;
end $$;

create or replace function public._chest_status(p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date := public._chest_today(); c public.mf_chest_cfg; adm boolean := public.is_admin();
        c_today public.mf_chest_claims; tier int; streak int := 0; dd date; track jsonb := '[]'::jsonb; k int;
begin
  select * into c from public.mf_chest_cfg where id = 1;
  select * into c_today from public.mf_chest_claims where uid = p_uid and day = d;
  tier := coalesce(c_today.tier, public._chest_tier(p_uid, d));
  if c_today.tier is null and adm and c.force_tier is not null then tier := c.force_tier; end if;
  -- série : nombre de jours d'affilée avec un coffre ouvert (aujourd'hui compris s'il est ouvert, sinon jusqu'à hier)
  dd := case when c_today.uid is null then d - 1 else d end;
  while streak < 1000 and exists (select 1 from public.mf_chest_claims where uid = p_uid and day = dd) loop
    streak := streak + 1; dd := dd - 1;
  end loop;
  -- le parcours des 7 coffres du tour en cours
  for k in 1..7 loop
    track := track || jsonb_build_array(jsonb_build_object('t', k, 's',
      case when k < tier or (k = tier and c_today.uid is not null) then 'done' when k = tier then 'today' else 'future' end));
  end loop;
  return jsonb_build_object(
    'active', c.open or adm,
    'open', c.open, 'admin', adm, 'force', c.force_tier,
    'day', d, 'dow', extract(isodow from d)::int, 'tier', tier, 'streak', streak,
    'lots', public._chest_lots(tier),
    'claimed', case when c_today.uid is null then null
               else jsonb_build_object('slot', c_today.slot, 'prize', c_today.prize, 'lots', c_today.lots) end,
    'track', track);
end $$;

create or replace function public.mf_chest_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  return public._chest_status(u);
end $$;

-- ouvrir le coffre du jour : p_slot = 0, 1 ou 2
create or replace function public.mf_chest_claim(p_slot int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); d date := public._chest_today(); c public.mf_chest_cfg;
        t int; lots jsonb; pz jsonb; k text;
begin
  perform public._ensure(u);
  perform public._tick(u);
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
    update public.pstate set stock = least(99, stock + (pz ->> 1)::int),
           next_at = case when stock + (pz ->> 1)::int >= 3 then null else next_at end, updated_at = now() where uid = u;
  elsif k in ('rpack', 'rwheel') then
    perform public._give_rpack(u, pz ->> 1);
  end if;
  return jsonb_build_object('prize', pz, 'slot', p_slot, 'lots', lots, 'tier', t,
                            'status', public._chest_status(u), 'state', public._state(u));
end $$;

-- réglages admin : 'open' / 'close' (pour tous), 'reset' (efface le coffre du jour de l'admin), 'force' (niveau imposé à l'admin, 0 = aucun)
create or replace function public.mf_chest_admin(p_action text, p_n int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_action = 'open' then update public.mf_chest_cfg set open = true where id = 1;
  elsif p_action = 'close' then update public.mf_chest_cfg set open = false where id = 1;
  elsif p_action = 'reset' then delete from public.mf_chest_claims where uid = u and day = public._chest_today();
  elsif p_action = 'force' then update public.mf_chest_cfg set force_tier = case when p_n between 1 and 7 then p_n end where id = 1;
  else raise exception 'bad_action'; end if;
  return public._chest_status(u);
end $$;

revoke execute on function public._chest_status(uuid) from public, anon, authenticated;
revoke execute on function public._chest_tier(uuid, date) from public, anon, authenticated;
revoke execute on function public.mf_chest_status() from public, anon;
revoke execute on function public.mf_chest_claim(int) from public, anon;
revoke execute on function public.mf_chest_admin(text, int) from public, anon;
grant execute on function public.mf_chest_status() to authenticated;
grant execute on function public.mf_chest_claim(int) to authenticated;
grant execute on function public.mf_chest_admin(text, int) to authenticated;

-- chemin de recherche fixé (avis de sécurité Supabase)
alter function public._chest_lots(int) set search_path = public;
alter function public._chest_today() set search_path = public;
