-- =====================================================================
-- Extension Pop-Culture : boosters, inventaire, recyclage et enchères côté serveur
-- Caché tant que mf_pop_cfg.open = false : seul l'admin y a accès.
-- Les cartes Pop-Culture sont dans la même table inv que les cartes classiques,
-- avec leur numéro (PC-001…) comme clé. Le catalogue est la collection docs « popcards/ ».
-- Pas de marché d'échanges pour l'extension (mf_market_post refuse déjà les clés inconnues).
-- =====================================================================

create table if not exists public.mf_pop_cfg(
  id int primary key default 1 check (id = 1),
  open boolean not null default false
);
insert into public.mf_pop_cfg(id, open) values (1, false) on conflict (id) do nothing;
alter table public.mf_pop_cfg enable row level security;

alter table public.pstate add column if not exists pop_opened integer not null default 0;

-- accès : extension ouverte à tous, ou admin
create or replace function public._pop_ok(p_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select open from public.mf_pop_cfg where id = 1), false)
      or exists (select 1 from public.admins where uid = p_uid) $$;

-- catalogue : rareté et nom d'une carte Pop-Culture (null si elle n'existe pas)
create or replace function public._pop_rarity(p_key text) returns text
language sql stable security definer set search_path to 'public' as $$
  select d.data->>'rarity' from public.docs d
  where d.path = 'popcards/' || p_key and p_key ~ '^PC-[0-9]+$'
    and coalesce(d.data->>'del', '') <> 'true' and coalesce(trim(d.data->>'name'), '') <> ''
    and d.data->>'rarity' in ('rare','super-rare','ultra-rare','epique','legendaire','secret') $$;

create or replace function public._pop_name(p_key text) returns text
language sql stable security definer set search_path to 'public' as $$
  select trim(d.data->>'name') from public.docs d where d.path = 'popcards/' || p_key $$;

-- valeur en bananes (recyclage et mise de départ aux enchères), choisie par Kévin le 01/12/2026
create or replace function public._pop_value(r text) returns integer
language sql immutable as $$
  select case r when 'rare' then 2 when 'super-rare' then 4 when 'ultra-rare' then 8
    when 'epique' then 20 when 'legendaire' then 50 when 'secret' then 100 else 0 end $$;

-- nom affiché d'une rareté Pop-Culture (fil d'actu, notifications)
create or replace function public._pop_rname(r text) returns text
language sql immutable as $$
  select case r when 'rare' then 'Rare' when 'super-rare' then 'Super Rare' when 'ultra-rare' then 'Ultra Rare'
    when 'epique' then 'Épique' when 'legendaire' then 'Légendaire' when 'secret' then 'Secret' else r end $$;

-- tirage de la rareté d'une carte : groupes cartes 1-2 / carte 3 / cartes 4-5, taux de docs « popconfig/rates »
create or replace function public._pop_roll(k int) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare g text := case when k <= 2 then 's12' when k = 3 then 's3' else 's45' end; t jsonb; tot numeric := 0; x numeric; r text;
  ks text[] := array['rare','super-rare','ultra-rare','epique','legendaire','secret'];
begin
  select d.data->g into t from public.docs d where d.path = 'popconfig/rates';
  if t is null or jsonb_typeof(t) <> 'object' then
    t := (case g when 's12' then '{"rare":70,"super-rare":22,"ultra-rare":8}'
                 when 's3'  then '{"rare":60,"super-rare":27,"ultra-rare":12.5,"epique":0.5}'
                 else '{"super-rare":35,"ultra-rare":30,"epique":22,"legendaire":9,"secret":4}' end)::jsonb;
  end if;
  foreach r in array ks loop
    begin tot := tot + greatest(0, coalesce((t->>r)::numeric, 0)); exception when others then null; end;
  end loop;
  if tot <= 0 then return 'rare'; end if;
  x := random() * tot;
  foreach r in array ks loop
    begin x := x - greatest(0, coalesce((t->>r)::numeric, 0)); exception when others then null; end;
    if x < 0 then return r; end if;
  end loop;
  return 'rare';
end $$;

-- état du joueur : on ajoute « pop » (extension visible pour lui) et « popOpened »
create or replace function public._state(p_uid uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare s public.pstate;
begin
  select * into s from public.pstate where uid = p_uid;
  return jsonb_build_object(
    'opened', s.opened, 'bananas', s.bananas, 'stock', s.stock, 'special', s.special,
    'nextAt', coalesce((extract(epoch from s.next_at) * 1000)::bigint, 0),
    'styles', to_jsonb(s.styles), 'style', s.style, 'counts', s.counts, 'pseudo', s.pseudo,
    'owned', coalesce((select jsonb_object_agg(card_key, n) from public.inv where uid = p_uid and n > 0), '{}'::jsonb),
    'now', (extract(epoch from now()) * 1000)::bigint,
    'packMs', (public._pack_hours() * 3600000)::bigint,
    'rewards', coalesce((select jsonb_agg(cat) from public.mf_rewards where uid = p_uid), '[]'::jsonb),
    'xpacks', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'skin', e.skin, 'n', cardinality(e.cards)) order by x.ord)
      from unnest(s.xpacks) with ordinality x(id, ord) join public.mf_events e on e.id = x.id), '[]'::jsonb),
    'rpacks', to_jsonb(coalesce(s.rpacks, '{}')),
    'pop', public._pop_ok(p_uid), 'popOpened', coalesce(s.pop_opened, 0),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'kind', e.kind, 'hours', e.hours, 'boosters', e.boosters,
        'message', e.message, 'card', e.card_key, 'skin', e.skin, 'n', cardinality(e.cards), 'bananas', e.bananas, 'ends', (extract(epoch from e.ends_at) * 1000)::bigint) order by e.ends_at)
      from public.mf_events e where now() >= e.starts_at and now() < e.ends_at and (e.target is null or e.target = p_uid)), '[]'::jsonb));
end $function$;

-- ouvrir un booster Pop-Culture : prend un booster du stock commun (3 par jour, 1 toutes les 8 h).
-- Les boosters « en plus » (spéciaux, exclusifs, de rareté) restent classiques.
create or replace function public.mf_pop_open(p_free boolean default false)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  u uuid := public._check(); free boolean := coalesce(p_free, false) and public.is_admin();
  s public.pstate; k int; r text; ri int; ck text; got text[] := '{}'; fresh text[] := '{}';
  ks text[] := array['rare','super-rare','ultra-rare','epique','legendaire','secret'];
  h interval := make_interval(secs => public._pack_hours() * 3600);
begin
  if not public._pop_ok(u) then raise exception 'pop_closed'; end if;
  perform public._ensure(u); perform public._tick(u);
  if not exists (select 1 from public.docs where path like 'popcards/PC-%') then raise exception 'no_cards'; end if;
  if not free then
    select * into s from public.pstate where uid = u for update;
    if s.stock > 0 then update public.pstate set stock = stock - 1, next_at = coalesce(next_at, now() + h) where uid = u;
    else raise exception 'no_pack'; end if;
  end if;
  for k in 1..5 loop
    r := public._pop_roll(k); ri := array_position(ks, r); ck := null;
    -- une carte de la rareté tirée, pas deux fois la même dans un booster ; sinon la rareté juste en dessous, puis au-dessus
    while ck is null and ri >= 1 loop
      select substr(d.path, 10) into ck from public.docs d
       where d.path like 'popcards/PC-%' and d.data->>'rarity' = ks[ri] and coalesce(d.data->>'del', '') <> 'true'
         and coalesce(trim(d.data->>'name'), '') <> '' and not (substr(d.path, 10) = any(got))
       order by random() limit 1;
      if ck is null then ri := ri - 1; end if;
    end loop;
    if ck is null then
      ri := array_position(ks, r) + 1;
      while ck is null and ri <= 6 loop
        select substr(d.path, 10) into ck from public.docs d
         where d.path like 'popcards/PC-%' and d.data->>'rarity' = ks[ri] and coalesce(d.data->>'del', '') <> 'true'
           and coalesce(trim(d.data->>'name'), '') <> '' and not (substr(d.path, 10) = any(got))
         order by random() limit 1;
        ri := ri + 1;
      end loop;
    end if;
    if ck is null then exit; end if;
    r := public._pop_rarity(ck);
    if not exists (select 1 from public.inv where uid = u and card_key = ck and n > 0) then fresh := fresh || ck; end if;
    insert into public.inv(uid, card_key, n) values (u, ck, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
    got := got || ck;
    if r in ('legendaire', 'secret') then
      perform public._feed(jsonb_build_object('kind', 'pop_pull', 'uid', u::text, 'rarity', r, 'card', ck));
    end if;
  end loop;
  update public.pstate set pop_opened = coalesce(pop_opened, 0) + 1, updated_at = now() where uid = u;
  return jsonb_build_object('cards', to_jsonb(got), 'fresh', to_jsonb(fresh), 'state', public._state(u));
end $function$;

-- recycler les doubles Pop-Culture (une carte, une rareté, ou tout)
create or replace function public.mf_pop_recycle(p_key text default null, p_count integer default null, p_rarity text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare u uuid := public._check(); gain int := 0; row record; k int; r text;
begin
  if not public._pop_ok(u) then raise exception 'pop_closed'; end if;
  for row in select i.card_key, i.n from public.inv i
             where i.uid = u and i.n > 1 and i.card_key like 'PC-%' and (p_key is null or p_key = '' or i.card_key = p_key)
             for update of i loop
    r := public._pop_rarity(row.card_key);
    if r is null or (p_rarity is not null and p_rarity <> '' and r <> p_rarity) then continue; end if;
    k := least(row.n - 1, coalesce(case when p_key is null or p_key = '' then null else p_count end, row.n - 1));
    if k > 0 then
      update public.inv set n = n - k where uid = u and card_key = row.card_key;
      gain := gain + k * public._pop_value(r);
    end if;
  end loop;
  update public.pstate set bananas = bananas + gain, updated_at = now() where uid = u;
  return jsonb_build_object('gain', gain, 'state', public._state(u));
end $function$;

-- admin : ouvrir ou fermer l'extension à tous les joueurs
create or replace function public.mf_pop_set_open(p_open boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.mf_pop_cfg set open = coalesce(p_open, false) where id = 1;
  return jsonb_build_object('open', coalesce(p_open, false));
end $function$;

-- ---------- enchères : les cartes Pop-Culture y sont acceptées ----------
create or replace function public.mf_auction_post(p_key text, p_hours integer default 24)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare u uuid := public._check(); r text; i bigint; p int; pop boolean := p_key like 'PC-%';
begin
  perform public._ensure(u);
  perform public._auction_settle();
  if pop then
    if not public._pop_ok(u) then raise exception 'no_card'; end if;
    r := public._pop_rarity(p_key);
  else
    select rarity into r from public.cards where key = p_key and live and not excl;
  end if;
  if r is null then raise exception 'no_card'; end if;
  if (select count(*) from public.mf_auctions where seller = u and status = 'open') >= 5 then raise exception 'too_many'; end if;
  update public.inv set n = n - 1 where uid = u and card_key = p_key and n >= 2;
  if not found then raise exception 'no_double'; end if;
  if coalesce(p_hours, 24) not in (6, 12, 24) then raise exception 'bad_hours'; end if;
  p := case when pop then greatest(1, public._pop_value(r)) else public._auction_price(r) end;
  insert into public.mf_auctions(seller, card_key, start_price, ends_at) values (u, p_key, p, now() + make_interval(hours => coalesce(p_hours, 24))) returning id into i;
  perform public._auction_feed(jsonb_build_object('kind', 'auction', 'uid', u, 'card', p_key, 'rarity', r, 'price', p, 'hours', coalesce(p_hours, 24), 'pop', pop));
  begin perform public._publish(u); exception when others then null; end;
  return jsonb_build_object('id', i, 'state', public._state(u));
end $function$;

create or replace function public._auction_settle()
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare a public.mf_auctions; n int := 0; r text;
begin
  for a in select * from public.mf_auctions where status = 'open' and ends_at <= now() order by ends_at for update skip locked loop
    if a.top_uid is not null then
      insert into public.inv(uid, card_key, n) values (a.top_uid, a.card_key, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
      update public.pstate set bananas = bananas + a.top_bid where uid = a.seller;
      update public.mf_auctions set status = 'sold', settled_at = now() where id = a.id;
      if a.card_key like 'PC-%' then r := public._pop_rarity(a.card_key); else select rarity into r from public.cards where key = a.card_key; end if;
      perform public._auction_feed(jsonb_build_object('kind', 'auction_sold', 'uid', a.top_uid, 'with', a.seller, 'card', a.card_key, 'rarity', r, 'price', a.top_bid, 'pop', a.card_key like 'PC-%'));
      begin perform public._publish(a.top_uid); exception when others then null; end;
    else
      insert into public.inv(uid, card_key, n) values (a.seller, a.card_key, 1) on conflict (uid, card_key) do update set n = public.inv.n + 1;
      update public.mf_auctions set status = 'unsold', settled_at = now() where id = a.id;
      begin perform public._publish(a.seller); exception when others then null; end;
    end if;
    n := n + 1;
  end loop;
  return n;
end $function$;

create or replace function public.mf_auction_bid(p_id bigint, p_amount integer)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare u uuid := public._check(); a public.mf_auctions; need int; nm text; ps text;
begin
  perform public._ensure(u);
  perform public._auction_settle();
  select * into a from public.mf_auctions where id = p_id for update;
  if a.id is null or a.status <> 'open' or a.ends_at <= now() then raise exception 'gone'; end if;
  if a.card_key like 'PC-%' and not public._pop_ok(u) then raise exception 'gone'; end if;
  if a.seller = u then raise exception 'own'; end if;
  if a.top_uid = u then raise exception 'already_top'; end if;
  need := case when a.top_bid is null then a.start_price else a.top_bid + 1 end;
  if p_amount is null or p_amount < need then raise exception 'too_low:%', need; end if;
  if p_amount > 1000000 then raise exception 'too_high'; end if;
  update public.pstate set bananas = bananas - p_amount where uid = u and bananas >= p_amount;
  if not found then raise exception 'no_bananas'; end if;
  if a.top_uid is not null then update public.pstate set bananas = bananas + a.top_bid where uid = a.top_uid; end if;  -- l'enchérisseur dépassé récupère ses bananes
  update public.mf_auctions set top_bid = p_amount, top_uid = u, bids = bids + 1,
    ends_at = greatest(ends_at, now() + interval '45 seconds') where id = a.id;
  insert into public.mf_auction_bids(auction_id, uid, amount) values (a.id, u, p_amount);
  -- prévenir celui qui vient d'être dépassé (notification envoyée dans la minute, s'il les a activées)
  if a.top_uid is not null and a.top_uid <> u then
    if a.card_key like 'PC-%' then nm := public._pop_name(a.card_key); else select name into nm from public.cards where key = a.card_key; end if;
    select pseudo into ps from public.pstate where uid = u;
    insert into public.mf_push_queue(uid, title, body, tag) values (a.top_uid, 'Tu as été dépassé !',
      coalesce(nullif(ps, ''), 'Quelqu''un') || ' a enchéri ' || p_amount || ' 🍌 sur ' || coalesce(trim(nm), 'ta carte') || '. Surenchéris avant la fin !', 'auction-' || a.id);
  end if;
  return jsonb_build_object('outbid', a.top_uid, 'state', public._state(u));
end $function$;

-- la liste des ventes ne montre les cartes Pop-Culture qu'à ceux qui ont accès à l'extension
create or replace function public.mf_auctions()
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare u uuid := public._check(); pk boolean;
begin
  perform public._ensure(u);
  perform public._auction_settle();
  pk := public._pop_ok(u);
  return jsonb_build_object(
    'now', (extract(epoch from now()) * 1000)::bigint,
    'open', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'uid', a.seller, 'pseudo', ps.pseudo, 'card', a.card_key,
        'start', a.start_price, 'top', a.top_bid, 'topUid', a.top_uid, 'topPseudo', pt.pseudo, 'bids', a.bids,
        't', (extract(epoch from a.created_at) * 1000)::bigint, 'ends', (extract(epoch from a.ends_at) * 1000)::bigint) order by a.ends_at)
      from public.mf_auctions a left join public.pstate ps on ps.uid = a.seller left join public.pstate pt on pt.uid = a.top_uid
      where a.status = 'open' and (pk or a.card_key not like 'PC-%')), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(x order by (x->>'t')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'uid', a.seller, 'pseudo', ps.pseudo, 'card', a.card_key, 'status', a.status,
          'top', a.top_bid, 'topUid', a.top_uid, 'topPseudo', pt.pseudo, 'bids', a.bids,
          't', (extract(epoch from coalesce(a.settled_at, a.ends_at)) * 1000)::bigint) x
        from public.mf_auctions a left join public.pstate ps on ps.uid = a.seller left join public.pstate pt on pt.uid = a.top_uid
        where a.status <> 'open' and coalesce(a.settled_at, a.ends_at) > now() - interval '3 days'
          and (pk or a.card_key not like 'PC-%')
          and (a.seller = u or a.top_uid = u or exists (select 1 from public.mf_auction_bids b where b.auction_id = a.id and b.uid = u))
        order by coalesce(a.settled_at, a.ends_at) desc limit 40) q), '[]'::jsonb),
    'mybids', coalesce((select jsonb_agg(distinct b.auction_id) from public.mf_auction_bids b join public.mf_auctions a on a.id = b.auction_id
        where b.uid = u and a.status = 'open'), '[]'::jsonb),
    'state', public._state(u));
end $function$;

-- droits : fonctions internes fermées, fonctions du jeu réservées aux joueurs connectés
revoke execute on function public._pop_ok(uuid) from public, anon, authenticated;
revoke execute on function public._pop_rarity(text) from public, anon, authenticated;
revoke execute on function public._pop_name(text) from public, anon, authenticated;
revoke execute on function public._pop_roll(int) from public, anon, authenticated;
revoke execute on function public._pop_value(text) from public, anon, authenticated;
revoke execute on function public._pop_rname(text) from public, anon, authenticated;
revoke execute on function public.mf_pop_open(boolean) from public, anon;
revoke execute on function public.mf_pop_recycle(text, integer, text) from public, anon;
revoke execute on function public.mf_pop_set_open(boolean) from public, anon;
grant execute on function public.mf_pop_open(boolean) to authenticated;
grant execute on function public.mf_pop_recycle(text, integer, text) to authenticated;
grant execute on function public.mf_pop_set_open(boolean) to authenticated;
