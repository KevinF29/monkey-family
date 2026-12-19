# Mise en production Pop-Culture : reprise idempotente

**Ne jamais lancer les tests sur la production.** La PR #3 reste en brouillon. Le moteur graphique V4.7 est validé, ce changement ne touche pas aux assets, taux ou sons.

## Déploiement (après validation et accord)
1. Vérifier la CI PostgreSQL 17 isolée et les tests navigateur.
2. Appliquer le script SQL `supabase-pop-open-idempotent.sql` sur Supabase avant la publication du frontend ; contrôler les droits et l'existence de la RPC. L'ancienne RPC n'est pas modifiée et reste disponible pour les anciennes versions.
3. Publier le nouveau frontend et SW V4.8 ensemble. S'il manque la nouvelle RPC, l'ouverture s'arrête sans revenir silencieusement à l'ancienne.
4. Tester une ouverture, perte de réseau, rechargement, reprise depuis le bouton « Reprendre le booster Pop-Culture », et vérifier stock +5 cartes. N'utiliser que le backend isolé pour les tests avant mise en production.

## Garanties et limites
- Un UUID persistant par tentative et par compte/appareil, aucun nouveau UUID lors d'un timeout ; le client acquitte après application de l'état.
- Le serveur verrouille pstate, enregistre le reçu dans le même commit et rend les mêmes cartes lors du rejeu. Le reçu ne contient pas la collection entière ; le rejeu renvoie l'état courant.
- Le reçu est privé, inaccessible à anon/authenticated, et la RPC vérifie l'appartenance par _check ; elle protège uniquement la demande identique. Deux demandes distinctes (notamment deux appareils) peuvent légitimement consommer deux boosters si le stock le permet. Web Locks empêche les ouvertures simultanées d'onglets compatibles.
- Si le stockage local est effacé, l'UUID est perdu ; ne pas effacer les données pendant une reprise incertaine. Ne pas supprimer les reçus sans politique explicite de rétention.
- Le script SQL est indépendant du déploiement GitHub Pages et ne change ni les taux, ni les anciens clients. Aucun paiement/projet Supabase supplémentaire pour les tests.
- La fixture est composée de cartes et comptes fictifs et de la définition réelle de mf_pop_open et de ses helpers au 19 décembre ; _state, _feed et l'auth sont simulés. Le test simultané utilise deux connexions PostgreSQL séparées.
