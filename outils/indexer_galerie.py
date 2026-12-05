"""Prépare les miniatures et empreintes de composition du catalogue local."""
import base64
import concurrent.futures
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import threading
from urllib.parse import unquote

import cv2
import numpy as np
from PIL import Image, ImageFile, ImageOps

BASE = Path(__file__).resolve().parents[1]
UI = BASE / "interface"
VUES = UI / "vignettes"
INDEX = UI / "Index-photos.js"
PREFIXE = "window.INDEX_PHOTOS="
VERSION = 1
LOCAL = threading.local()
ImageFile.LOAD_TRUNCATED_IMAGES = True
cv2.setNumThreads(1)


def lire_js(path, prefixe):
    return json.loads(path.read_text().removeprefix(prefixe).rstrip().removesuffix(";"))


def modele():
    if not hasattr(LOCAL, "reseau"):
        poids = lire_js(UI / "vision/squeezenet.js", 'window.MODELE_VISUEL=')
        LOCAL.reseau = cv2.dnn.readNetFromONNX(np.frombuffer(base64.b64decode(poids), np.uint8))
    return LOCAL.reseau


def octets(values):
    return base64.b64encode(values.astype(np.uint8).tobytes()).decode("ascii")


def descripteurs(im):
    pixels = np.asarray(im.resize((160, 160), Image.Resampling.BILINEAR), dtype=np.float32) / 255
    rgb = (pixels - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    net = modele()
    net.setInput(rgb.transpose(2, 0, 1)[None].astype(np.float32))
    vec = np.sqrt(np.maximum(net.forward().ravel(), 0))
    neural = np.clip(np.rint(vec * 512 / max(np.linalg.norm(vec), 1e-8)), 0, 255)
    gris = pixels.mean(axis=2).reshape(32, 5, 32, 5).mean(axis=(1, 3))
    ton = gris.reshape(8, 4, 8, 4).mean(axis=(1, 3))
    ton = np.clip(np.rint(128 + 48 * (ton - ton.mean()) / max(0.08, ton.std())), 0, 255)
    gy, gx = np.gradient(gris)
    angle = np.floor((np.arctan2(gy, gx) / np.pi * 4 + 4.5) % 4).astype(int)
    magnitude = np.hypot(gx, gy)
    hist = np.stack([np.where(angle == k, magnitude, 0).reshape(4, 8, 4, 8).sum(axis=(1, 3)) for k in range(4)], axis=2)
    hist = np.rint(255 * hist / np.maximum(hist.sum(axis=2, keepdims=True), 0.20))
    return octets(neural), octets(np.concatenate([ton.ravel(), hist.ravel()]))


def ouvrir(raw, path):
    try:
        with Image.open(io.BytesIO(raw)) as im:
            im.draft("RGB", (880, 880))
            vue = ImageOps.exif_transpose(im)
            if "A" in vue.getbands() or "transparency" in vue.info:
                rgba = vue.convert("RGBA")
                vue = Image.new("RGB", rgba.size, "white")
                vue.paste(rgba, mask=rgba.getchannel("A"))
            return vue.convert("RGB")
    except OSError:
        if path.suffix.casefold() not in {".heic", ".heif"}:
            raise
        with tempfile.TemporaryDirectory() as espace:
            source = Path(espace) / "source.heic"
            source.write_bytes(raw)
            rendu = subprocess.run(["ffmpeg", "-v", "error", "-i", str(source), "-frames:v", "1",
                                    "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe", "-"],
                                   check=True, capture_output=True, timeout=60)
            with Image.open(io.BytesIO(rendu.stdout)) as im:
                return ImageOps.exif_transpose(im).convert("RGB")


def traiter(item):
    numero, sha, paths = item
    for p in paths:
        try:
            raw = p.read_bytes()
        except OSError:
            continue
        if hashlib.sha256(raw).hexdigest() == sha:
            break
    else:
        raise OSError("Original absent ou modifié")
    im = ouvrir(raw, p)
    im.thumbnail((1200, 1200) if p.suffix.lower() == ".heic" else (500, 500), Image.Resampling.LANCZOS)
    neural, structure = descripteurs(im)
    dest = VUES / (sha + ".webp")
    tmp = dest.with_suffix(".tmp")
    im.save(tmp, "WEBP", quality=78, method=2)
    os.replace(tmp, dest)
    return numero, [sha, im.width, im.height, neural, structure]


def ecrire(path, items):
    data = {"version": VERSION, "photos": items}
    with tempfile.NamedTemporaryFile("w", dir=UI, delete=False) as out:
        out.write(PREFIXE + json.dumps(data, separators=(",", ":")) + ";\n")
        tmp = out.name
    os.replace(tmp, path)


def preparer():
    with sqlite3.connect(f"file:{BASE/'Inventaire-images.sqlite'}?mode=ro", uri=True) as db:
        relations = db.execute("SELECT f.sha256,d.chemin,f.chemin_relatif FROM fichiers f JOIN dossiers d ON d.id=f.dossier_id")
        empreintes, chemins = {}, {}
        for sha, dossier, relatif in relations:
            p = Path(dossier) / relatif
            empreintes[p] = sha
            chemins.setdefault(sha, []).append(p)
    fiches = lire_js(BASE / "Catalogue-donnees.js", "window.CATALOGUE = ")["fiches"]
    VUES.mkdir(exist_ok=True)
    checkpoint = UI / "index-en-cours.tmp"
    acquis = {}
    for p in (INDEX, checkpoint):
        if p.exists():
            data = lire_js(p, PREFIXE)
            if data["version"] == VERSION:
                acquis.update(data["photos"])
    items, a_faire = {}, []
    for fiche in fiches:
        n = str(fiche["numero"])
        sha = empreintes[(BASE / unquote(fiche["image"])).resolve()]
        ancien = acquis.get(n)
        if ancien and ancien[0] == sha and (VUES / (sha + ".webp")).is_file():
            items[n] = ancien
        else:
            a_faire.append((n, sha, chemins[sha]))
    erreurs = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        travaux = {pool.submit(traiter, item): item[0] for item in a_faire}
        for t in concurrent.futures.as_completed(travaux):
            try:
                n, row = t.result()
                items[n] = row
            except Exception as exc:
                erreurs.append((travaux[t], str(exc)))
                continue
            if len(items) % 500 == 0:
                ecrire(checkpoint, items)
                print(f"{len(items)} / {len(fiches)}", flush=True)
    if erreurs:
        ecrire(checkpoint, items)
        raise RuntimeError(erreurs)
    ecrire(INDEX, items)
    checkpoint.unlink(missing_ok=True)
    print(f"{len(items)} références indexées", flush=True)


if __name__ == "__main__":
    with (UI / "index.lock").open("a") as verrou:
        fcntl.flock(verrou, fcntl.LOCK_EX)
        preparer()

