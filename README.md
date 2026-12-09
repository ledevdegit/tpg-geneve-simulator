# TPG Genève Simulator

Simulateur 3D des transports publics genevois, jouable dans le navigateur.
Conduisez bus, trolleybus, minibus et tramways TPG dans une reproduction 3D
de Genève construite à partir de données géographiques réelles.

> Simulateur non officiel, sans aucune affiliation avec les TPG.
> Projet de fan à but pédagogique et récréatif.

## Lancer le jeu

Le jeu est une application web statique : servez le dossier avec n'importe
quel serveur HTTP, par exemple :

```bash
python3 -m http.server 8000
# puis ouvrez http://localhost:8000
```

ou

```bash
npx serve .
```

Une connexion internet est nécessaire au premier lancement : le jeu
télécharge les données réelles de Genève (routes, bâtiments, cours d'eau,
arrêts, lignes) depuis l'API Overpass/OpenStreetMap, puis les met en cache
localement (IndexedDB) pour les lancements suivants.

## Commandes

| Touche | Action |
|---|---|
| `Z` / `↑` (ou `W` en QWERTY) | Accélérer |
| `S` / `↓` | Freiner / reculer |
| `Q` / `←` (ou `A` en QWERTY) | Tourner à gauche |
| `D` / `→` | Tourner à droite |
| `E` | Ouvrir / fermer les portes |
| `F` | Changer de caméra |
| `C` | Entrer dans la cabine / en sortir |
| `H` | Klaxon |
| `T` | Horaires de la ligne |
| `M` | Carte |
| `Échap` | Pause |

Compatible AZERTY et QWERTY (touches physiques + flèches).

## Fonctionnalités (version actuelle)

- Genève centrale en 3D (Cornavin, quais du Mont-Blanc, Plainpalais,
  Rive, ponts du Rhône…) générée depuis les données OpenStreetMap réelles :
  routes, bâtiments volumétriques avec textures de façades, parcs avec arbres,
  lac Léman, Rhône et Arve, rails de tram, caténaires trolleybus.
- Parc de véhicules TPG jouable : bus standard, bus articulé, trolleybus
  articulé avec perches, minibus, tramway — livrée TPG (blanc/violet),
  girouettes ligne + destination, intérieurs et cabines de conduite.
- Lignes TPG réelles : les lignes de bus, trolleybus et tram présentes dans
  la zone sont lues directement depuis OpenStreetMap (relations `route`),
  avec leurs arrêts réels. Horaires simulés d'après la fréquence réelle.
- Montée/descente de passagers aux arrêts, attente aux abris, compteur de
  voyageurs, terminus annoncé.
- Circulation routière IA : voitures, taxis, camions et bus suivant les vraies
  routes (graphe de voies OSM), feux tricolores fonctionnels aux carrefours
  équipés, respect des voies, distance de sécurité, piétons sur les trottoirs.
- 4 caméras : cabine (1ʳᵉ personne), poursuite, orbite extérieure, caméra
  libre (glisser + molette).
- Cycle jour/nuit complet, météo (dégagé, nuageux, pluie, brouillard),
  éclairage nocturne des bâtiments et lampadaires.
- Interface : menu principal, garage, sélection de lignes avec carte,
  HUD (vitesse, portes, prochain arrêt, passagers, horloge, météo),
  réglages graphiques (qualité, ombres, distance, trafic, piétons, météo,
  heure, vitesse du temps, sons).
- Modèles personnalisés : déposez vos `.glb`/`.gltf`/`.obj` dans
  `assets/models/` et déclarez-les dans `manifest.json`
  (voir [assets/models/README.md](assets/models/README.md)).

## Sources de données et licences

- **OpenStreetMap** : routes, bâtiments, eau, parcs, rails, arrêts, lignes.
  © contributeurs d'OpenStreetMap, licence ODbL 1.0
  (https://www.openstreetmap.org/copyright). Les données sont récupérées via
  l'API Overpass au lancement puis mises en cache locale.
- **Swisstopo** : altitudes du terrain via le service public d'altitude de
  geo.admin.ch (https://api3.geo.admin.ch). © Swisstopo. En cas
  d'indisponibilité, le jeu utilise une altitude plane de 375 m (altitude
  réelle de Genève).
- Three.js : licence MIT (https://threejs.org).

## Structure du projet

```
index.html              Point d'entrée
css/style.css           Interface
js/
  main.js               Boucle de jeu, chargement, orchestration
  config.js             Zone, constantes, réglages, requête Overpass
  geo.js                Projection géographique, utilitaires
  input.js              Clavier (AZERTY/QWERTY/flèches)
  audio.js              Sons (moteur, portes, klaxon)
  ui.js                 Menus, garage, lignes, carte, HUD, réglages
  cameras.js            Caméras (cabine, poursuite, orbite, libre)
  data/osm.js           Overpass API, cache IndexedDB, parsing
  data/swisstopo.js     Altitudes Swisstopo (repli : 375 m)
  world/                Terrain, routes, bâtiments, eau, rails, mobilier, ciel
  vehicles/             Specs, modèles procéduraux, physique, modèles custom
  traffic/              Graphe de voies, IA circulation, feux, piétons
  lines/                Lignes TPG, tracés, arrêts, passagers
assets/models/          Vos modèles 3D personnalisés (voir README interne)
```

## Ajouter une ligne TPG

Les lignes sont chargées automatiquement depuis OpenStreetMap. Pour ajouter
d'autres lignes hors de la zone actuelle :

1. Élargissez `ZONE` dans `js/config.js` (attention aux performances).
2. Les relations OSM `route=bus|trolleybus|tram` avec `operator=TPG` sont
   détectées automatiquement, avec leurs arrêts (`stop_position`/`platform`).

## Feuille de route

- Quartiers supplémentaires (Carouge, Vernier, Meyrin) et zone élargie.
- Tramways sur plusieurs branches avec aiguillages.
- Dépôts TPG (Bachet, Jonction) et mise en service/dépôt.
- Modèles 3D authentiques des véhicules (pipeline photo → modèle 3D,
  voir assets/models/README.md).
- Passagers plus détaillés (sièges occupés, validation).
- Trafic piétonnier aux passages piétons et feux piétons.
- Multijoueur léger et sauvegardes de service.
