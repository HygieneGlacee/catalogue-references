# Installer le catalogue avec ses propres photos

Cette procédure s’adresse à une personne qui utilise le Terminal sur Mac. Le dossier du code devient le dossier de son catalogue. Les originaux restent dans les dossiers photo choisis. Le logiciel crée sur place un inventaire, des fiches de départ, puis des vignettes et des index.

## 1. Récupérer le code

Accepter l’invitation au dépôt privé et cloner le dépôt avec son propre compte GitHub. On peut aussi décompresser une archive du code reçue du propriétaire. Dans les deux cas, utiliser une nouvelle copie, dans un dossier distinct des photos.

```sh
git clone https://github.com/HygieneGlacee/catalogue-references.git
cd catalogue-references
```

Les commandes suivantes se lancent à la racine de cette copie. L’exemple utilise Python 3.12. Remplacer les chemins entre guillemets par ceux de ses propres dossiers.

## 2. Afficher ses premières photos

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python outils/initialiser_catalogue.py "/chemin/vers/mes photos" "/chemin/vers/un autre dossier"
```

Un seul dossier suffit. Les sous-dossiers sont inclus. Deux fichiers de contenu identique comptent pour une référence, même si leurs noms diffèrent. L’inventaire accepte JPEG, PNG, WebP et HEIC/HEIF. Pour un premier essai, prendre un petit dossier de JPEG ou de PNG.

Ouvrir **Rendus/Navigation-rangees/Catalogue.html** dans le navigateur. Les noms de fichiers servent de titres et le filtre Dossier reprend les noms des dossiers choisis. Le premier affichage utilise les originaux. L’étape suivante prépare les vignettes et les trois parcours visuels.

## 3. Activer les associations visuelles

Installer les dépendances dans l’environnement Python activé. Télécharger le petit modèle public, puis construire les index locaux. Prévoir FFmpeg si Pillow ne peut pas lire les HEIC/HEIF. [Source du modèle SqueezeNet](https://huggingface.co/onnxmodelzoo/squeezenet1.1-7/blob/main/squeezenet1.1-7.onnx)

```sh
python -m pip install Pillow numpy opencv-python-headless onnx
curl --fail --location --output .venv/squeezenet1.1-7.onnx https://huggingface.co/onnxmodelzoo/squeezenet1.1-7/resolve/main/squeezenet1.1-7.onnx
python outils/preparer_modele_visuel.py .venv/squeezenet1.1-7.onnx
python outils/indexer_galerie.py
python Travail/Exploration/indexer_echos.py
```

Recharger la galerie. Sous une photo, essayer **Même idée**, **Même ambiance** et **Même composition**. Cette étape utilise les pixels des photos pour rapprocher formes, matières, palettes et compositions. La recherche par image fonctionne également. Tout le calcul sur les photos se déroule sur l’ordinateur. [Mémo de navigation](Rendus/Navigation-rangees/Navigation-et-enjeux.md)

## 4. Ajouter les descriptions et tags par IA, si souhaité

Les filtres éditoriaux tels que secteur et mood se remplissent au fur et à mesure de l’annotation. Le moteur prévu est Qwen3-VL-8B-Instruct en local. Ses deux fichiers représentent environ 5,8 Go. Le script attend les trois chemins suivants, relatifs au dossier du code.

| Ressource | Emplacement attendu |
|---|---|
| Serveur llama.cpp, avec ses bibliothèques macOS voisines et le droit d’exécution | `outils/vision-locale/llama-b12843/llama-server` |
| Modèle de description Q4_K_M | `outils/vision-locale/Qwen3VL-8B-Instruct-Q4_K_M.gguf` |
| Projecteur visuel Q8_0 | `outils/vision-locale/mmproj-Qwen3VL-8B-Instruct-Q8_0.gguf` |

Télécharger la distribution macOS de llama.cpp correspondant au Mac et conserver ensemble son exécutable et ses bibliothèques. Placer les deux fichiers GGUF aux emplacements du tableau. [Versions officielles de llama.cpp](https://github.com/ggml-org/llama.cpp/releases) · [Fichiers officiels de Qwen](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct-GGUF/tree/main)

Pour annoter un premier lot de dix photos, puis vérifier les tags dans la galerie :

```sh
python outils/classer_local.py --limit 10 --parallel 1
```

Relancer sans `--limit 10` pour poursuivre. Les fiches déjà enregistrées sont conservées. Pour demander une pause, créer le fichier `outils/vision-locale/pause`. Retirer ce fichier avant de relancer. Les images restent locales et ce classement ne demande aucune clé API.

## Quand les dossiers changent

Réactiver l’environnement avec `source .venv/bin/activate`. Relancer l’étape 2 sur chaque dossier modifié, puis les deux commandes d’indexation de l’étape 3. L’inventaire met à jour les chemins. Les images dont le contenu est identique conservent leur numéro et leurs annotations. Relancer le classement facultatif pour décrire les nouvelles images.
