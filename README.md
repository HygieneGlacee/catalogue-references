# Bibliothèque de références

Ce dépôt contient le code du catalogue photo local. Le repère Git `stable-2026-12-05` conserve la version classique et la première variante Exploration.

## Installer sa propre bibliothèque

Depuis une copie du code, suivre le [guide d’installation sur Mac](Installation.md) pour choisir ses dossiers photo, construire leurs index et, si souhaité, activer le classement local par IA.

## Utiliser le catalogue sur le Mac

Pour explorer une bibliothèque déjà indexée, ouvrir la [navigation par rangées](Rendus/Navigation-rangees/Catalogue.html). Les trois pictogrammes sous chaque photo permettent de suivre une idée, une ambiance ou une composition. Le [mémo de navigation](Rendus/Navigation-rangees/Navigation-et-enjeux.md) explique les gestes et le fonctionnement de l’accueil.

La [galerie classique](Catalogue.html) et la [première variante Exploration](Rendus/Exploration/Catalogue.html) utilisent les mêmes ressources locales.

## Reprendre le développement

- `interface/` contient la galerie classique, la recherche et le lecteur de modèles visuels.
- `outils/` contient les scripts de classement, de recherche et de construction du catalogue.
- `Travail/Exploration/` contient les sources de la variante et le script qui calcule les associations visuelles. Les quatre fichiers d’interface correspondants dans `Rendus/Exploration/` sont ceux que le navigateur ouvre.
- `Travail/Navigation-rangees/` contient la version de travail de la navigation par rangées. Sa version à ouvrir et son mémo se trouvent dans `Rendus/Navigation-rangees/`.

La liste des chemins suivis est définie dans `.gitignore`. Pour ajouter un outil, inscrire son chemin dans cette liste et vérifier les fichiers préparés avec `git diff --cached --stat`.

Les originaux, vignettes, vidéos, sélections, modèles, index et bases de fiches se conservent et se sauvegardent sur le Mac. Une copie du dépôt sur une autre machine a besoin de ces ressources locales pour afficher les références.
