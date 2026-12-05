-- v28 : un cadeau (événement) peut contenir un lancer de la roulette des boosters de rareté.
-- mf_events.rw = true → à la réception (_grant), une rareté est tirée (Légendaire, Mythique, Secret
-- ou Originel, 25 % chacune, comme le calendrier de l'Avent), le booster est ajouté (_give_rpack)
-- et la rareté est renvoyée dans le cadeau (clé "rw") : l'appli lance la roulette qui s'arrête dessus.
alter table public.mf_events add column if not exists rw boolean not null default false;

do $m$
declare d text;
begin
  d := pg_get_functiondef('public._grant(uuid)'::regprocedure);
  if position('declare out jsonb := ''[]''::jsonb; e record;' in d) = 0
     or position('    if e.bananas > 0 then update public.pstate set bananas = bananas + e.bananas where uid = p_uid; end if;' in d) = 0
     or position('''bananas'', e.bananas,' in d) = 0 then raise exception '_grant : motif introuvable'; end if;
  d := replace(d, 'declare out jsonb := ''[]''::jsonb; e record;', 'declare out jsonb := ''[]''::jsonb; e record; rr text;');
  d := replace(d, '    if e.bananas > 0 then update public.pstate set bananas = bananas + e.bananas where uid = p_uid; end if;',
    '    if e.bananas > 0 then update public.pstate set bananas = bananas + e.bananas where uid = p_uid; end if;
    rr := null;
    if e.rw then
      rr := (array[''Légendaire'', ''Mythique'', ''Secret'', ''Originel''])[1 + floor(random() * 4)::int];
      perform public._give_rpack(p_uid, rr);
    end if;');
  d := replace(d, '''bananas'', e.bananas,', '''bananas'', e.bananas, ''rw'', rr,');
  execute d;
end $m$;
