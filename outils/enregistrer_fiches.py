"""Enregistre les annotations visuelles dans l'inventaire, une transaction par fiche."""

import json
import sqlite3
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
MOODS = set("sensuel froid solaire mystérieux ludique brut onirique iconique intime minimaliste sophistiqué tendu".split())
CATEGORIES = {"Campagne", "Éditorial", "Packshot-still life", "Beauté-portrait", "À déterminer"}
CHAMPS = {
    "titre", "categories", "secteur", "mood", "lumiere", "couleur", "cadrage",
    "sujet", "matiere_decor", "traitement", "epoque", "idee", "procede_visuel",
    "credit", "sources", "categorie_proposee",
}


def enregistrer(db, numero, sha256, fiche, mode):
    if not CHAMPS <= fiche.keys() or not fiche["idee"] or not fiche["titre"]:
        raise ValueError(f"Fiche {numero} incomplète")
    if not 1 <= len(fiche["mood"]) <= 2 or set(fiche["mood"]) - MOODS:
        raise ValueError(f"Mood non reconnu sur la fiche {numero}")
    if not fiche["categories"] or set(fiche["categories"]) - CATEGORIES:
        raise ValueError(f"Catégorie non reconnue sur la fiche {numero}")
    for key in ("secteur", "sujet", "cadrage", "lumiere", "matiere_decor", "traitement", "procede_visuel"):
        if not isinstance(fiche[key], list) or not fiche[key] or not all(isinstance(s, str) and s.strip() for s in fiche[key]):
            raise ValueError(f"Champ {key} invalide sur la fiche {numero}")
    with db:
        assoc = db.execute("SELECT sha256 FROM suite_classement WHERE position=?", (numero,)).fetchone()
        if assoc != (sha256,):
            raise ValueError(f"L'original de la fiche {numero} a changé")
        fiche = dict(fiche, numero=numero, sha256=sha256)
        result = db.execute(
            "INSERT INTO fiches_classement(sha256,mode_analyse,fiche_json) VALUES(?,?,?) "
            "ON CONFLICT(sha256) DO NOTHING",
            (sha256, mode, json.dumps(fiche, ensure_ascii=False)),
        )
        return result.rowcount


if __name__ == "__main__":
    db = sqlite3.connect(BASE / "Inventaire-images.sqlite", timeout=30)
    db.execute("PRAGMA foreign_keys=ON")
    count = 0
    for record in json.load(sys.stdin):
        count += enregistrer(db, record["numero"], record["sha256"], record["fiche"], record["mode"])
    print(f"{count} nouvelles fiches enregistrées.")
