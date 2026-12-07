-- Monkey Family v29 : admin → « Débloquer toutes les cartes Pop-Culture »
-- Donne au compte admin un exemplaire de chaque carte de l'extension qu'il n'a pas encore
-- (même principe que mf_admin_unlock_all pour les cartes classiques). Migration : pop_admin_unlock_all.
create or replace function public.mf_admin_pop_unlock_all()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); n int;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  perform public._ensure(u);
  insert into public.inv(uid, card_key, n)
    select u, substr(d.path, 10), 1 from public.docs d
    where d.path ~ '^popcards/PC-[0-9]+$' and public._pop_rarity(substr(d.path, 10)) is not null
      and not exists (select 1 from public.inv i where i.uid = u and i.card_key = substr(d.path, 10) and i.n > 0)
  on conflict (uid, card_key) do update set n = greatest(public.inv.n, 1);
  get diagnostics n = row_count;
  return jsonb_build_object('added', n, 'state', public._state(u));
end $$;
revoke all on function public.mf_admin_pop_unlock_all() from public, anon;
grant execute on function public.mf_admin_pop_unlock_all() to authenticated;
