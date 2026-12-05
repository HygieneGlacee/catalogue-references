"""Recherche plein texte dans les fiches et planches légères pour le panneau du chat."""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import unicodedata
from urllib.parse import unquote

BASE = Path(__file__).resolve().parents[1]
DONNEES = BASE / "Catalogue-donnees.js"
INDEX = BASE / "outils" / "recherche-brief.sqlite"
CHAMPS = ["secteur", "sujet", "cadrage", "procede", "idee", "titre", "mood", "lumiere", "couleur", "decor", "traitement", "categories", "epoque", "credit", "origines"]
POIDS = [6, 5, 5, 4, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1]


def aplatir(value):
    if isinstance(value, list):
        return " · ".join(filter(None, map(aplatir, value)))
    if isinstance(value, dict):
        return aplatir(list(value.values()))
    return str(value) if value is not None else ""


def normaliser(value):
    text = unicodedata.normalize("NFKD", aplatir(value).lower().replace("œ", "oe"))
    mots = re.findall(r"[a-z0-9]+", "".join(c for c in text if not unicodedata.combining(c)))
    aliases = {"yeux":"oeil", "mains":"main", "paumes":"paume", "gros":"gros", "dos":"dos", "corps":"corps", "sous":"sous", "iris":"iris", "bras":"bras"}
    return " ".join(aliases.get(m, m[:-1] if len(m) > 3 and m.endswith("s") else m) for m in mots)


def ouvrir_index():
    stat = DONNEES.stat()
    signature = f"1/{stat.st_size}/{stat.st_mtime_ns}"
    if INDEX.exists():
        db = sqlite3.connect(f"{INDEX.as_uri()}?mode=ro", uri=True)
        if db.execute("SELECT version FROM etat").fetchone() == (signature,):
            return db
        db.close()
    raw = DONNEES.read_text()
    fiches = json.loads(raw.removeprefix("window.CATALOGUE = ").rstrip().removesuffix(";"))["fiches"]
    with sqlite3.connect(f"{(BASE / 'Inventaire-images.sqlite').as_uri()}?mode=ro", uri=True) as inventaire:
        chemins = {os.path.normpath(os.path.join(root, rel)): sha for root, rel, sha in inventaire.execute(
            "SELECT d.chemin,f.chemin_relatif,f.sha256 FROM fichiers f JOIN dossiers d ON d.id=f.dossier_id")}
    with tempfile.NamedTemporaryFile(dir=INDEX.parent, delete=False) as tmp:
        path = Path(tmp.name)
    try:
        db = sqlite3.connect(path)
        try:
            db.execute("CREATE TABLE etat(version TEXT)")
            db.execute("INSERT INTO etat VALUES (?)", (signature,))
            db.execute("CREATE TABLE photos(numero TEXT UNIQUE, titre TEXT, idee TEXT, procede TEXT, sha TEXT, image TEXT)")
            db.execute("CREATE VIRTUAL TABLE termes USING fts5(" + ",".join(CHAMPS) + ", content='')")
            db.execute("INSERT INTO termes(termes,rank) VALUES('rank',?)", ("bm25(" + ",".join(map(str, POIDS)) + ")",))
            for f in fiches:
                numero = str(f["numero"]).zfill(3)
                original = os.path.normpath(os.path.join(BASE, unquote(f["image"])))
                proc = aplatir(f["procede_visuel"])
                rid = db.execute("INSERT INTO photos VALUES(?,?,?,?,?,?)",
                                 (numero, f["titre"], f["idee"], proc, chemins[original], f["image"])).lastrowid
                vals = dict(f, procede=proc, decor=f["matiere_decor"])
                db.execute("INSERT INTO termes(rowid," + ",".join(CHAMPS) + ") VALUES(" + ",".join("?" for _ in range(len(CHAMPS)+1)) + ")",
                           [rid, *(normaliser(vals.get(k)) for k in CHAMPS)])
            db.execute("INSERT INTO termes(termes) VALUES('optimize')")
            db.commit()
        finally:
            db.close()
        os.replace(path, INDEX)
    finally:
        path.unlink(missing_ok=True)
    return sqlite3.connect(f"{INDEX.as_uri()}?mode=ro", uri=True)


def groupe(raw):
    champ, sep, body = raw.partition("=")
    if sep and champ not in CHAMPS:
        raise ValueError(f"Champ inconnu : {champ}")
    morceaux = [normaliser(s) for s in (body if sep else raw).split("|")]
    termes = [f'"{s}"' for s in morceaux if s]
    if not termes:
        raise ValueError("Critère vide")
    return (champ + " : " if sep else "") + "(" + " OR ".join(termes) + ")"


def chercher(db, args):
    must = [groupe(c) for c in args.critere]
    if args.secteur:
        must.append(groupe("secteur=" + args.secteur))
    bonus = " OR ".join(groupe(c) for c in args.preferer)
    if not must and not bonus:
        raise ValueError("Indique au moins un critère ou une préférence.")
    base = " AND ".join(must) if must else bonus
    for exclu in args.exclure:
        base = "(" + base + ") NOT " + groupe(exclu)
    common = "WITH candidats AS (SELECT rowid,rank FROM termes WHERE termes MATCH ?)"
    params = [base]
    jointure = ""
    ordre = "c.rank"
    if must and bonus:
        common += ", bonus AS MATERIALIZED (SELECT rowid,rank FROM termes WHERE termes MATCH ?)"
        params.append(bonus)
        jointure = " LEFT JOIN bonus b ON b.rowid=c.rowid"
        ordre = "c.rank+2*coalesce(b.rank,0)"
    return db.execute(common + " SELECT p.* FROM candidats c JOIN photos p ON p.rowid=c.rowid" + jointure +
                      " ORDER BY " + ordre + ",p.numero LIMIT ?", [*params, args.limite]).fetchall()


def miniature(row):
    name = "interface/vignettes/" + row["sha"] + ".webp"
    return name if (BASE / name).is_file() else row["image"]


def planche(rows, titre):
    dossier = BASE / "selections"
    dossier.mkdir(exist_ok=True)
    digest = hashlib.sha256(json.dumps([titre, [r["numero"] for r in rows]], ensure_ascii=False).encode()).hexdigest()[:14]
    path = dossier / ("brief-" + digest + ".html")
    liens = []
    for r in rows:
        fiche = "../Catalogue.html#ref-" + r["numero"]
        liens.append('<a href="' + fiche + '" aria-label="' + html.escape("Réf. " + r["numero"] + " · " + r["titre"], quote=True) +
                     '"><img src="../' + html.escape(miniature(r), quote=True) + '" alt="' + html.escape(r["titre"], quote=True) + '" decoding="async"></a>')
    safe_title = html.escape(titre)
    page = f"""<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark"><title>{safe_title}</title>
<style>*{{box-sizing:border-box}}body{{margin:0;padding:16px;background:#090909;color:#f5f4ed;font:13px -apple-system,sans-serif}}header{{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:6px 0 16px}}h1{{font:normal clamp(23px,5vw,37px)/1.08 Georgia,serif;letter-spacing:-.04em;margin:0}}span{{white-space:nowrap;color:#aaa}}main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:5px}}a{{display:grid;place-items:center;min-width:0;background:#111}}img{{display:block;width:100%;height:clamp(170px,42vw,340px);object-fit:contain}}a:focus-visible{{outline:2px solid #dcf7ac}}</style></head>
<body><header><h1>{safe_title}</h1><span>{len(rows)} réf.</span></header><main>{''.join(liens)}</main></body></html>"""
    with tempfile.NamedTemporaryFile("w", dir=dossier, delete=False, encoding="utf-8") as tmp:
        tmp.write(page)
    os.replace(tmp.name, path)
    return path


def apercu(rows, path):
    from PIL import Image, ImageDraw, ImageOps
    cols = min(5, len(rows))
    if not cols:
        raise ValueError("Aucune vignette à afficher")
    with Image.new("RGB", (cols*178, ((len(rows)+cols-1)//cols)*174), "#141414") as plan:
        draw = ImageDraw.Draw(plan)
        for i,r in enumerate(rows):
            x,y = i%cols*178,i//cols*174
            with Image.open(BASE / unquote(miniature(r))) as photo:
                im = ImageOps.contain(photo, (174,148))
                plan.paste(im,(x+(178-im.width)//2,y))
            draw.text((x+4,y+150),r["numero"],fill="white")
        plan.save(path, format="JPEG", quality=78)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--critere",action="append",default=[],help="Obligatoire, par ex. sujet=main|doigt|paume. Répéter pour ET.")
    parser.add_argument("--secteur")
    parser.add_argument("--preferer",action="append",default=[],help="Forme souhaitée, mêmes champs et variantes.")
    parser.add_argument("--exclure",action="append",default=[])
    parser.add_argument("--limite",type=int,default=16)
    parser.add_argument("--ids",nargs="+",help="Numéros retenus, dans leur ordre d’accrochage.")
    parser.add_argument("--titre",help="Crée une planche du résultat pour le panneau latéral.")
    parser.add_argument("--apercu",type=Path,help="Écrit une planche-contact JPEG pour vérification visuelle.")
    args=parser.parse_args()
    if not 1<=args.limite<=80:
        parser.error("La limite doit être comprise entre 1 et 80.")
    db=ouvrir_index()
    db.row_factory=sqlite3.Row
    try:
        if args.ids:
            rows=[]
            for n in dict.fromkeys(s.upper().zfill(3) for s in args.ids):
                row=db.execute("SELECT * FROM photos WHERE numero=?",(n,)).fetchone()
                if row is None:
                    parser.error(f"Référence inconnue : {n}")
                rows.append(row)
        else:
            rows=chercher(db,args)
        if args.apercu and rows:
            apercu(rows,args.apercu)
        if args.titre and rows:
            print(planche(rows,args.titre).as_uri())
        for row in rows:
            print(f"{row['numero']} · {row['titre']} — {row['idee']} [{row['procede']}]")
        if not rows:
            print("Aucune correspondance.")
    except ValueError as exc:
        parser.error(str(exc))
    finally:
        db.close()


if __name__=="__main__":
    main()
