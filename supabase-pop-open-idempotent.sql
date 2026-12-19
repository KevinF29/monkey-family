-- Migration manuelle, à appliquer avant le déploiement du client idempotent.
-- Ne remplace pas mf_pop_open : les clients anciens sont toujours compatibles.
begin;
create schema if not exists mf_pop_private;
revoke all on schema mf_pop_private from public, anon, authenticated;
create table if not exists mf_pop_private.open_receipts(
  uid uuid not null,
  request_id uuid not null,
  free_requested boolean not null,
  gift_requested boolean not null,
  cards jsonb not null,
  fresh jsonb not null,
  created_at timestamptz not null default now(),
  primary key(uid, request_id)
);
alter table mf_pop_private.open_receipts enable row level security;
revoke all on table mf_pop_private.open_receipts from public, anon, authenticated;

create or replace function public.mf_pop_open_safe(
  p_request uuid, p_free boolean default false, p_gift boolean default false
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := public._check();
  f boolean := coalesce(p_free,false);
  g boolean := coalesce(p_gift,false);
  receipt mf_pop_private.open_receipts%rowtype;
  result jsonb;
begin
  if p_request is null then raise exception 'pop_request_required'; end if;
  -- Même verrou par joueur que mf_pop_open/_tick, y compris les ouvertures gratuites.
  perform 1 from public.pstate where uid=u for update;
  select * into receipt from mf_pop_private.open_receipts
    where uid=u and request_id=p_request;
  if found then
    if receipt.free_requested is distinct from f or receipt.gift_requested is distinct from g then
      raise exception 'pop_request_conflict';
    end if;
    -- Ne jamais renvoyer un ancien état d'inventaire après une autre opération.
    return jsonb_build_object('request_id',p_request,'cards',receipt.cards,'fresh',receipt.fresh,'state',public._state(u));
  end if;
  result := public.mf_pop_open(f,g);
  if coalesce(jsonb_array_length(result->'cards'),0) <> 5 or
     (select count(distinct value) from jsonb_array_elements_text(result->'cards')) <> 5 then
    -- L'exception annule aussi le débit, l'inventaire et le fil d'actualité.
    raise exception 'pop_incomplete';
  end if;
  insert into mf_pop_private.open_receipts(uid,request_id,free_requested,gift_requested,cards,fresh)
    values(u,p_request,f,g,result->'cards',coalesce(result->'fresh','[]'::jsonb));
  return result || jsonb_build_object('request_id',p_request);
end
$$;
revoke all on function public.mf_pop_open_safe(uuid,boolean,boolean) from public, anon, authenticated;
grant execute on function public.mf_pop_open_safe(uuid,boolean,boolean) to authenticated, service_role;
commit;
