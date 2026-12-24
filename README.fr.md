# Rustine : déchets, état de la route et trafic

🇬🇧 [English version](README.md)

<img src="web/favicon.svg" width="72" alt="">

**[Ouvrir le site](https://youssouf-saouli.github.io/rustine/)**, rien à installer.

![Photo de route avec les dégâts encadrés](docs/screenshots/desktop-fr-road.png)

Un site gratuit de **Youssouf SAOULI**, avec trois outils pour regarder une rue :

- **Déchets** : encadre les déchets sur une photo.
- **Route** : encadre fissures, faïençage et nids-de-poule sur une photo.
- **Trafic** : compte les véhicules qui franchissent une ligne sur une courte vidéo.

Chaque résultat vient avec sa confiance, un curseur pour être plus ou moins strict, des suggestions et un fichier CSV. En français et en anglais. **Les images ne quittent jamais l'appareil du visiteur** : les modèles tournent dans le navigateur.

## Le lancer sur votre ordinateur

- **Windows :** double-cliquez sur `scripts/run.bat`
- **macOS / Linux :** `./scripts/run.sh`

Il s'ouvre sur http://localhost:8093. Seul Python est nécessaire, sans bibliothèque à installer. Guide débutant : [INSTALL.fr.md](docs/INSTALL.fr.md).

## Que vaut-il ?

| Mode | Test | Trouvés | Justes | Comparaison simple : trouvés / justes |
|---|---|---|---|---|
| Déchets | 327 photos TACO | 32 % | 77 % | modèle de départ : 4 % / 58 % |
| Déchets | 484 photos PlastOPol | 61 % | 82 % | modèle de départ : 13 % / 64 % |
| Route (**expérimental**) | 837 photos, pays vus à l'entraînement | 34 % | 43 % | filtre de lignes sombres : 1 % / 1 % |
| Route (**expérimental**) | 436 photos tchèques, pays jamais vu | 10 % | 21 % | filtre de lignes sombres : 0 % / 0 % |
| Trafic | 1 vidéo prise d'un pont, 51 véhicules | 46 | 46 sur 46 | détection de mouvement : 48 / 48 sur 48 |
| Trafic | 1 vidéo face à la rue, 15 véhicules | 14 | 14 sur 15 | détection de mouvement : 10 / 10 sur 16 |

« Trouvés » : part des vrais objets détectés. « Justes » : part de cadres corrects. Détails sur la page Méthode du site.

**Principales limites.** Les petits déchets et les fissures fines sont souvent oubliés. Aucun résultat ne prouve pas qu'une rue est propre ou en bon état. Les comptages de trafic n'ont été vérifiés à la main que sur deux vidéos. C'est un premier coup d'œil, pas une inspection.

## Comment ça marche

```
web/                  le site statique : HTML, CSS, modules JavaScript
web/js/worker.js      fait tourner les modèles en arrière-plan (ONNX Runtime Web)
web/js/boxes.js       de la sortie du modèle à des cadres propres
web/js/tracker.js     suit les véhicules et les compte à la ligne
web/js/advice.js      règles fixes qui choisissent les suggestions
web/models/           trois modèles YOLOX-Tiny de 5 Mo
training/             entraînement, export ONNX, mesures et comparaisons
tests/                cadres, comptage, textes, CSV, fichiers publiés
```

Réentraîner (il faut [YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) et les collections de photos listées dans [THIRD-PARTY.md](docs/THIRD-PARTY.md)) : voir [training/README.md](training/README.md), en anglais.

Tests : `node --test tests/*.test.mjs`

## Le mettre en ligne gratuitement

- **GitHub Pages :** chaque envoi publie le dossier `web/` (`.github/workflows/pages.yml`). Dans votre copie, choisissez une fois **Settings > Pages > Source : GitHub Actions**.
- **Vercel :** fonctionne aussi ; `vercel.json` ajoute deux réglages qui rendent les modèles plus rapides.

## Licence

Code : MIT, © 2026 Youssouf SAOULI ([youssouf-saouli](https://github.com/youssouf-saouli)). Le modèle « route » est sous CC BY-SA 4.0. Modèles, photos et vidéos : [THIRD-PARTY.md](docs/THIRD-PARTY.md).
