-- Monkey Family — La Dégaine : titres permanents dans le classement (demande de Kévin le 10/12/2026)
-- Premier titre : « 🤠 Légende de l'Ouest » pour Fredho (44 V – 13 D, record 112 ms, 6 revanches gagnées sur 6).
-- mf_deg_cfg.titles = { "<uid>": "<titre>" } ; _deg_board renvoie 'title' pour chaque joueur.
-- Pour en ajouter / retirer un : update public.mf_deg_cfg set titles = titles || '{"<uid>":"<titre>"}' where id = 1;
--                                update public.mf_deg_cfg set titles = titles - '<uid>' where id = 1;

alter table public.mf_deg_cfg add column if not exists titles jsonb not null default '{}'::jsonb;

update public.mf_deg_cfg set titles = titles || jsonb_build_object(
  (select p.uid::text from public._duel_people() p where public._duel_name(p.uid) = 'Fredho' limit 1), '🤠 Légende de l''Ouest')
where id = 1 and exists(select 1 from public._duel_people() p where public._duel_name(p.uid) = 'Fredho');

create or replace function public._deg_board()
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select x.uid from public._duel_people() x where not exists (select 1 from public.admins a where a.uid = x.uid)),
  res as (
    select d.id, x.uid, x.ms, d.status, d.winner, d.stake
    from public.mf_degaines d cross join lateral (values (d.a, d.a_ms), (d.b, d.b_ms)) x(uid, ms)
    where d.status in ('done', 'draw')),
  tt as (select titles from public.mf_deg_cfg where id = 1)
  select coalesce(jsonb_agg(row order by (row->>'played')::int = 0, (row->>'net')::int desc, (row->>'best')::int nulls last, row->>'name'), '[]'::jsonb)
  from (
    select jsonb_build_object('uid', p.uid, 'name', public._duel_name(p.uid),
      'played', count(r.id), 'w', count(r.id) filter (where r.winner = p.uid),
      'l', count(r.id) filter (where r.winner is not null and r.winner <> p.uid),
      'net', coalesce(sum(case when r.winner = p.uid then r.stake when r.winner is not null then -r.stake else 0 end), 0),
      'best', min(r.ms) filter (where r.ms > 0),
      'avg', round(avg(r.ms) filter (where r.ms > 0)),
      'fd', count(r.id) filter (where r.ms < 0),
      'title', (select tt.titles ->> p.uid::text from tt)) as row
    from p left join res r on r.uid = p.uid
    group by p.uid) t $$;

revoke execute on function public._deg_board() from public, anon, authenticated;
