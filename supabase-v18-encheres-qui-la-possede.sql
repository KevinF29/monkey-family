-- =====================================================================
-- Monkey Family — v18 : enchères, « combien de potes ont déjà cette carte »
-- Pour chacun des doubles du joueur : combien d'autres potes actifs (hors admins) la possèdent.
-- Renvoie seulement des nombres, jamais de noms. Lecture seule. Installé le 01/12/2026 (migration encheres_qui_la_possede).
-- =====================================================================
create or replace function public.mf_card_owners()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare u uuid := public._check();
begin
  return jsonb_build_object(
    'n', (select count(*) from public.members m where m.active and m.uid <> u
            and not exists (select 1 from public.admins a where a.uid = m.uid)),
    'pop', coalesce((select open from public.mf_pop_cfg where id = 1), false),
    'have', coalesce((select jsonb_object_agg(q.card_key, q.c) from (
        select i.card_key, count(*) c from public.inv i join public.members m on m.uid = i.uid
        where m.active and i.uid <> u and i.n > 0
          and not exists (select 1 from public.admins a where a.uid = i.uid)
          and i.card_key in (select card_key from public.inv where uid = u and n > 1)
        group by i.card_key) q), '{}'::jsonb));
end $$;
revoke execute on function public.mf_card_owners() from public, anon;
grant execute on function public.mf_card_owners() to authenticated;
