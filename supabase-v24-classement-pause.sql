-- v24 : un compte en pause n'apparaît plus dans le classement.
-- _publish ajoute 'paused' (= not members.active) à la fiche publique players/<uid> ;
-- un déclencheur sur members republie la fiche dès qu'on met en pause ou réactive un joueur.
-- (installé avec la migration classement_comptes_en_pause ; voir le corps complet de _publish dans Supabase)
create or replace function public._members_publish() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.active is distinct from old.active then
    begin perform public._publish(new.uid); exception when others then null; end;
  end if;
  return new;
end $$;
drop trigger if exists members_publish on public.members;
create trigger members_publish after update of active on public.members for each row execute function public._members_publish();
