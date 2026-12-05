"""Descripteurs visuels locaux. Travaille sur les vignettes existantes, en lecture seule."""
import base64
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
import threading

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "Rendus/Exploration/echos.js"
LOCAL = threading.local()
cv2.setNumThreads(1)
POIDS = base64.b64decode(json.loads((ROOT / "interface/vision/squeezenet.js").read_text().split("=",1)[1].rstrip()[:-1]))


def features_net():
    if not hasattr(LOCAL, "net"):
        LOCAL.net = cv2.dnn.readNetFromONNX(np.frombuffer(POIDS, np.uint8))
    return LOCAL.net


def regions(g):
    h,w = g.shape
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1)
    energie = cv2.magnitude(gx,gy)
    # Trois détails assez grands pour rester lisibles. Favoriser les zones structurées et espacées.
    largeur, hauteur = min(w, max(24,round(min(h,w)*.63))), min(h, max(24,round(min(h,w)*.63)))
    candidats = []
    for y in np.linspace(0,h-hauteur,5).astype(int):
        for x in np.linspace(0,w-largeur,5).astype(int):
            zone=energie[y:y+hauteur,x:x+largeur]
            contraste=g[y:y+hauteur,x:x+largeur].std()
            score=float(np.sqrt(zone.mean()+1)*np.sqrt(contraste+4))
            box=np.array([x/w,y/h,largeur/w,hauteur/h],np.float32)
            candidats.append((score,box))
    choix=[]
    def chevauchement(a,b):
        dims = np.maximum(0,np.minimum(a[:2]+a[2:],b[:2]+b[2:])-np.maximum(a[:2],b[:2]))
        return float(np.prod(dims)/np.prod(a[2:]))
    while len(choix)<3:
        def note(c):
            return c[0]*(1-.96*max((chevauchement(c[1],b) for b in choix),default=0))
        meilleur=max(range(len(candidats)),key=lambda i:note(candidats[i]))
        choix.append(candidats.pop(meilleur)[1])
    return choix


def zone_features(carte,box):
    _,h,w=carte.shape
    x,y,bw,bh=box
    x0,y0=int(x*w),int(y*h)
    x1,y1=max(x0+1,round((x+bw)*w)),max(y0+1,round((y+bh)*h))
    region=carte[:,y0:y1,x0:x1]
    pool=np.sqrt(np.maximum(region.mean(axis=(1,2)),0))
    return pool/(np.linalg.norm(pool)+1e-8)


def contenu(im):
    # Écarter les grandes marges uniformes des affiches avant de comparer les motifs.
    petit=np.asarray(im.resize((96,96),Image.Resampling.BILINEAR),np.float32)
    coins=np.array([petit[i:i+4,j:j+4].mean(axis=(0,1)) for i,j in [(0,0),(0,92),(92,0),(92,92)]])
    fond=np.median(coins,axis=0)
    if np.max(np.abs(coins-fond))>16 or max(fond)-min(fond)>22 or 42<fond.mean()<222:
        return im,(0.,0.,1.,1.)
    contraste=np.max(np.abs(petit-fond),axis=2)>28
    def principal(signal):
        occupe=(signal>.14).astype(np.uint8)[None]
        occupe=cv2.morphologyEx(occupe,cv2.MORPH_CLOSE,np.ones((1,3),np.uint8)).ravel()
        limites=np.flatnonzero(np.diff(np.r_[0,occupe,0]))
        if not len(limites):return 0,96
        a,b=max(zip(limites[::2],limites[1::2]),key=lambda v:v[1]-v[0])
        return max(0,a-2),min(96,b+2)
    haut,bas=principal(contraste.mean(axis=1))
    gauche,droite=principal(contraste[haut:bas].mean(axis=0))
    w,h=(droite-gauche)/96,(bas-haut)/96
    if min(w,h)<.34 or not .23<w*h<.88:return im,(0.,0.,1.,1.)
    x,y=gauche/96,haut/96
    return im.crop((round(x*im.width),round(y*im.height),round(droite*im.width/96),round(bas*im.height/96))),(x,y,w,h)


def analyser(row):
    num, (sha,*_) = row
    with Image.open(ROOT / "interface/vignettes" / (sha+".webp")) as im:
        im,zone_origine=contenu(im.convert("RGB"))
        rgb=np.asarray(im.resize((176,176),Image.Resampling.BILINEAR))
        # Choisir les boîtes sur l'image dans ses proportions originales.
        g0=np.asarray(im.convert("L").copy().resize((max(32,round(192*im.width/max(im.size))),max(32,round(192*im.height/max(im.size))))))
    zones=regions(g0)
    gris=cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY).astype(np.float32)/255
    data=(gris[:,:,None]-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
    net=features_net()
    net.setInput(data.transpose(2,0,1)[None])
    bas,moy,haut=net.forward(["onnx_node!squeezenet0_concat1","onnx_node!squeezenet0_concat3","onnx_node!squeezenet0_concat5"])
    tout=(0,0,1,1)
    texture=np.concatenate([zone_features(bas[0],tout),np.sqrt(np.maximum(bas[0].std(axis=(1,2)),0))/(np.linalg.norm(np.sqrt(np.maximum(bas[0].std(axis=(1,2)),0)))+1e-8)])
    motifs=[np.concatenate([zone_features(moy[0],b),zone_features(haut[0],b)]) for b in [tout,*zones]]
    # Palette indépendante de la position des sujets, utilisée uniquement pour « Même ambiance ».
    lab=cv2.cvtColor(rgb,cv2.COLOR_RGB2LAB)
    palette=cv2.calcHist([lab],[0,1,2],None,[5,6,6],[0,256,0,256,0,256]).ravel()
    palette=np.sqrt(palette/max(1,palette.sum()))
    x,y,w,h=zone_origine
    rectangles=[[x+xx*w,y+yy*h,ww*w,hh*h] for xx,yy,ww,hh in zones]
    return num,texture,motifs,rectangles,palette


def reduire(x,k):
    x=np.asarray(x,np.float32);dims=x.shape;plat=x.reshape(-1,dims[-1]);mean=plat.mean(axis=0)
    sample=plat[::max(1,len(plat)//12000)]-mean
    val,axes=np.linalg.eigh(sample.T@sample/max(1,len(sample)))
    proj=axes[:,-k:]/np.maximum(val[-k:],1e-6)**.20
    z=(plat-mean)@proj
    z/=np.maximum(np.linalg.norm(z,axis=1,keepdims=True),1e-7)
    return np.rint(z*127).clip(-127,127).astype(np.int8).reshape(*dims[:-1],k)


def b64(a):
    return base64.b64encode(a.tobytes()).decode("ascii")


def construire():
    base=json.loads((ROOT/"interface/Index-photos.js").read_text().split("=",1)[1].rstrip()[:-1])["photos"]
    rows=[]
    with ThreadPoolExecutor(max_workers=5) as pool:
        for i,row in enumerate(pool.map(analyser,base.items()),1):
            rows.append(row)
            if i%1500==0:print(f"{i} / {len(base)}",flush=True)
    nums,tex,motifs,zones,pal=zip(*rows)
    textures=reduire(tex,40);motifs=reduire(motifs,64)
    coords=np.rint(np.asarray(zones)*255).clip(0,255).astype(np.uint8)
    couleurs=np.rint(np.asarray(pal)*255).clip(0,255).astype(np.uint8)
    records={n:[b64(t),b64(m),b64(c),b64(p)] for n,t,m,c,p in zip(nums,textures,motifs,coords,couleurs)}
    with tempfile.NamedTemporaryFile('w',dir=DEST.parent,delete=False) as out:
        out.write('window.ECHOS_PHOTOS=')
        json.dump(records,out,separators=(',',':'))
        out.write(';\n')
    Path(out.name).replace(DEST)
    print(f"{len(records)} images, {DEST.stat().st_size} octets.",flush=True)


if __name__=="__main__":
    construire()

