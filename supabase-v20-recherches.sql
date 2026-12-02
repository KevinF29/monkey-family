-- =====================================================================
-- Monkey Family — v20 : Recherches (vente directe)
-- Un joueur publie la carte qu'il cherche ; les potes qui l'ont en double proposent leur prix
-- (au moins 10 × la valeur de recyclage) ; l'acheteur accepte l'offre de son choix et l'échange
-- bananes contre carte se fait tout de suite. Cartes classiques seulement (pas de Pop-Culture).
-- Installé le 02/12/2026 (migration recherches_vente_directe).
-- =====================================================================

create table if not exists public.mf_wants (
  id bigserial primary key,
  buyer uuid not null,
  card_key text not null,
  created_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'open',          -- open | done | cancelled | expired
  seller uuid, price int, settled_at timestamptz
);
create index if not exists mf_wants_open on public.mf_wants(status, ends_at);

create table if not exists public.mf_want_offers (
  id bigserial primary key,
  want_id bigint not null references public.mf_wants(id) on delete cascade,
  seller uuid not null,
  price int not null,
  created_at timestamptz not null default now(),
  status text not null default 'open',          -- open | accepted | withdrawn | lost
  unique (want_id, seller)
);
alter table public.mf_wants enable row level security;        -- pas d'accès direct : tout passe par les fonctions
alter table public.mf_want_offers enable row level security;

create or replace function public._want_min(r text) returns int language sql immutable as $$
  select 10 * public._auction_price(r) $$;

create or replace function public._want_name(k text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(name), ''), 'une carte') from public.cards where key = k $$;

-- recherches arrivées au bout : fermées, offres perdues
create or replace function public._want_expire() returns void language plpgsql security definer set search_path = public as $$
declare w public.mf_wants;
begin
  for w in update public.mf_wants set status = 'expired', settled_at = now()
           where status = 'open' and ends_at <= now() returning * loop
    update public.mf_want_offers set status = 'lost' where want_id = w.id and status = 'open';
  end loop;
end $$;

create or replace function public.mf_want_post(p_key text, p_hours int default 48)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); r text; i bigint; m int; h int := coalesce(p_hours, 48); nm text; who text;
begin
  perform public._ensure(u); perform public._want_expire();
  if p_key like 'PC-%' then raise exception 'no_card'; end if;
  select rarity into r from public.cards where key = p_key and live and not excl;
  if r is null then raise exception 'no_card'; end if;
  if h not in (24, 48) then raise exception 'bad_hours'; end if;
  if exists (select 1 from public.inv where uid = u and card_key = p_key and n > 0) then raise exception 'owned'; end if;
  if exists (select 1 from public.mf_wants where buyer = u and card_key = p_key and status = 'open') then raise exception 'already'; end if;
  if (select count(*) from public.mf_wants where buyer = u and status = 'open') >= 3 then raise exception 'too_many'; end if;
  m := public._want_min(r);
  insert into public.mf_wants(buyer, card_key, ends_at) values (u, p_key, now() + make_interval(hours => h)) returning id into i;
  nm := public._want_name(p_key); who := coalesce(nullif(public._dname(u), ''), 'Un pote');
  perform public._auction_feed(jsonb_build_object('kind', 'want', 'uid', u, 'card', p_key, 'rarity', r, 'price', m));
  -- prévenir ceux qui l'ont en double
  insert into public.mf_push_queue(uid, title, body, tag)
  select i2.uid, who || ' cherche ' || nm || ' 🔎',
         'Tu l''as en double : propose-lui ton prix (dès ' || m || ' 🍌) dans Enchères → Recherches.', 'want-' || i
  from public.inv i2 join public.members mb on mb.uid = i2.uid
  where i2.card_key = p_key and i2.n >= 2 and i2.uid <> u and mb.active;
  return jsonb_build_object('id', i, 'state', public._state(u));
end $$;

create or replace function public.mf_want_offer(p_want bigint, p_price int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); w public.mf_wants; r text; m int; nm text; who text; old int;
begin
  perform public._ensure(u); perform public._want_expire();
  select * into w from public.mf_wants where id = p_want for update;
  if w.id is null or w.status <> 'open' or w.ends_at <= now() then raise exception 'gone'; end if;
  if w.buyer = u then raise exception 'own'; end if;
  if not exists (select 1 from public.inv where uid = u and card_key = w.card_key and n >= 2) then raise exception 'no_double'; end if;
  select rarity into r from public.cards where key = w.card_key;
  m := public._want_min(r);
  if p_price is null or p_price < m then raise exception 'too_low:%', m; end if;
  if p_price > 100000 then raise exception 'too_high'; end if;
  select price into old from public.mf_want_offers where want_id = w.id and seller = u and status = 'open';
  insert into public.mf_want_offers(want_id, seller, price) values (w.id, u, p_price)
  on conflict (want_id, seller) do update set price = excluded.price, status = 'open', created_at = now();
  if old is distinct from p_price then
    nm := public._want_name(w.card_key); who := coalesce(nullif(public._dname(u), ''), 'Un pote');
    insert into public.mf_push_queue(uid, title, body, tag) values (w.buyer,
      case when old is null then 'Offre pour ' || nm || ' 🤝' else 'Offre modifiée pour ' || nm end,
      who || ' te la vend ' || p_price || ' 🍌. Accepte dans Enchères → Recherches.', 'want-' || w.id);
  end if;
  return jsonb_build_object('ok', true, 'state', public._state(u));
end $$;

create or replace function public.mf_want_withdraw(p_want bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  perform public._ensure(u);
  update public.mf_want_offers set status = 'withdrawn' where want_id = p_want and seller = u and status = 'open';
  if not found then raise exception 'gone'; end if;
  return jsonb_build_object('ok', true, 'state', public._state(u));
end $$;

create or replace function public.mf_want_cancel(p_want bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  perform public._ensure(u);
  update public.mf_wants set status = 'cancelled', settled_at = now() where id = p_want and buyer = u and status = 'open';
  if not found then raise exception 'gone'; end if;
  update public.mf_want_offers set status = 'lost' where want_id = p_want and status = 'open';
  return jsonb_build_object('ok', true, 'state', public._state(u));
end $$;

create or replace function public.mf_want_accept(p_offer bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check(); o public.mf_want_offers; w public.mf_wants; r text; nm text; who text;
begin
  perform public._ensure(u); perform public._want_expire();
  select * into o from public.mf_want_offers where id = p_offer for update;
  if o.id is null then raise exception 'gone'; end if;
  select * into w from public.mf_wants where id = o.want_id for update;
  if w.buyer <> u then raise exception 'not_yours'; end if;
  if w.status <> 'open' or w.ends_at <= now() or o.status <> 'open' then raise exception 'gone'; end if;
  if exists (select 1 from public.inv where uid = u and card_key = w.card_key and n > 0) then raise exception 'owned'; end if;
  -- le vendeur doit encore avoir son double
  update public.inv set n = n - 1 where uid = o.seller and card_key = w.card_key and n >= 2;
  if not found then raise exception 'no_double'; end if;
  update public.pstate set bananas = bananas - o.price, updated_at = now() where uid = u and bananas >= o.price;
  if not found then raise exception 'no_bananas:%', o.price; end if;   -- tout est annulé (la carte revient au vendeur)
  update public.pstate set bananas = bananas + o.price, updated_at = now() where uid = o.seller;
  insert into public.inv(uid, card_key, n) values (u, w.card_key, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
  update public.mf_wants set status = 'done', seller = o.seller, price = o.price, settled_at = now() where id = w.id;
  update public.mf_want_offers set status = case when id = o.id then 'accepted' else 'lost' end where want_id = w.id and status = 'open';
  select rarity into r from public.cards where key = w.card_key;
  nm := public._want_name(w.card_key); who := coalesce(nullif(public._dname(u), ''), 'Ton pote');
  perform public._auction_feed(jsonb_build_object('kind', 'want_done', 'uid', u, 'with', o.seller, 'card', w.card_key, 'rarity', r, 'price', o.price));
  insert into public.mf_push_queue(uid, title, body, tag) values (o.seller, 'Vendu ! +' || o.price || ' 🍌',
    who || ' a accepté ton offre pour ' || nm || '.', 'want-' || w.id);
  insert into public.mf_push_queue(uid, title, body, tag)
  select f.seller, 'Recherche terminée', who || ' a choisi une autre offre pour ' || nm || '.', 'want-' || w.id
  from public.mf_want_offers f where f.want_id = w.id and f.status = 'lost' and f.seller <> o.seller;
  begin perform public._publish(u); perform public._publish(o.seller); exception when others then null; end;
  return jsonb_build_object('ok', true, 'state', public._state(u));
end $$;

-- liste pour l'écran : recherches ouvertes (avec offres) + historique de 3 jours qui me concerne
create or replace function public._wants_json(u uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'uid', w.buyer, 'pseudo', public._dname(w.buyer), 'card', w.card_key,
        'min', public._want_min(c.rarity),
        't', (extract(epoch from w.created_at) * 1000)::bigint, 'ends', (extract(epoch from w.ends_at) * 1000)::bigint,
        'sellers', (select count(*) from public.inv i join public.members mb on mb.uid = i.uid
                    where i.card_key = w.card_key and i.n >= 2 and i.uid <> w.buyer and mb.active),
        'offers', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'uid', f.seller, 'pseudo', public._dname(f.seller), 'price', f.price,
                    't', (extract(epoch from f.created_at) * 1000)::bigint) order by f.price, f.created_at)
                  from public.mf_want_offers f where f.want_id = w.id and f.status = 'open'), '[]'::jsonb)
      ) order by w.ends_at)
      from public.mf_wants w join public.cards c on c.key = w.card_key
      where w.status = 'open' and w.ends_at > now()), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(x order by (x->>'t')::bigint desc) from (
        select jsonb_build_object('id', w.id, 'uid', w.buyer, 'pseudo', public._dname(w.buyer), 'card', w.card_key, 'status', w.status,
          'seller', w.seller, 'sellerPseudo', case when w.seller is not null then public._dname(w.seller) end, 'price', w.price,
          'mine', exists (select 1 from public.mf_want_offers f where f.want_id = w.id and f.seller = u),
          't', (extract(epoch from coalesce(w.settled_at, w.ends_at)) * 1000)::bigint) x
        from public.mf_wants w
        where w.status <> 'open' and coalesce(w.settled_at, w.ends_at) > now() - interval '3 days'
          and (w.buyer = u or w.seller = u or exists (select 1 from public.mf_want_offers f where f.want_id = w.id and f.seller = u))
        order by coalesce(w.settled_at, w.ends_at) desc limit 30) q), '[]'::jsonb)) $$;

create or replace function public.mf_wants()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  perform public._ensure(u); perform public._want_expire();
  return public._wants_json(u) || jsonb_build_object('state', public._state(u));
end $$;

revoke execute on function public._want_min(text), public._want_name(text), public._want_expire(), public._wants_json(uuid) from public, anon, authenticated;
revoke execute on function public.mf_want_post(text, int), public.mf_want_offer(bigint, int), public.mf_want_withdraw(bigint),
  public.mf_want_cancel(bigint), public.mf_want_accept(bigint), public.mf_wants() from public, anon;
grant execute on function public.mf_want_post(text, int), public.mf_want_offer(bigint, int), public.mf_want_withdraw(bigint),
  public.mf_want_cancel(bigint), public.mf_want_accept(bigint), public.mf_wants() to authenticated;

-- ---------------------------------------------------------------------
-- 02/12/2026, migration recherches_annulation_auto : si l'acheteur obtient la carte autrement,
-- la recherche se ferme toute seule (statut 'obtained', offres perdues, offrants prévenus).
--  * déclencheur inv_want_obtained (after insert or update of n on inv) → _want_obtained()
--  * _want_expire ferme aussi, par sécurité, les recherches dont l'acheteur a déjà la carte
--  * mf_want_accept ferme la recherche (done) AVANT de donner la carte à l'acheteur
-- Texte complet dans la migration Supabase.

-- 02/12/2026, migration recherches_vendeurs_possibles : mf_want_sellers() = pour chaque carte classique
-- qui manque au joueur, combien de potes actifs l'ont en double (nombre seulement, jamais de noms).
create or replace function public.mf_want_sellers()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public._check();
begin
  return coalesce((select jsonb_object_agg(q.card_key, q.c) from (
      select i.card_key, count(*) c from public.inv i join public.members m on m.uid = i.uid
      where m.active and i.uid <> u and i.n >= 2 and i.card_key not like 'PC-%'
        and not exists (select 1 from public.inv j where j.uid = u and j.card_key = i.card_key and j.n > 0)
      group by i.card_key) q), '{}'::jsonb);
end $$;
revoke execute on function public.mf_want_sellers() from public, anon;
grant execute on function public.mf_want_sellers() to authenticated;
