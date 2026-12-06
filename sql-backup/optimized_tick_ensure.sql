-- Optimisation minimale : conserve le verrouillage, les signatures et les droits.
CREATE OR REPLACE FUNCTION public._ensure(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if exists (select 1 from public.pstate where uid = p_uid) then return; end if;
  insert into public.pstate(uid, pseudo) values (p_uid, coalesce((select pseudo from public.members where uid = p_uid), ''))
  on conflict (uid) do nothing;
end $function$;

CREATE OR REPLACE FUNCTION public._tick(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.pstate; h interval := make_interval(secs => public._pack_hours() * 3600); n int := 0;
begin
  select * into s from public.pstate where uid = p_uid for update;
  if s.uid is null then return; end if;
  if s.stock >= 3 then
    if s.next_at is not null then update public.pstate set next_at = null where uid = p_uid; end if;
    return;
  end if;
  if s.next_at is null then
    update public.pstate set next_at = now() + h - make_interval(mins => coalesce(s.slot_bank, 0)), slot_bank = 0 where uid = p_uid;
    if coalesce(s.slot_bank, 0) = 0 then return; end if;
    select * into s from public.pstate where uid = p_uid;
  end if;
  if s.next_at > now() + h then s.next_at := now() + h; end if;  -- un événement raccourcit l'attente en cours
  while s.stock < 3 and s.next_at <= now() loop
    s.stock := s.stock + 1; n := n + 1; s.next_at := s.next_at + h;
  end loop;
  update public.pstate set stock = s.stock, next_at = case when s.stock >= 3 then null else s.next_at end, regen = regen + n where uid = p_uid
    and (stock is distinct from s.stock
      or next_at is distinct from (case when s.stock >= 3 then null else s.next_at end)
      or n <> 0);
end $function$;
