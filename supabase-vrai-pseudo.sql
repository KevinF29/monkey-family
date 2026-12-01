-- Vrai pseudo entre parenthèses (01/12/2026, demande de Kévin : « mes potes aiment bien changer de pseudo »)
-- _dname(uid) = pseudo choisi + « (vrai pseudo) » quand il est différent.
-- Vrai pseudo = members.pseudo (celui du compte créé par l'admin) ; pseudo choisi = pstate.pseudo.
-- Pas de parenthèses : pour l'admin, si le pseudo choisi est vide, ou s'il contient déjà le vrai pseudo.
create or replace function public._dname(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  with x as (
    select nullif(trim((select pseudo from public.pstate where uid = p_uid)), '') d,
           nullif(trim((select pseudo from public.members where uid = p_uid)), '') r,
           exists (select 1 from public.admins where uid = p_uid) adm)
  select case
    when d is null then coalesce(r, '?')
    when r is null or adm or position(lower(r) in lower(d)) > 0 then d
    else d || ' (' || r || ')' end
  from x $$;
revoke all on function public._dname(uuid) from public, anon, authenticated;

-- Remplacement dans les fonctions qui renvoient des noms à afficher (jamais _state / mf_pseudo / _ensure / _publish :
-- le pseudo choisi y sert à remplir le champ « Ton pseudo »).
do $do$
declare f record; src text; rep text[][] := array[
  -- [fonction, ancien texte, nouveau texte]
  ['_duel_name', 'coalesce((select pseudo from public.pstate where uid = p_uid), (select pseudo from public.members where uid = p_uid), ''?'')', 'public._dname(p_uid)'],
  ['_cri_info', '''name'', coalesce(ps.pseudo, ''?'')', '''name'', public._dname(pl.uid)'],
  ['_cri_resolve', 'select coalesce(pseudo, ''?'') into wname from public.pstate where uid = wuid', 'wname := public._dname(wuid)'],
  ['_exp_info', '''name'', coalesce(ps.pseudo, ''?'')', '''name'', public._dname(pl.uid)'],
  ['_fly_board', 'jsonb_build_object(''name'', coalesce(p.pseudo, ''?''))', 'jsonb_build_object(''name'', public._dname((x->>''uid'')::uuid))'],
  ['_fly_board', '''name'', coalesce(p.pseudo, ''?'')', '''name'', public._dname(s.uid)'],
  ['_jump_board', 'jsonb_build_object(''name'', coalesce(p.pseudo, ''?''))', 'jsonb_build_object(''name'', public._dname((x->>''uid'')::uuid))'],
  ['_jump_board', '''name'', coalesce(p.pseudo, ''?'')', '''name'', public._dname(s.uid)'],
  ['_ninja_board', 'jsonb_build_object(''name'', coalesce(p.pseudo, ''?''))', 'jsonb_build_object(''name'', public._dname((x->>''uid'')::uuid))'],
  ['_ninja_board', '''name'', coalesce(p.pseudo, ''?'')', '''name'', public._dname(s.uid)'],
  ['_rush_board', 'jsonb_build_object(''name'', coalesce(p.pseudo, ''?''))', 'jsonb_build_object(''name'', public._dname((x->>''uid'')::uuid))'],
  ['_rush_board', '''name'', coalesce(p.pseudo, ''?'')', '''name'', public._dname(s.uid)'],
  ['mf_auctions', '''pseudo'', ps.pseudo', '''pseudo'', public._dname(a.seller)'],
  ['mf_auctions', '''topPseudo'', pt.pseudo', '''topPseudo'', case when a.top_uid is not null then public._dname(a.top_uid) end'],
  ['mf_auction_bid', 'select pseudo into ps from public.pstate where uid = u', 'ps := public._dname(u)'],
  ['mf_market', '''pseudo'', p.pseudo', '''pseudo'', public._dname(m.uid)'],
  ['mf_market', '''takerPseudo'', t.pseudo', '''takerPseudo'', case when m.taker is not null then public._dname(m.taker) end'],
  ['mf_admin_owners', '''pseudo'', coalesce(nullif(p.pseudo, ''''), m.pseudo)', '''pseudo'', public._dname(m.uid)']];
  i int; n int;
begin
  for i in 1 .. array_length(rep, 1) loop
    n := 0;
    for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = rep[i][1] loop
      src := pg_get_functiondef(f.oid);
      if position(rep[i][2] in src) = 0 then raise exception 'motif introuvable dans % : %', rep[i][1], rep[i][2]; end if;
      execute replace(src, rep[i][2], rep[i][3]);
      n := n + 1;
    end loop;
    if n = 0 then raise exception 'fonction % introuvable', rep[i][1]; end if;
  end loop;
end $do$;
