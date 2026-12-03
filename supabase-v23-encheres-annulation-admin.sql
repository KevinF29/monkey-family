-- v23 : l'admin peut annuler n'importe quelle vente aux enchères en cours, même avec des enchères.
-- La carte revient au vendeur, le meilleur enchérisseur récupère ses bananes, les deux sont prévenus.
create or replace function public.mf_auction_admin_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := public._check(); a public.mf_auctions; nm text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select * into a from public.mf_auctions where id = p_id for update;
  if a.id is null or a.status <> 'open' then raise exception 'gone'; end if;
  insert into public.inv(uid, card_key, n) values (a.seller, a.card_key, 1)
    on conflict (uid, card_key) do update set n = public.inv.n + 1;
  if a.top_uid is not null then
    update public.pstate set bananas = bananas + a.top_bid where uid = a.top_uid;
  end if;
  update public.mf_auctions set status = 'cancelled', settled_at = now() where id = a.id;
  if a.card_key like 'PC-%' then nm := public._pop_name(a.card_key); else select name into nm from public.cards where key = a.card_key; end if;
  nm := coalesce(trim(nm), 'ta carte');
  if a.seller <> u then
    insert into public.mf_push_queue(uid, title, body, tag) values (a.seller, 'Vente annulée',
      'L''admin a annulé ta vente de ' || nm || ' : la carte est revenue dans ta collection.', 'auction-' || a.id);
  end if;
  if a.top_uid is not null and a.top_uid <> u then
    insert into public.mf_push_queue(uid, title, body, tag) values (a.top_uid, 'Vente annulée',
      'L''admin a annulé la vente de ' || nm || ' : tes ' || a.top_bid || ' 🍌 t''ont été rendues.', 'auction-' || a.id);
  end if;
  begin perform public._publish(a.seller); exception when others then null; end;
  if a.top_uid is not null then begin perform public._publish(a.top_uid); exception when others then null; end; end if;
  return jsonb_build_object('refunded', a.top_bid, 'to', a.top_uid, 'state', public._state(u));
end $$;
revoke all on function public.mf_auction_admin_cancel(bigint) from public, anon;
grant execute on function public.mf_auction_admin_cancel(bigint) to authenticated;
