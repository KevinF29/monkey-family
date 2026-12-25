-- v34 (25/12/2026) : classement de l'extension Pop-Culture
-- players/<uid>.pop = {unique, cards, total, opened, by:{rareté: nb}} ; publié aussi après une ouverture ou un recyclage Pop-Culture
create or replace function public._pop_stats(p_uid uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $f$
  with cat as (select substr(d.path, 10) k, d.data->>'rarity' r from public.docs d
      where d.path like 'popcards/PC-%' and coalesce(d.data->>'del', '') <> 'true' and coalesce(trim(d.data->>'name'), '') <> ''),
    mine as (select cat.r, i.n from public.inv i join cat on cat.k = i.card_key where i.uid = p_uid and i.n > 0)
  select jsonb_build_object('unique', (select count(*) from mine), 'cards', (select coalesce(sum(n), 0) from mine),
    'total', (select count(*) from cat),
    'opened', coalesce((select pop_opened from public.pstate where uid = p_uid), 0),
    'by', coalesce((select jsonb_object_agg(r, k) from (select r, count(*) k from mine where r is not null group by r) q), '{}'::jsonb)) $f$;
revoke all on function public._pop_stats(uuid) from public, anon, authenticated;

do $m$
declare d text; e text;
begin
  d := pg_get_functiondef('public._publish(uuid)'::regprocedure);
  if position('_pop_stats' in d) = 0 then
    e := replace(d, '''by'', byr,', '''by'', byr, ''pop'', public._pop_stats(p_uid),');
    if e = d then raise exception '_publish : repère introuvable'; end if;
    execute e;
  end if;
  d := pg_get_functiondef('public.mf_pop_open(boolean,boolean)'::regprocedure);
  if position('_publish' in d) = 0 then
    e := replace(d, 'return jsonb_build_object(''cards''', 'begin perform public._publish(u); exception when others then null; end;' || chr(10) || '  return jsonb_build_object(''cards''');
    if e = d then raise exception 'mf_pop_open : repère introuvable'; end if;
    execute e;
  end if;
  d := pg_get_functiondef('public.mf_pop_recycle(text,integer,text)'::regprocedure);
  if position('_publish' in d) = 0 then
    e := replace(d, 'return jsonb_build_object(''gain''', 'begin perform public._publish(u); exception when others then null; end;' || chr(10) || '  return jsonb_build_object(''gain''');
    if e = d then raise exception 'mf_pop_recycle : repère introuvable'; end if;
    execute e;
  end if;
end $m$;

-- première publication pour tout le monde
select public._publish(uid) from public.pstate;
