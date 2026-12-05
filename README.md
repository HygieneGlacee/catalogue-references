# Bibliothèque de références

Ce dépôt contient le code du catalogue photo local et de sa variante Exploration. Le repère Git `stable-2026-12-05` enregistre les deux interfaces telles qu’elles fonctionnent sur le Mac.

## Utiliser le catalogue sur le Mac

Ouvrir `Catalogue.html` pour la galerie classique, ou `Rendus/Exploration/Catalogue.html` pour comparer des références et parcourir les suggestions par idée, ambiance ou composition. Les deux pages lisent les ressources de la bibliothèque locale.

## Reprendre le développement

- `interface/` contient la galerie classique, la recherche et le lecteur de modèles visuels.
- `outils/` contient les scripts de classement, de recherche et de construction du catalogue.
- `Travail/Exploration/` contient les sources de la variante et le script qui calcule les associations visuelles. Les quatre fichiers d’interface correspondants dans `Rendus/Exploration/` sont ceux que le navigateur ouvre.

La liste des chemins suivis est définie dans `.gitignore`. Pour ajouter un outil, inscrire son chemin dans cette liste et vérifier les fichiers préparés avec `git diff --cached --stat`.

Les originaux, vignettes, vidéos, sélections, modèles, index et bases de fiches se conservent et se sauvegardent sur le Mac. Une copie du dépôt sur une autre machine a besoin de ces ressources locales pour afficher les références.
