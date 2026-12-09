# Modèles 3D personnalisés — assets/models

Ce dossier permet d'intégrer vos propres modèles 3D (véhicules TPG, abribus,
distributeurs, panneaux…) à la place des modèles procéduraux intégrés au jeu.

## Formats pris en charge

- `.glb` (recommandé)
- `.gltf` (+ ses fichiers binaires/textures séparés)
- `.obj`

## Comment intégrer un modèle

1. Déposez votre fichier dans ce dossier (ex. `tram-cityrunner.glb`).
2. Ouvrez `manifest.json` et ajoutez une entrée dans la section `vehicles` :

```json
{
  "id": "tram",
  "category": "vehicle-tram",
  "file": "tram-cityrunner.glb",
  "scale": 1.0,
  "yOffset": 0.0,
  "yaw": 0
}
```

3. Rechargez le jeu : le modèle remplace automatiquement le véhicule procédural.

## Identifiants reconnus pour les véhicules

| `id` / `category` | Véhicule |
|---|---|
| `bus` / `vehicle-bus` | Bus standard 12 m |
| `bus_articule` / `vehicle-bus_articule` | Bus articulé 18,75 m |
| `trolleybus` / `vehicle-trolleybus` | Trolleybus articulé (perches) |
| `minibus` / `vehicle-minibus` | Minibus |
| `tram` / `vehicle-tram` | Tramway |

## Mobilier urbain

- `category: "stop-shelter"` : remplace les abris d'arrêt de bus générés.
- `category: "ticket-machine"` : distributeurs de billets (réservé).
- `category: "sign-tpg"` : panneaux TPG (réservé).

## Orientation et échelle attendues

- L'avant du véhicule doit pointer vers **+Z** (axe nord du monde 3D).
- 1 unité = 1 mètre. Un bus doit faire ≈ 12 unités de long.
- `yOffset` : si le modèle « flotte » ou s'enfonce, ajustez ce champ (en mètres).
- `yaw` : rotation initiale en degrés si le modèle est orienté autrement.

## Créer des modèles à partir de photographies

Vous pouvez générer des modèles 3D à partir de photos d'un véhicule TPG
(avant, arrière, côtés, intérieur) avec des services de reconstruction 3D
(photo-grammétrie / IA générative, ex. Meshy, Tripo, Luma, RealityScan…).
Exportez ensuite en `.glb` et suivez la procédure ci-dessus.

Conservez vos photos de référence dans `assets/references/<vehicule>/` :
elles servent de base de travail pour les futures versions du pipeline de
génération de modèles.

## Résolution des problèmes

- Modèle invisible : vérifiez le chemin du fichier et la console du navigateur (F12).
- Modèle trop grand/petit : ajustez `scale`.
- Modèle sous le sol : augmentez `yOffset`.
