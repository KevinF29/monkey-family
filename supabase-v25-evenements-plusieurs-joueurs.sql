-- v25 : « Pour qui ? » des événements accepte plusieurs joueurs (colonne targets uuid[]).
-- targets null = tout le monde. L'ancienne colonne target reste remplie quand il n'y a qu'un joueur.
alter table public.mf_events add column if not exists targets uuid[];
update public.mf_events set targets = array[target] where target is not null and targets is null;

do $m$
declare d text;
begin
  d := pg_get_functiondef('public._grant(uuid)'::regprocedure);
  if position('(target is null or target = p_uid)' in d) = 0 then raise exception '_grant: motif introuvable'; end if;
  execute replace(d, '(target is null or target = p_uid)', '(targets is null or p_uid = any(targets))');

  d := pg_get_functiondef('public.mf_push_due()'::regprocedure);
  if position('(ev.target is null or ev.target = p.uid)' in d) = 0 then raise exception 'mf_push_due: motif introuvable'; end if;
  execute replace(d, '(ev.target is null or ev.target = p.uid)', '(ev.targets is null or p.uid = any(ev.targets))');

  d := pg_get_functiondef('public._state(uuid)'::regprocedure);
  if position('(e.target is null or e.target = p_uid)' in d) = 0 then raise exception '_state: motif introuvable'; end if;
  execute replace(d, '(e.target is null or e.target = p_uid)', '(e.targets is null or p_uid = any(e.targets))');

  d := pg_get_functiondef('public.mf_events_admin()'::regprocedure);
  if position('''target'', e.target,' in d) = 0 then raise exception 'mf_events_admin: motif introuvable'; end if;
  execute replace(d, '''target'', e.target,', '''target'', e.target, ''targets'', to_jsonb(e.targets),');

  d := pg_get_functiondef('public.mf_event_save(jsonb)'::regprocedure);
  d := replace(d, $a$tg uuid := nullif(p->>'target', '')::uuid;$a$,
    $a$tg uuid; tgs uuid[] := (select array_agg(distinct x::uuid) from jsonb_array_elements_text(case when jsonb_typeof(p->'targets') = 'array' then p->'targets' when nullif(p->>'target', '') is not null then jsonb_build_array(p->>'target') else '[]'::jsonb end) x where x <> '');$a$);
  d := replace(d, $a$if k = 'speed' then tg := null; end if;
  if tg is not null and not exists (select 1 from public.members where uid = tg) and not exists (select 1 from public.admins where uid = tg) then raise exception 'target'; end if;$a$,
    $a$if k = 'speed' or cardinality(tgs) = 0 then tgs := null; end if;
  if exists (select 1 from unnest(tgs) x where not exists (select 1 from public.members where uid = x) and not exists (select 1 from public.admins where uid = x)) then raise exception 'target'; end if;
  tg := case when cardinality(tgs) = 1 then tgs[1] end;$a$);
  d := replace(d, $a$fixed, target, bananas)$a$, $a$fixed, target, targets, bananas)$a$);
  d := replace(d, $a$k <> 'speed', tg, bn)$a$, $a$k <> 'speed', tg, tgs, bn)$a$);
  d := replace(d, $a$target = tg, bananas = bn$a$, $a$target = tg, targets = tgs, bananas = bn$a$);
  if position('targets = tgs' in d) = 0 or position('tg := case' in d) = 0 or position('tgs, bn)' in d) = 0 then raise exception 'mf_event_save: motif introuvable'; end if;
  execute d;
end $m$;
