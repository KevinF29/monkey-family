-- v31 : l'admin peut offrir des boosters de rareté (Légendaire, Mythique, Secret, Originel) via les événements.
-- Nouveau type d'événement 'rpack' : la rareté est rangée dans mf_events.skin, le nombre dans mf_events.boosters (1 à 10).
-- À la réception (_grant), les boosters s'ajoutent à pstate.rpacks (comme ceux gagnés au casino).
alter table public.mf_events drop constraint if exists mf_events_kind_check;
alter table public.mf_events add constraint mf_events_kind_check check (kind in ('gift', 'special', 'speed', 'card', 'xpack', 'bananas', 'rpack'));

do $$
declare d text; n text;
begin
  -- 1) enregistrement de l'événement
  d := pg_get_functiondef('public.mf_event_save(jsonb)'::regprocedure);
  n := replace(d, $a$if k not in ('gift', 'special', 'speed', 'card', 'xpack', 'bananas') then raise exception 'kind'; end if;$a$,
    $a$if k not in ('gift', 'special', 'speed', 'card', 'xpack', 'bananas', 'rpack') then raise exception 'kind'; end if;
  if k = 'rpack' then
    sk := p->>'skin';
    if sk is null or sk not in ('Légendaire', 'Mythique', 'Secret', 'Originel') then raise exception 'rarity'; end if;
    b := greatest(1, least(10, b));
  end if;$a$);
  n := replace(n, $a$if k in ('gift', 'special') and b < 1$a$, $a$if k in ('gift', 'special', 'rpack') and b < 1$a$);
  if n = d or position('''rpack''' in n) = 0 then raise exception 'mf_event_save: remplacement impossible'; end if;
  execute n;

  -- 2) distribution aux joueurs
  d := pg_get_functiondef('public._grant(uuid)'::regprocedure);
  n := replace(d, $a$kind in ('gift', 'special', 'xpack') and boosters > 0$a$, $a$kind in ('gift', 'special', 'xpack', 'rpack') and boosters > 0$a$);
  n := replace(n, $a$elsif e.kind = 'xpack' then update public.pstate set xpacks = xpacks || array_fill(e.id, array[e.boosters]) where uid = p_uid; end if;$a$,
    $a$elsif e.kind = 'xpack' then update public.pstate set xpacks = xpacks || array_fill(e.id, array[e.boosters]) where uid = p_uid;
    elsif e.kind = 'rpack' then update public.pstate set rpacks = coalesce(rpacks, '{}') || array_fill(e.skin, array[e.boosters]), updated_at = now() where uid = p_uid; end if;$a$);
  n := replace(n, $a$case when e.kind in ('card', 'xpack', 'bananas') then 0 else e.boosters end$a$, $a$case when e.kind in ('card', 'xpack', 'bananas', 'rpack') then 0 else e.boosters end$a$);
  n := replace(n, $a$'bananas', e.bananas, 'rw', rr,$a$, $a$'bananas', e.bananas, 'rw', rr, 'rpack', case when e.kind = 'rpack' then e.boosters else 0 end, 'rarity', case when e.kind = 'rpack' then e.skin end,$a$);
  if n = d or position('''rarity''' in n) = 0 or position('array_fill(e.skin' in n) = 0 then raise exception '_grant: remplacement impossible'; end if;
  execute n;

  -- 3) texte de la notification
  d := pg_get_functiondef('public.mf_push_due()'::regprocedure);
  n := replace(d, $a$when e.kind = 'card' then 'Une carte exclusive t''attend !'$a$,
    $a$when e.kind = 'card' then 'Une carte exclusive t''attend !'
        when e.kind = 'rpack' then case when e.boosters > 1 then e.boosters || ' boosters ' || e.skin || ' t''attendent !' else 'Un booster ' || e.skin || ' t''attend !' end$a$);
  if n = d then raise exception 'mf_push_due: remplacement impossible'; end if;
  execute n;
end $$;
