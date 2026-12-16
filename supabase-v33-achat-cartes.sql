-- v33 (16/12/2026, demande de Kévin) : retour de l'achat des cartes manquantes à la Boutique,
-- pour que tout le monde complète le classeur classique avant la sortie de l'extension Pop-Culture.
-- Ouvert du lundi 21/12/2026 à 0 h au vendredi 25/12/2026 à 14 h (heure de Paris) ; l'admin peut acheter tout le temps.
-- Prix = prix minimum d'une offre dans les Recherches (_want_min = 10 × recyclage) + 10 % (20 % au départ, changé le 16/12 à 22 h 46), arrondi au-dessus :
-- Commune 11, Peu commune 22, Rare 55, Épique 110, Légendaire 275, Mythique 550, Secret 880, Originel 1 650 🍌.
-- Cartes classiques seulement (pas d'exclusives, pas de Pop-Culture), une seule fois par carte (on ne peut pas acheter une carte qu'on a).

create table if not exists public.mf_cardshop_cfg (
  id int primary key default 1 check (id = 1),
  open_from timestamptz not null,
  open_until timestamptz not null,
  markup numeric not null default 1.1
);
insert into public.mf_cardshop_cfg(id, open_from, open_until)
values (1, '2026-12-21 00:00:00 Europe/Paris', '2026-12-25 14:00:00 Europe/Paris')
on conflict (id) do nothing;
alter table public.mf_cardshop_cfg enable row level security;

create table if not exists public.mf_card_buys (
  id bigserial primary key,
  uid uuid not null,
  card_key text not null,
  price int not null,
  t timestamptz not null default now()
);
create index if not exists mf_card_buys_uid on public.mf_card_buys(uid);
alter table public.mf_card_buys enable row level security;

create or replace function public._shop_price(r text) returns int language sql stable security definer set search_path = public as $$
  select ceil(public._want_min(r) * coalesce((select markup from public.mf_cardshop_cfg where id = 1), 1.1))::int $$;

create or replace function public._shop_open() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select now() >= open_from and now() < open_until from public.mf_cardshop_cfg where id = 1), false) $$;

-- pour l'écran : ouvert ou non, dates, prix par rareté, nombre de cartes achetées
create or replace function public.mf_cardshop_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); c public.mf_cardshop_cfg;
begin
  select * into c from public.mf_cardshop_cfg where id = 1;
  return jsonb_build_object(
    'open', public._shop_open(), 'admin', public.is_admin(),
    'from', (extract(epoch from c.open_from) * 1000)::bigint, 'until', (extract(epoch from c.open_until) * 1000)::bigint,
    'prices', (select jsonb_object_agg(r, public._shop_price(r)) from unnest(array['Commune','Peu commune','Rare','Épique','Légendaire','Mythique','Secret','Originel']) r),
    'bought', (select count(*) from public.mf_card_buys where uid = u));
end $$;

create or replace function public.mf_buy_card(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); r text; p int;
begin
  perform public._ensure(u);
  if not (public._shop_open() or public.is_admin()) then raise exception 'shop_closed'; end if;
  if p_key is null or p_key like 'PC-%' then raise exception 'no_card'; end if;
  select rarity into r from public.cards where key = p_key and live and not excl;
  if r is null then raise exception 'no_card'; end if;
  if exists (select 1 from public.inv where uid = u and card_key = p_key and n > 0) then raise exception 'owned'; end if;
  p := public._shop_price(r);
  update public.pstate set bananas = bananas - p, updated_at = now() where uid = u and bananas >= p;
  if not found then raise exception 'no_bananas:%', p; end if;
  insert into public.inv(uid, card_key, n) values (u, p_key, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
  insert into public.mf_card_buys(uid, card_key, price) values (u, p_key, p);
  begin perform public._publish(u); exception when others then null; end;
  return jsonb_build_object('ok', true, 'price', p, 'state', public._state(u));
end $$;

revoke execute on function public._shop_price(text), public._shop_open() from public, anon, authenticated;
revoke execute on function public.mf_cardshop_status(), public.mf_buy_card(text) from public, anon;
grant execute on function public.mf_cardshop_status(), public.mf_buy_card(text) to authenticated;

-- 16/12/2026 22 h 46 (demande de Kévin) : +10 % au lieu de +20 %
update public.mf_cardshop_cfg set markup = 1.1 where id = 1;
