# Validation de la branche Pop-Culture cinématique

- Aucune migration SQL et aucun changement des taux.
- Aucun asset privé de carte ajouté au dépôt : le rendu reste MF_POP.draw.
- Le serveur attribue le booster une seule fois avant la présentation. Le verrou
  en mémoire empêche la concurrence dans la page, et Web Locks refuse les appels
  simultanés entre onglets sur les navigateurs compatibles. Cela ne remplace pas
  l'idempotence serveur (rejeu après timeout / autre appareil).
- Les vidéos H.264 720x1280 sont dans packs/pop-cinema-v1/ ; elles sont
  demandées seulement selon la rareté. Le SW ne précache pas les MP4 et ne
  capture pas les requêtes Range. Les JPG finaux sont cacheables à la demande.
- Les effets PSFX existants sont rejoués aux repères vidéo ; aucun son n'est
  gravé dans les MP4.
- Les choix de l'atelier non couverts par une vidéo restent dans le moteur
  historique. Les boosters classiques / événements ne changent pas.
- Le parcours principal Pop-Culture est remplacé ; le vieux parcours de
  l'atelier est maintenu comme repli et protégé contre appels concurrents.

## Tests locaux
Depuis la racine : node --test tests/pop-cinema.test.cjs tests/pop-booster-v5.test.cjs tests/pop-booster-v6.test.cjs tests/pop-opening.test.cjs

## Validation dans un environnement isolé
Ne pas utiliser les comptes ou données réelles pour simuler de vrais tirages.
Dans Studio Pop-Culture > Animations : Tester 5 cartes (A/B).
Ces boutons affichent des cartes du catalogue sans RPC d'ouverture, ni
attribution de cartes. La configuration Supabase est inchangée sur cette branche.
Vérifier modèle V6, replis V5/2D, les 7 raretés, fond final, inclinaison, balayage, récapitulatif,
mode rapide, sons/son coupé, réduction des animations, réseau coupé, double clic.
Vérifier ensuite le vrai tirage seulement sur un backend de test.

## Validation avant la mise en production (19 décembre 2026)
- V4.7 : moteur 3D V6 et mode 2D validés sur téléphone par le propriétaire.
- Audit SQL en lecture seule : mf_pop_open verrouille pstate pour le stock normal et cadeau (FOR UPDATE) ; l'attribution inv et le débit du stock partagent la transaction. Catalogue : 329 cartes éligibles, 7 raretés.
- Limite restante : une réponse perdue après le commit ne permet pas de retrouver le résultat par identifiant de requête. Deux appareils peuvent consommer deux boosters valides si le stock le permet. Ne pas confondre verrou navigateur et idempotence serveur. Aucun rejeu automatique de mutation.
- Le type cadeau/normal est fixé au début de la présentation ; le résultat doit contenir exactement cinq identifiants connus et distincts, sinon synchronisation de l'état sans inventer des cartes.
- Aucun test n'a appelé mf_pop_open sur la production. Ne pas publier de cartes privées dans le site de test public. Pour tester de véritables attributions, créer un backend isolé et un catalogue fictif ; pour tester les véritables illustrations, utiliser un aperçu admin authentifié sans mutation.
- Avant fusion : vérifier une seule attribution par demande, reprise réseau, deux appareils, stock épuisé, cadeau, retour à la base, cache/chargement mobile. La reprise idempotente nécessite une migration séparée validée sur un backend isolé.
