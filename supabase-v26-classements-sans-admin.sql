-- v26 : l'admin n'apparaît plus dans les classements du Duel et de La Dégaine
-- (les jeux de l'Arène l'excluaient déjà via admin_ranked = false).
-- Il reste dans _duel_people() : les potes peuvent toujours le provoquer.
do $m$
declare d text; f text;
begin
  foreach f in array array['public._duel_board()', 'public._deg_board()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('with p as (select uid from public._duel_people()),' in d) = 0 then raise exception '% : motif introuvable', f; end if;
    execute replace(d, 'with p as (select uid from public._duel_people()),',
      'with p as (select x.uid from public._duel_people() x where not exists (select 1 from public.admins a where a.uid = x.uid)),');
  end loop;
end $m$;
