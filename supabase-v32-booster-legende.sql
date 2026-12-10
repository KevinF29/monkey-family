-- v32 (10/12/2026, demande de Kévin) : emballage de booster exclusif « Une légende est née » (western),
-- pour offrir la carte « Fredho, Légende de l'Ouest ». Images : packs/legende-front.webp / legende-back.webp.
-- mf_event_save accepte la valeur d'emballage 'legende' (en plus de 'noel' et 'gaming').
do $m$
declare d text := pg_get_functiondef('public.mf_event_save(jsonb)'::regprocedure); n text;
begin
  n := replace(d, $a$if sk not in ('noel', 'gaming') then raise exception 'skin'; end if;$a$,
                  $a$if sk not in ('noel', 'gaming', 'legende') then raise exception 'skin'; end if;$a$);
  if n = d then raise exception 'motif introuvable dans mf_event_save'; end if;
  execute n;
end $m$;
