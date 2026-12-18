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
Depuis la racine : node --test tests/pop-cinema.test.cjs

## Validation dans un environnement isolé
Ne pas utiliser les comptes ou données réelles pour simuler de vrais tirages.
Dans Studio Pop-Culture > Animations : Tester 5 cartes (A/B).
Ces boutons affichent des cartes du catalogue sans RPC d'ouverture, ni
attribution de cartes. La configuration Supabase est inchangée sur cette branche.
Vérifier vidéo V5, les 7 raretés, fond final, inclinaison, balayage, récapitulatif,
mode rapide, sons/son coupé, réduction des animations, réseau coupé, double clic.
Vérifier ensuite le vrai tirage seulement sur un backend de test.
