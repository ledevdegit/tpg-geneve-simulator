# Sources de données et licences

## OpenStreetMap
- Données : routes, bâtiments, eau, parcs, rails, arrêts, lignes de transport.
- Source : API Overpass (https://overpass-api.de), récupérée au lancement du jeu
  puis mise en cache locale (IndexedDB). Aucune donnée géographique n'est
  inventée par le jeu.
- © contributeurs d'OpenStreetMap — licence ODbL 1.0
  https://www.openstreetmap.org/copyright

## SITG — Système d'information du territoire à Genève
- Données : hauteurs réelles des bâtiments (couche cadastrale
  CAD_BATIMENT_HORSOL, attribut HAUTEUR), requêtée au lancement puis mise en
  cache locale (IndexedDB).
- Open data — © République et canton de Genève (SITG)
  https://sitg.ge.ch/donnees/cad-batiment-horsol
- En cas d'indisponibilité du service, le jeu conserve les hauteurs estimées
  issues d'OpenStreetMap.

## Swisstopo / geo.admin.ch
- Données : altitudes du terrain (service public d'altitude api3.geo.admin.ch).
- © Swisstopo — https://www.swisstopo.admin.ch
- En cas d'indisponibilité du service, le jeu utilise une altitude plane de
  375 m (altitude moyenne réelle de Genève).

## Three.js
- Bibliothèque de rendu 3D, chargée depuis jsDelivr.
- Licence MIT — https://threejs.org

## Marques
- « TPG » et le logotype des Transports publics genevois appartiennent aux
  Transports publics genevois. Ce projet de fan non officiel ne prétend à
  aucune affiliation ; les livrées et couleurs reproduites sont des
  approximations artistiques.
