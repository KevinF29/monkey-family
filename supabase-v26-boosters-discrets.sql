-- Boosters « discrets » : un lot de boosters offert par l'admin dont les tirages n'apparaissent pas dans le fil d'actu.
-- mf_feed_quiet(uid, packs, owed) :
--   packs = nombre de prochains boosters (normaux, ouverts avec mf_open) sans annonce dans le fil ;
--   owed  = boosters encore à donner au-delà du plafond de 99 : ils sont remis dans le stock au fur et à mesure qu'il baisse.
-- Exemple (100 boosters discrets pour un joueur) : select public.mf_admin_give_quiet('<uid>', 100);  -- depuis le compte admin
-- ou, dans l'éditeur SQL : insert/update direct de mf_feed_quiet + pstate (voir mf_admin_give_quiet).

create table if not exists public.mf_feed_quiet(
  uid uuid primary key references auth.users(id) on delete cascade,
  packs int not null default 0,
  owed int not null default 0
);
alter table public.mf_feed_quiet enable row level security;  -- pas de politique : accès seulement par les fonctions

create or replace function public._quiet_give(p_uid uuid, p_n int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := greatest(0, coalesce(p_n, 0)); st int; room int; o int;
begin
  perform public._ensure(p_uid); perform public._tick(p_uid);
  select stock into st from public.pstate where uid = p_uid for update;
  room := greatest(0, 99 - st);
  update public.pstate set stock = stock + least(n, room), next_at = case when stock + least(n, room) >= 3 then null else next_at end, updated_at = now()
    where uid = p_uid returning stock into st;
  insert into public.mf_feed_quiet(uid, packs, owed) values (p_uid, n, n - least(n, room))
    on conflict (uid) do update set packs = public.mf_feed_quiet.packs + excluded.packs, owed = public.mf_feed_quiet.owed + excluded.owed
    returning owed into o;
  perform public._publish(p_uid);
  return jsonb_build_object('uid', p_uid, 'stock', st, 'owed', o);
end $$;
revoke all on function public._quiet_give(uuid, int) from public, anon, authenticated;

create or replace function public.mf_admin_give_quiet(p_uid uuid, p_n int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._check();
  if not public.is_admin() then raise exception 'admin only'; end if;
  return public._quiet_give(p_uid, least(500, greatest(1, coalesce(p_n, 1))));
end $$;
revoke all on function public.mf_admin_give_quiet(uuid, int) from public, anon;
grant execute on function public.mf_admin_give_quiet(uuid, int) to authenticated;

-- mf_open : identique, sauf (1) pas d'annonce « pull » pour un booster discret, (2) le reste du lot rentre dans le stock quand il baisse.
create or replace function public.mf_open(p_free boolean default false, p_force text default null::text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  u uuid := public._check(); adm boolean := public.is_admin(); free boolean := coalesce(p_free, false) and public.is_admin();
  s public.pstate; sp boolean := false; k int; r text; ck text; got text[] := '{}'; fresh text[] := '{}';
  h interval := make_interval(secs => public._pack_hours() * 3600);
  quiet boolean := false; o int;
begin
  perform public._ensure(u); perform public._tick(u);
  if not exists (select 1 from public.cards where live and not excl) then raise exception 'no_cards'; end if;
  if not free then
    select * into s from public.pstate where uid = u for update;
    if s.special > 0 then update public.pstate set special = special - 1 where uid = u; sp := true;
    elsif s.stock > 0 then update public.pstate set stock = stock - 1, next_at = coalesce(next_at, now() + h) where uid = u;
    else raise exception 'no_pack'; end if;
    if not sp then
      update public.mf_feed_quiet set packs = packs - 1 where uid = u and packs > 0 returning true into quiet;
      quiet := coalesce(quiet, false);
      select owed into o from public.mf_feed_quiet where uid = u for update;
      if coalesce(o, 0) > 0 then
        update public.pstate set stock = stock + 1, next_at = case when stock + 1 >= 3 then null else next_at end where uid = u and stock < 99;
        if found then update public.mf_feed_quiet set owed = owed - 1 where uid = u; end if;
      end if;
    end if;
  end if;
  for k in 1..5 loop
    r := case when k = 5 and adm and coalesce(p_force, '') <> '' then p_force when sp then public._roll_special(k) else public._roll_rarity(k) end;
    ck := null;
    select key into ck from public.cards where live and not excl and rarity = r order by random() limit 1;
    if ck is null then select key, rarity into ck, r from public.cards where live and not excl and rarity = 'Mythique' order by random() limit 1; end if;
    if ck is null then select key, rarity into ck, r from public.cards where live and not excl order by random() limit 1; end if;
    if not exists (select 1 from public.inv where uid = u and card_key = ck and n > 0) and not (ck = any(fresh)) then fresh := fresh || ck; end if;
    insert into public.inv(uid, card_key, n) values (u, ck, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
    update public.pstate set counts = jsonb_set(coalesce(counts, '{}'::jsonb), array[r], to_jsonb(coalesce((counts->>r)::int, 0) + 1)) where uid = u;
    got := got || ck;
    if public._tier(r) >= 2 and not adm and not quiet then perform public._feed(jsonb_build_object('kind', 'pull', 'uid', u::text, 'rarity', r)); end if;
  end loop;
  update public.pstate set opened = opened + 1, updated_at = now() where uid = u;
  perform public._publish(u);
  return jsonb_build_object('cards', to_jsonb(got), 'fresh', to_jsonb(fresh), 'special', sp, 'state', public._state(u));
end $function$;
