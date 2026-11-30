-- Monkey Family — Arène, 01/12/2026 (demande de Kévin) : déjà installé dans Supabase
-- (migrations arene_retrait_expedition_criee et arene_coco_ninja_rotation).
--
-- 1. L'Expédition et La Criée aux bananes sont retirées (les potes ne les aiment pas) :
--    cachées aux joueurs, tâches automatiques arrêtées, plus d'alternance. Rien n'est supprimé.
--    Pour les remettre : open = true dans mf_exp_cfg / mf_cri_cfg, arena_alt = '{exp,cri}',
--    puis cron.schedule('mf-expedition', '* * * * *', 'select public._exp_tick()') et
--    cron.schedule('mf-criee', '* * * * *', 'select public._cri_tick()').
update public.mf_exp_cfg set open = false where id = 1;
update public.mf_cri_cfg set open = false where id = 1;
update public.mf_casino_cfg set arena_alt = '{}' where id = 1;
select cron.unschedule('mf-expedition');
select cron.unschedule('mf-criee');
update public.mf_casino_week set games = array_remove(array_remove(games, 'exp'), 'cri') where week = public._casino_monday();
--
-- 2. Coco Ninja ouvert à tous et ajouté au tour des jeux compétitifs (un par semaine) :
--    30/11 Flying Monkey (+ Coco Ninja tout de suite, à la place de L'Expédition), 07/12 Coco Ninja, 14/12 Monkey Rush,
--    21/12 Monkey Jump, 28/12 Flying Monkey, 04/01 Coco Ninja…
update public.mf_casino_cfg set arena_pool = '{fly,ninja,rush,jump}' where id = 1;
update public.mf_ninja_cfg set open = true where id = 1;
update public.mf_casino_week set games = array_append(games, 'ninja') where week = public._casino_monday() and not ('ninja' = any(games));
