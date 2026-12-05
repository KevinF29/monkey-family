-- v27 : calendrier de l'Avent — roulette des boosters de rareté en plus des cases 6, 13 et 20
-- (dimanches), pour tous sauf les joueurs listés dans mf_advent_cfg.rw_exclude (DarkKyx).
-- Une case avec roulette porte "rw" en 4e élément du plan ; la rareté (Légendaire, Mythique,
-- Secret ou Originel, 25 % chacune) est tirée à l'ouverture et ajoutée en 5e élément de la réponse.
alter table public.mf_advent_cfg add column if not exists rw_exclude uuid[] not null default '{}';
update public.mf_advent_cfg set rw_exclude = array['96ea9dc2-7c07-41f2-8063-ba75f40aea48'::uuid] where year = 2026;

create or replace function public._advent_plan()
 returns jsonb language sql immutable as $function$
  select '{"1":["ban",30],"2":["pack",2],"3":["ban",30],"4":["pack",2],"5":["ban",30],"6":["pack",2,"pop","rw"],
           "7":["pack",2],"8":["ban",30],"9":["pack",2],"10":["pack",2],"11":["pack",2],"12":["ban",40],
           "13":["pack",2,"pop","rw"],"14":["pack",2],"15":["ban",40],"16":["pack",3],"17":["ban",50],"18":["pack",2],
           "19":["pack",2],"20":["pack",2,"pop","rw"],"21":["pack",3],"22":["ban",60],"23":["pack",3],"24":["xmas",5]}'::jsonb
$function$;

-- le plan vu par un joueur : sans la roulette s'il est exclu
create or replace function public._advent_rw_ok(p_uid uuid) returns boolean
 language sql stable security definer set search_path to 'public' as $$
  select not exists (select 1 from public.mf_advent_cfg c where p_uid = any(c.rw_exclude))
$$;
create or replace function public._advent_plan_for(p_uid uuid) returns jsonb
 language sql stable security definer set search_path to 'public' as $$
  select case when public._advent_rw_ok(p_uid) then public._advent_plan()
    else (select jsonb_object_agg(k, case when v ->> 3 = 'rw' then v - 3 else v end) from jsonb_each(public._advent_plan()) e(k, v)) end
$$;
revoke all on function public._advent_rw_ok(uuid), public._advent_plan_for(uuid) from public, anon, authenticated;

do $m$
declare d text;
begin
  d := pg_get_functiondef('public._advent_status(uuid)'::regprocedure);
  if position('''plan'', public._advent_plan(),' in d) = 0 then raise exception '_advent_status : motif introuvable'; end if;
  execute replace(d, '''plan'', public._advent_plan(),', '''plan'', public._advent_plan_for(p_uid),');

  d := pg_get_functiondef('public.mf_advent_claim(integer)'::regprocedure);
  if position('r := public._advent_plan() -> p_day::text;' in d) = 0 or position('r jsonb; k text;' in d) = 0
     or position('  return jsonb_build_object(''reward'', r,' in d) = 0 then raise exception 'mf_advent_claim : motif introuvable'; end if;
  d := replace(d, 'r jsonb; k text;', 'r jsonb; rr text; k text;');
  d := replace(d, 'r := public._advent_plan() -> p_day::text;', 'r := public._advent_plan_for(u) -> p_day::text;');
  d := replace(d, '  return jsonb_build_object(''reward'', r,',
    '  if r ->> 3 = ''rw'' then
    rr := (array[''Légendaire'', ''Mythique'', ''Secret'', ''Originel''])[1 + floor(random() * 4)::int];
    perform public._give_rpack(u, rr);
    r := r || to_jsonb(rr);
  end if;
  return jsonb_build_object(''reward'', r,');
  execute d;
end $m$;
