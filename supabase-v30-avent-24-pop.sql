-- v30 (08/12/2026, demande de Kévin) : case 24 du calendrier de l'Avent = 5 boosters + Booster de Noël exclusif + 5 boosters Pop-Culture.
-- Plan : ["xmas",5,"pop",5] ; r->3 numérique = nombre de boosters Pop-Culture (1 par défaut). r->3 = 'rw' garde son sens (roulette de rareté).
create or replace function public._advent_plan()
 returns jsonb language sql immutable as $function$
  select '{"1":["ban",30],"2":["pack",2],"3":["ban",30],"4":["pack",2],"5":["ban",30],"6":["pack",2,"pop","rw"],
           "7":["pack",2],"8":["ban",30],"9":["pack",2],"10":["pack",2],"11":["pack",2],"12":["ban",40],
           "13":["pack",2,"pop","rw"],"14":["pack",2],"15":["ban",40],"16":["pack",3],"17":["ban",50],"18":["pack",2],
           "19":["pack",2],"20":["pack",2,"pop","rw"],"21":["pack",3],"22":["ban",60],"23":["pack",3],"24":["xmas",5,"pop",3]}'::jsonb
$function$;

create or replace function public.mf_advent_claim(p_day integer)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare u uuid := public._check();
        d date := ((now() at time zone 'Europe/Paris') - interval '7 hours')::date;
        y int := extract(year from d)::int;
        r jsonb; rr text; k text; n int; eid bigint; np int;
begin
  perform public._ensure(u);
  perform public._tick(u);
  if extract(month from d) <> 12 or p_day is null or p_day < 1 or p_day > 24 or p_day > extract(day from d) then
    raise exception 'locked';
  end if;
  begin
    insert into public.mf_advent_claims (uid, year, day) values (u, y, p_day);
  exception when unique_violation then
    raise exception 'already';
  end;
  r := public._advent_plan_for(u) -> p_day::text;
  k := r ->> 0; n := (r ->> 1)::int;
  if k = 'ban' then
    update public.pstate set bananas = bananas + n, updated_at = now() where uid = u;
  else
    update public.pstate set stock = least(99, stock + n), next_at = case when stock + n >= 3 then null else next_at end,
           updated_at = now() where uid = u;
    if k = 'xmas' then
      select xpack_event into eid from public.mf_advent_cfg where year = y;
      if eid is not null then
        update public.pstate set xpacks = xpacks || eid where uid = u;
      end if;
    end if;
  end if;
  if r ->> 2 = 'pop' then
    np := case when jsonb_typeof(r -> 3) = 'number' then greatest(1, (r ->> 3)::int) else 1 end;
    update public.pstate set pop_gift = pop_gift + np, updated_at = now() where uid = u;
  end if;
  if r ->> 3 = 'rw' then
    rr := (array['Légendaire', 'Mythique', 'Secret', 'Originel'])[1 + floor(random() * 4)::int];
    perform public._give_rpack(u, rr);
    r := r || to_jsonb(rr);
  end if;
  return jsonb_build_object('reward', r, 'status', public._advent_status(u), 'state', public._state(u));
end $function$;
