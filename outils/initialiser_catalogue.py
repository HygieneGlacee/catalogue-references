"""Crée ou actualise l’inventaire d’une installation personnelle depuis ses dossiers photo."""
import argparse
import hashlib
import os
import sqlite3
from pathlib import Path

from exporter_catalogue import BASE, exporter

EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
SCHEMA = (
    "CREATE TABLE dossiers(id INTEGER PRIMARY KEY, chemin TEXT NOT NULL UNIQUE)",
    "CREATE TABLE origines_locales(dossier_id INTEGER PRIMARY KEY REFERENCES dossiers, libelle TEXT NOT NULL)",
    "CREATE TABLE contenus(sha256 TEXT PRIMARY KEY, octets INTEGER NOT NULL, type_media TEXT NOT NULL, format TEXT NOT NULL, ancre_fiche_pilote TEXT)",
    "CREATE TABLE fichiers(dossier_id INTEGER NOT NULL REFERENCES dossiers, chemin_relatif TEXT NOT NULL, sha256 TEXT NOT NULL REFERENCES contenus, PRIMARY KEY(dossier_id,chemin_relatif))",
    "CREATE INDEX fichiers_empreinte ON fichiers(sha256)",
    "CREATE TABLE suite_classement(position INTEGER PRIMARY KEY, sha256 TEXT NOT NULL UNIQUE REFERENCES contenus)",
    "CREATE TABLE fiches_classement(sha256 TEXT PRIMARY KEY REFERENCES contenus, mode_analyse TEXT NOT NULL, fiche_json TEXT NOT NULL)",
)


def inventorier(db, racine):
    db.execute("INSERT OR IGNORE INTO dossiers(chemin) VALUES(?)", (str(racine),))
    ident, = db.execute("SELECT id FROM dossiers WHERE chemin=?", (str(racine),)).fetchone()
    db.execute("INSERT OR IGNORE INTO origines_locales VALUES(?,?)", (ident, racine.name))
    db.execute("DELETE FROM fichiers WHERE dossier_id=?", (ident,))

    def erreur(exc):
        raise exc

    for rep, dossiers, noms in os.walk(racine, onerror=erreur):
        dossiers[:] = sorted(d for d in dossiers if not d.startswith("."))
        for nom in sorted(noms):
            path = Path(rep) / nom
            if nom.startswith(".") or path.suffix.lower() not in EXTENSIONS or path.is_symlink() or not path.is_file():
                continue
            with path.open("rb") as f:
                sha = hashlib.file_digest(f, "sha256").hexdigest()
                taille = os.fstat(f.fileno()).st_size
            db.execute("INSERT OR IGNORE INTO contenus VALUES(?,?,'fixe',?,NULL)", (sha, taille, path.suffix[1:].upper()))
            db.execute("INSERT OR IGNORE INTO suite_classement(sha256) VALUES(?)", (sha,))
            db.execute("INSERT INTO fichiers VALUES(?,?,?)", (ident, str(path.relative_to(racine)), sha))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dossiers", nargs="+", type=Path)
    roots = [p.expanduser().resolve() for p in parser.parse_args().dossiers]
    for root in roots:
        if not root.is_dir() or root == BASE or BASE in root.parents or root in BASE.parents:
            parser.error(f"Choisir un dossier photo distinct du dossier du code : {root}")
    inventaire = BASE / "Inventaire-images.sqlite"
    if not inventaire.exists() and (BASE / "Catalogue-donnees.js").exists():
        parser.error("Un catalogue existe déjà ici. Utiliser une nouvelle copie du code.")
    with sqlite3.connect(inventaire, timeout=30) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if tables and "origines_locales" not in tables:
            parser.error("Cet inventaire appartient à une autre installation. Utiliser une nouvelle copie du code.")
        if not tables:
            for stmt in SCHEMA:
                db.execute(stmt)
        for root in dict.fromkeys(roots):
            inventorier(db, root)
    n, _ = exporter()
    print(f"{n} images. Ouvrir Rendus/Navigation-rangees/Catalogue.html.")


if __name__ == "__main__":
    main()
