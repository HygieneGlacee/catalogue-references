"""Publie un index de consultation local à partir de l'inventaire et des huit pilotes."""

import json
import os
import re
import sqlite3
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

BASE = Path(__file__).resolve().parents[1]
CHAMPS = {"Secteur":"secteur","Mood":"mood","Lumière":"lumiere","Couleur":"couleur",
          "Cadrage":"cadrage","Sujet":"sujet","Matière/décor":"matiere_decor",
          "Traitement":"traitement","Époque":"epoque"}
ORIGINES = {1:"IMAGES",2:"Instagram",3:"Pinterest"}


def contenu(element):
    return "".join(element.itertext()).strip()


def pilotes():
    page=(BASE/"References-pilotes.html").read_text()
    resultat={}
    for index,match in enumerate(re.finditer(r"<article\b.*?</article>",page,re.S),1):
        fragment=match.group().replace("<details open>",'<details open="open">')
        article=ET.fromstring(re.sub(r"<img ([^>]*?)(?<!/)>",r"<img \1/>",fragment))
        ann=article.find("div[@class='annotation']")
        concept=ann.find("dl[@class='concept']").findall("dd")
        fiche={"numero":f"P{index:02}","titre":contenu(ann.find("h2")),
               "categories":contenu(ann.find("div[@class='categories']")).replace("Catégorie à déterminer","À déterminer").split(" / "),
               "idee":contenu(concept[0]),"procede_visuel":[contenu(x) for x in concept[1].findall("span")],
               "credit":{},"sources":[]}
        for ligne in ann.findall("details/dl/div"):
            k=contenu(ligne.find("dt")); v=ligne.find("dd")
            if k=="Crédit":
                for champ in v.findall("span"):
                    label=contenu(champ.find("b"))
                    fiche["credit"][{"Photographe":"photographe","Année":"annee","Marque":"marque"}[label]]=contenu(champ)[len(label):].strip()
                fiche["sources"]=[[contenu(a),a.get("href")] for a in v.findall("a")]
            else:
                texte=contenu(v)
                fiche[CHAMPS[k]]=texte if k in ("Époque","Couleur") else texte.split(" · ")
        resultat[article.get("id")]=fiche
    if len(resultat)!=8: raise ValueError("Planche pilote incomplète")
    return resultat


def fiche_initiale(numero, relatif):
    return {"numero":numero, "titre":Path(relatif).stem, "categories":["À déterminer"],
            "secteur":[], "mood":[], "lumiere":[], "couleur":"", "cadrage":[],
            "sujet":[], "matiere_decor":[], "traitement":[], "epoque":None, "idee":"",
            "procede_visuel":[], "credit":{}, "sources":[]}


def exporter():
    db=sqlite3.connect(f"file:{BASE/'Inventaire-images.sqlite'}?mode=ro",uri=True,timeout=30)
    personnel=db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='origines_locales'").fetchone()
    origines=dict(db.execute("SELECT dossier_id,libelle FROM origines_locales")) if personnel else ORIGINES
    anciens={} if personnel else pilotes()
    records={}
    total=db.execute("SELECT count(*) FROM contenus WHERE type_media='fixe'").fetchone()[0]
    requete="""SELECT c.sha256,fc.fiche_json,c.ancre_fiche_pilote,d.id,d.chemin,f.chemin_relatif,fc.mode_analyse,s.position
    FROM contenus c JOIN fichiers f USING(sha256) JOIN dossiers d ON d.id=f.dossier_id
    LEFT JOIN fiches_classement fc USING(sha256)
    LEFT JOIN suite_classement s USING(sha256)
    WHERE fc.sha256 IS NOT NULL OR c.ancre_fiche_pilote IS NOT NULL OR (? AND s.position IS NOT NULL)
    ORDER BY d.id,f.chemin_relatif"""
    for sha,brut,ancre,folder,root,rel,mode,numero in db.execute(requete,(bool(personnel),)):
        if sha not in records:
            if brut:
                fiche=json.loads(brut)
            elif ancre:
                fiche=anciens[ancre].copy()
            else:
                fiche=fiche_initiale(numero,rel)
            fiche.pop("sha256",None)
            fiche["annotation_locale"]=bool(mode and mode.startswith("Local ·") and "vérifié" not in mode and "contrôlé" not in mode)
            fiche["origines"]=[]
            fiche["image"]=quote(os.path.relpath(Path(root)/rel,BASE),safe="/")
            records[sha]=fiche
        if origines[folder] not in records[sha]["origines"]:
            records[sha]["origines"].append(origines[folder])
    db.close()
    if personnel:
        total=len(records)
    ordered=sorted(records.values(),key=lambda d:(isinstance(d["numero"],int),d["numero"]))
    dest=BASE/"Catalogue-donnees.js"
    with tempfile.NamedTemporaryFile("w",encoding="utf8",dir=BASE,delete=False) as file:
        file.write("window.CATALOGUE = ")
        json.dump({"total":total,"fiches":ordered},file,ensure_ascii=False,separators=(",",":"))
        file.write(";\n")
        temp=Path(file.name)
    os.replace(temp,dest)
    return len(ordered),total


if __name__=="__main__":
    n,total=exporter()
    print(f"{n} / {total} références dans Catalogue.html")
