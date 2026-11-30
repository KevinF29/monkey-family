-- Monkey Family — Arène : L'Expédition et La Criée aux bananes en alternance, une semaine sur deux (demande de Kévin le 30/11/2026)
-- Semaine du 30/11 : les deux restent ouvertes (une Criée et une Expédition étaient déjà en cours ce lundi).
-- Puis, chaque lundi 0 h (Paris) : 07/12 La Criée, 14/12 L'Expédition, 21/12 La Criée, 28/12 L'Expédition…
--   arena_alt  = les jeux qui alternent (dans l'ordre), un par semaine
--   alt_from   = premier lundi de l'alternance (avant : tous ouverts)
-- Quand la rotation est coupée (⚙ → Rotation activée décochée), les deux sont ouverts.
-- On ne peut plus s'inscrire « pour demain » à un jeu qui ne sera pas là demain (dimanche soir → lundi).

alter table public.mf_casino_cfg
  add column if not exists arena_alt text[] not null default array['cri','exp'],
  add column if not exists alt_from date default date '2026-12-07';

-- jeu de l'alternance ouvert un jour donné (null = pas d'alternance : tous ouverts)
create or replace function public._arena_alt(p_day date default (now() at time zone 'Europe/Paris')::date) returns text
language sql stable security definer set search_path to 'public' as $$
  select case when not coalesce(c.enabled, false) or c.alt_from is null or cardinality(c.arena_alt) = 0
              or date_trunc('week', p_day)::date < c.alt_from then null
    else c.arena_alt[(((date_trunc('week', p_day)::date - c.alt_from) / 7) % cardinality(c.arena_alt)) + 1] end
  from public.mf_casino_cfg c where c.id = 1 $$;
revoke execute on function public._arena_alt(date) from public, anon, authenticated;

-- un jeu est-il jouable aujourd'hui ? (les jeux hors des listes le sont toujours)
create or replace function public._casino_on(p_id text) returns boolean
language sql security definer set search_path to 'public' as $$
  select (not (p_id = any(c.pool) or p_id = any(c.arena_pool)) or p_id = any(public._casino_featured()))
     and (not (p_id = any(c.arena_alt)) or public._arena_alt() is null or public._arena_alt() = p_id)
  from public.mf_casino_cfg c where c.id = 1 $$;

-- annonce du lundi : le jeu de l'alternance est cité avec les jeux de l'Arène
do $$ declare d text; begin
  d := pg_get_functiondef('public._casino_featured()'::regprocedure);
  if position('_arena_alt' in d) = 0 then
    d := replace(d, $r$'arena', to_jsonb(array(select x from unnest(g) x where x = any(c.arena_pool)))));$r$,
      $r$'arena', to_jsonb(array(select x from unnest(g) x where x = any(c.arena_pool)) || coalesce(array[public._arena_alt(w)], '{}'))));$r$);
    if position('_arena_alt' in d) = 0 then raise exception 'patch _casino_featured raté'; end if;
    execute d;
  end if;
end $$;

-- état de la rotation : featured contient aussi le jeu de l'alternance de la semaine (ou les deux quand il n'y a pas d'alternance)
create or replace function public.mf_casino_status() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c public.mf_casino_cfg; w date := public._casino_monday(); f text[]; a text; an text;
begin
  perform public._check();
  f := public._casino_featured();
  select * into c from public.mf_casino_cfg where id = 1;
  a := public._arena_alt(w); an := public._arena_alt(w + 7);
  f := f || case when a is null then c.arena_alt else array[a] end;
  return jsonb_build_object('enabled', c.enabled, 'pool', to_jsonb(c.pool), 'arena_pool', to_jsonb(c.arena_pool), 'featured', to_jsonb(f),
    'arena_alt', to_jsonb(c.arena_alt), 'alt', a, 'alt_next', an, 'alt_from', c.alt_from,
    'week', w, 'next', (extract(epoch from ((w + 7)::timestamp at time zone 'Europe/Paris')) * 1000)::bigint,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'from', case when c.enabled_from is not null then (extract(epoch from c.enabled_from) * 1000)::bigint end,
    'slots', c.slots, 'arena_slots', c.arena_slots, 'manual', case when public.is_admin() then to_jsonb(c.manual) end);
end $$;

-- pas d'inscription « pour demain » à un jeu absent demain
do $$ declare d text; begin
  d := pg_get_functiondef('public.mf_cri_join()'::regprocedure);
  if position('_arena_alt' in d) = 0 then
    d := replace(d, E'  perform public._cri_ensure(tg);\n',
      E'  if public._arena_alt(tg) is not null and public._arena_alt(tg) <> ''cri'' and not public.is_admin() then raise exception ''cri_closed''; end if;\n  perform public._cri_ensure(tg);\n');
    if position('_arena_alt' in d) = 0 then raise exception 'patch mf_cri_join raté'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('public.mf_exp_join()'::regprocedure);
  if position('_arena_alt' in d) = 0 then
    d := replace(d, E'  perform public._exp_ensure(tg);\n',
      E'  if public._arena_alt(tg) is not null and public._arena_alt(tg) <> ''exp'' and not public.is_admin() then raise exception ''exp_closed''; end if;\n  perform public._exp_ensure(tg);\n');
    if position('_arena_alt' in d) = 0 then raise exception 'patch mf_exp_join raté'; end if;
    execute d;
  end if;
end $$;

-- 30/11 vers 10 h 50 (demande de Kévin) : l'alternance commence tout de suite, avec L'Expédition cette semaine.
-- Calendrier : 30/11 L'Expédition, 07/12 La Criée, 14/12 L'Expédition, 21/12 La Criée…
-- La Criée du jour (2 inscrits, aucun lot joué, scores à 0) a été retirée. Migration arene_alternance_des_maintenant.
update public.mf_casino_cfg set arena_alt = array['exp','cri'], alt_from = date '2026-11-30' where id = 1;
delete from public.mf_cri_players where day = date '2026-11-30';
delete from public.mf_cri_days where day = date '2026-11-30' and status = 'run';
