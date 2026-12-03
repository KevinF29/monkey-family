-- v24 : un compte en pause n'apparaît plus dans le classement.
-- _publish ajoute 'paused' (= not members.active) à la fiche publique players/<uid> ;
-- un déclencheur sur members republie la fiche dès qu'on met en pause ou réactive un joueur.
-- (installé avec la migration classement_comptes_en_pause)
create or replace function public._publish(p_uid uuid)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare s public.pstate; un int; tot int; total int; byr jsonb; act boolean;
begin
  if exists (select 1 from public.admins where uid = p_uid) then delete from public.docs where path = 'players/' || p_uid; return; end if;
  select * into s from public.pstate where uid = p_uid;
  select coalesce((select active from public.members where uid = p_uid), true) into act;
  select count(*) filter (where i.n > 0), coalesce(sum(i.n), 0) into un, tot
    from public.inv i join public.cards c on c.key = i.card_key where i.uid = p_uid and c.live and not c.excl;
  select count(*) into total from public.cards where live and not excl;
  select coalesce(jsonb_object_agg(rarity, k), '{}'::jsonb) into byr from (select c.rarity, count(*) k from public.inv i join public.cards c on c.key = i.card_key
    where i.uid = p_uid and i.n > 0 and c.live and not c.excl group by c.rarity) q;
  insert into public.docs(path, coll, data) values ('players/' || p_uid, 'players',
    jsonb_build_object('pseudo', coalesce(s.pseudo, ''), 'unique', un, 'cards', tot, 'total', total, 'opened', coalesce(s.opened, 0), 'by', byr,
      'paused', not act, 't', (extract(epoch from now()) * 1000)::bigint))
  on conflict (path) do update set data = excluded.data;
end $function$;

create or replace function public._members_publish() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.active is distinct from old.active then
    begin perform public._publish(new.uid); exception when others then null; end;
  end if;
  return new;
end $$;
drop trigger if exists members_publish on public.members;
create trigger members_publish after update of active on public.members for each row execute function public._members_publish();

select public._publish(uid) from public.members;
