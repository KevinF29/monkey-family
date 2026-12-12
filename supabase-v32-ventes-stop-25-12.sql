-- v32 (12/12/2026, demande de Kévin) : avant le reset des bananes du 25/12/2026 à 14 h,
-- toutes les ventes aux enchères et les Recherches se terminent au plus tard le 25/12 à 12 h (heure de Paris)
-- et se règlent normalement (cron mf-encheres) ; entre 12 h et 14 h, aucune nouvelle vente ni recherche (erreur pause_lancement).
-- Après 14 h le déclencheur ne fait plus rien.
create or replace function public._cap_before_pop_launch()
returns trigger language plpgsql set search_path to 'public' as $$
declare cutoff timestamptz := '2026-12-25 12:00:00 Europe/Paris'; launch timestamptz := '2026-12-25 14:00:00 Europe/Paris';
begin
  if now() >= launch then return new; end if;
  if tg_op = 'INSERT' and now() >= cutoff then raise exception 'pause_lancement'; end if;
  if new.status = 'open' and new.ends_at > cutoff then new.ends_at := cutoff; end if;
  return new;
end $$;
drop trigger if exists cap_before_pop_launch on public.mf_auctions;
create trigger cap_before_pop_launch before insert or update of ends_at on public.mf_auctions
  for each row execute function public._cap_before_pop_launch();
drop trigger if exists cap_before_pop_launch on public.mf_wants;
create trigger cap_before_pop_launch before insert or update of ends_at on public.mf_wants
  for each row execute function public._cap_before_pop_launch();
update public.mf_auctions set ends_at = '2026-12-25 12:00:00 Europe/Paris' where status = 'open' and ends_at > '2026-12-25 12:00:00 Europe/Paris';
update public.mf_wants set ends_at = '2026-12-25 12:00:00 Europe/Paris' where status = 'open' and ends_at > '2026-12-25 12:00:00 Europe/Paris';
