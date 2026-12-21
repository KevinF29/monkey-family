-- v31 (12/12/2026, demande de Kévin) : case 24 = 3 boosters Pop-Culture (au lieu de 5), voir v30 pour le format.
-- Lancement de l'extension le 25/12/2026 à 14 h (pg_cron jobid 16 « lancement-extension-pop-culture ») :
-- ventes aux enchères en cours annulées (carte rendue au vendeur, sans remboursement de bananes),
-- bananes de tous les comptes mises à 150, +5 boosters Pop-Culture (modifié le 21/12/2026 ; avant : 250 et +10) (pop_gift), extension ouverte.
create or replace function public._pop_launch()
returns void language plpgsql security definer set search_path to 'public' as $$
declare a public.mf_auctions; p record;
begin
  for a in select * from public.mf_auctions where status = 'open' for update loop
    insert into public.inv(uid, card_key, n) values (a.seller, a.card_key, 1)
      on conflict (uid, card_key) do update set n = public.inv.n + 1;
    update public.mf_auctions set status = 'cancelled', settled_at = now() where id = a.id;
  end loop;
  update public.pstate set bananas = 150, pop_gift = coalesce(pop_gift, 0) + 5, updated_at = now();
  update public.mf_pop_cfg set open = true where id = 1;
  for p in select uid from public.pstate loop
    begin perform public._publish(p.uid); exception when others then null; end;
  end loop;
end $$;
revoke all on function public._pop_launch() from public, anon, authenticated;
select cron.alter_job(16, command := $c$select public._pop_launch(); select cron.unschedule('lancement-extension-pop-culture');$c$);
