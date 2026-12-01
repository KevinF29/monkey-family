-- v20 (01/12/2026) : regroupement des lectures d'état en un seul appel
-- L'appli envoyait une requête par jeu à l'ouverture de la salle de jeux (≈ 15 en même temps).
-- mf_batch reçoit une liste de noms de fonctions de lecture (sans argument) et renvoie
-- {"mf_slot_status": {"ok": ...}, "mf_fly_status": {"err": "closed"}, ...}.
-- SECURITY INVOKER : chaque fonction appelée garde ses propres droits et voit le même joueur (auth.uid()).
-- Liste blanche : mf_<jeu>_status, mf_casino_status, mf_state, mf_auctions, mf_notif_get, mf_advent_status.
create or replace function public.mf_batch(p_calls text[])
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  n text; r jsonb; out jsonb := '{}'::jsonb;
begin
  if p_calls is null or cardinality(p_calls) = 0 then return out; end if;
  if cardinality(p_calls) > 40 then raise exception 'too_many'; end if;
  foreach n in array p_calls loop
    if out ? n then continue; end if;
    if n !~ '^mf_[a-z0-9]+_status$' and n not in ('mf_state','mf_auctions','mf_notif_get') then
      out := out || jsonb_build_object(n, jsonb_build_object('err','not_allowed')); continue;
    end if;
    begin
      execute format('select public.%I()', n) into r;
      out := out || jsonb_build_object(n, jsonb_build_object('ok', r));
    exception when others then
      out := out || jsonb_build_object(n, jsonb_build_object('err', sqlerrm));
    end;
  end loop;
  return out;
end $$;

revoke all on function public.mf_batch(text[]) from public, anon;
grant execute on function public.mf_batch(text[]) to authenticated;
