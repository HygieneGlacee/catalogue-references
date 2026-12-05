'use strict';
const {images,champs,texte,normal,chercher,classer}=Recherche;
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('fr-FR');
const selects=[...document.querySelectorAll('#filters select')];
const sizes=[...document.querySelectorAll('[data-size]')];
const modes=[...document.querySelectorAll('[data-mode]')];
function melangerPhotos(){
  const tirage=images.slice();
  for(let i=tirage.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [tirage[i],tirage[j]]=[tirage[j],tirage[i]];
  }
  return tirage;
}
let tirage=melangerPhotos();
const state={hits:images,shown:72,size:'medium',mode:'idea',current:null,context:[],history:[],order:null,epoch:0};
let photoUrl=null,loader=null,opener=null,pageY=0,lastWidth=0;
function element(type,cls,value){
  const el=document.createElement(type);if(cls)el.className=cls;if(value!=null)el.textContent=value;return el;
}
function info(message){$('messages').textContent=message;$('messages').hidden=!message;}
function scale(){
  const columns=window.innerWidth<650?{large:2,medium:3,small:5}:{large:3,medium:5,small:8};
  return Math.min(540,$('gallery').clientWidth/columns[state.size]);
}
function tile(p,related=false){
  const b=element('button','tile');b.type='button';b.dataset.id=p.i;
  b.setAttribute('aria-label','Réf. '+p.num+' · '+p.f.titre);
  const img=new Image();img.loading='lazy';img.decoding='async';img.alt=p.f.titre;img.src=p.thumb;
  img.addEventListener('error',()=>{if(img.getAttribute('src')!==p.f.image)img.src=p.f.image;},{once:true});
  b.append(img);
  if(related)b.style.aspectRatio=String(p.ratio);
  return b;
}
function dessiner(repartir=true){
  const gallery=$('gallery'),width=gallery.clientWidth;if(!width)return;
  const gap=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap'))||5;
  let start=0;
  if(repartir)gallery.replaceChildren();
  else{
    const last=gallery.lastElementChild;
    if(last){start=Number(last.dataset.start);last.remove();}
  }
  const end=Math.min(state.shown,state.hits.length),target=scale(),frag=document.createDocumentFragment();
  let ratio=0,pile=[];
  function ligne(complete){
    const row=element('div','row');row.dataset.start=start;
    const h=(width-gap*(pile.length-1))/ratio,hauteur=complete?h:Math.min(target,h);
    row.style.height=hauteur+'px';row.style.containIntrinsicSize='auto '+hauteur+'px';
    for(const p of pile){
      const b=tile(p);b.style.width=(p.ratio*hauteur)+'px';row.append(b);
    }
    frag.append(row);start+=pile.length;ratio=0;pile=[];
  }
  for(let i=start;i<end;i++){
    const p=state.hits[i];pile.push(p);ratio+=p.ratio;
    if(ratio*target+gap*(pile.length-1)>=width)ligne(true);
  }
  if(pile.length)ligne(false);
  gallery.append(frag);$('more').hidden=end>=state.hits.length;$('empty').hidden=!!end;
  $('status').textContent=fmt(end)+' / '+fmt(state.hits.length)+' références affichées';
}
function filtrer(){
  const match=chercher($('query').value);
  const filtreActifs=selects.filter(s=>s.value);
  const items=state.order||tirage;
  state.hits=items.filter(p=>match(p)&&filtreActifs.every(s=>p.f[s.id].some(x=>normal(x)===s.value)));
  $('filter-count').textContent=filtreActifs.length?String(filtreActifs.length):'';
  $('filters-toggle').classList.toggle('active',!!filtreActifs.length);
  $('shuffle').hidden=!!state.order;
  $('shuffle').disabled=state.hits.length<2;
  $('total').textContent=fmt(state.hits.length)+' image'+(state.hits.length!==1?'s':'');
  state.shown=72;dessiner();
}
function ajouter(){if(state.shown>=state.hits.length)return;state.shown+=72;dessiner(false);}
function libelle(s){return s.charAt(0).toLocaleUpperCase('fr')+s.slice(1);}
for(const s of selects){
  const opts=new Map();
  for(const p of images)for(const v of p.f[s.id])if(v&&!opts.has(normal(v)))opts.set(normal(v),libelle(v));
  for(const [k,v] of [...opts].sort((a,b)=>a[1].localeCompare(b[1],'fr')))s.add(new Option(v,k));
  s.addEventListener('change',filtrer);
}
function choisirDensite(size,remember){
  state.size=size;sizes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.size===size)));
  if(remember){try{localStorage.setItem('references-densite',size);}catch{}}
  dessiner();
}
for(const b of sizes)b.onclick=()=>choisirDensite(b.dataset.size,true);
try{const old=localStorage.getItem('references-densite');if(sizes.some(b=>b.dataset.size===old))state.size=old;}catch{}
sizes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.size===state.size)));
$('filters-toggle').onclick=()=>{
  const opening=$('filters').hidden;$('filters').hidden=!opening;$('filters-toggle').setAttribute('aria-expanded',String(opening));
};
function effacerTexte(){selects.forEach(s=>s.value='');$('query').value='';}
$('reset').onclick=()=>{effacerTexte();filtrer();};
$('clear').onclick=()=>{effacerTexte();effacerImage();};
$('more').onclick=ajouter;
$('shuffle').onclick=()=>{tirage=melangerPhotos();filtrer();};
if('IntersectionObserver' in window){
  const suite=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting) && scrollY>0 && !$('viewer').open && !$('more').hidden)ajouter();
  },{rootMargin:'320px 0px'});
  suite.observe($('more'));
}
let debounce;$('query').oninput=()=>{clearTimeout(debounce);debounce=setTimeout(filtrer,80);};
new ResizeObserver(entries=>{
  const w=Math.round(entries[0].contentRect.width);
  if(w!==lastWidth){lastWidth=w;dessiner();}
}).observe($('gallery'));
const viewer=$('viewer');
function afficherDetails(on){
  $('details').hidden=!on;$('details-toggle').setAttribute('aria-expanded',String(on));
}
function detail(p){
  const f=p.f,aside=$('details');aside.replaceChildren();
  aside.append(element('p','caps',texte(f.categories)),element('h2','',f.titre),element('p','caps','L’idée'),element('p','',f.idee),element('p','caps','Procédé visuel'),element('p','',texte(f.procede_visuel)));
  const dl=element('dl');
  function ligne(k,v){
    const div=element('div');div.append(element('dt','',k),element('dd','',texte(v)||'Non renseigné'));dl.append(div);
  }
  for(const [label,k] of champs)ligne(label,f[k]);
  ligne('Dossier',f.origines);ligne('Photographe',f.credit.photographe);ligne('Marque',f.credit.marque);ligne('Année',f.credit.annee);
  if(f.credit.indice)ligne('Provenance',f.credit.indice);
  aside.append(dl);
  if(f.categorie_proposee)aside.append(element('p','note','Catégorie de publication proposée d’après le visuel.'));
  if(f.annotation_locale)aside.append(element('p','note','Fiche proposée par le modèle local. Les crédits indiqués « à confirmer » sont à vérifier.'));
  for(const [label,url] of f.sources||[]){if(/^https?:\/\//i.test(url)){const a=element('a','',label);a.href=url;a.target='_blank';a.rel='noopener';const par=element('p');par.append(a);aside.append(par);}}
  const original=element('a','','Ouvrir l’original ↗');original.href=f.image;original.target='_blank';original.rel='noopener';aside.append(original);aside.scrollTop=0;
}
const recent=new Map();
function similaires(){
  const p=state.current,key=p.i+':'+state.mode;
  if(!recent.has(key)){
    if(recent.size>140)recent.delete(recent.keys().next().value);
    recent.set(key,classer(p,state.mode,24));
  }
  state.voisins=recent.get(key);
  modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
  const list=$('neighbors');list.replaceChildren(...state.voisins.map(x=>tile(x,true)));list.scrollLeft=0;
}
function montrer(p,collection){
  state.current=p;state.context=collection;state.position=collection.indexOf(p);
  $('ref').textContent='Réf. '+p.num;$('prev').disabled=state.position<=0;$('next').disabled=state.position<0||state.position>=collection.length-1;
  $('back-related').hidden=!state.history.length;
  const hero=$('hero');hero.alt=p.f.titre;
  hero.onerror=()=>{hero.onerror=null;hero.src=p.thumb;};
  hero.src=/\.hei[cf]$/i.test(p.f.image)?p.thumb:p.f.image;
  detail(p);similaires();viewer.scrollTop=0;
}
function ouvrir(p,trigger){
  opener=trigger;pageY=scrollY;state.history=[];afficherDetails(false);
  document.body.style.overflow='hidden';viewer.showModal();montrer(p,state.hits);$('close').focus({preventScroll:true});
}
function fermer(){if(viewer.open)viewer.close();}
function naviguer(sens){const q=state.context[state.position+sens];if(q)montrer(q,state.context);}
$('gallery').onclick=e=>{const b=e.target.closest('.tile');if(b)ouvrir(images[+b.dataset.id],b);};
$('neighbors').onclick=e=>{
  const b=e.target.closest('.tile');if(!b)return;
  state.history.push([state.current,state.context,state.mode]);montrer(images[+b.dataset.id],state.voisins);$('back-related').focus({preventScroll:true});
};
$('back-related').onclick=()=>{const last=state.history.pop();if(last){state.mode=last[2];montrer(last[0],last[1]);}};
modes.forEach(b=>b.onclick=()=>{state.mode=b.dataset.mode;similaires();});
$('prev').onclick=()=>naviguer(-1);$('next').onclick=()=>naviguer(1);
$('close').onclick=fermer;$('details-toggle').onclick=()=>afficherDetails($('details').hidden);
viewer.addEventListener('close',()=>{document.body.style.overflow='';opener?.focus({preventScroll:true});window.scrollTo(0,pageY);state.current=null;});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(viewer.open){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();naviguer(e.key==='ArrowRight'?1:-1);}return;}
  if(e.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();$('query').focus();}
});
function retirerApercu(){
  if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null;}
  $('visual-query').hidden=true;$('visual-query').querySelector('img').removeAttribute('src');
}
function effacerImage(){state.epoch++;retirerApercu();state.order=null;info('');filtrer();}
$('clear-upload').onclick=effacerImage;
$('upload').onclick=()=>$('file').click();
$('file').onchange=()=>{const f=$('file').files[0];if(f)chercherPhoto(f);$('file').value='';};
function moteurVisuel(){
  if(!loader){
    loader=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='interface/visuel.js';s.onload=ok;s.onerror=ko;document.head.append(s);}).catch(e=>{loader=null;throw e;});
  }
  return loader;
}
async function chercherPhoto(file){
  const epoch=++state.epoch;let url=URL.createObjectURL(file);
  info('Recherche de compositions proches…');
  try{
    let connue=null;
    if(crypto.subtle){
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const sha=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      connue=images.find(p=>p.sha===sha);
    }
    let source=connue;
    if(!source){
      const img=new Image();img.src=url;
      try{await img.decode();}catch{throw new Error('Ce fichier ne peut pas être lu par le navigateur. Essaie une référence JPEG, PNG ou WebP.');}
      await moteurVisuel();source=await Visuel.empreinte(img);
    }
    if(epoch!==state.epoch)return;
    const tri=classer(source,'layout',96);
    if(connue)tri.unshift(connue);
    if(!tri.length)throw new Error('L’index visuel est indisponible.');
    retirerApercu();photoUrl=url;url=null;
    $('visual-query').querySelector('img').src=connue?connue.thumb:photoUrl;
    $('visual-query').querySelector('span').textContent='Compositions proches de '+file.name;
    $('visual-query').hidden=false;state.order=tri;effacerTexte();filtrer();info('');
    window.scrollTo(0,0);
  }catch(e){if(epoch===state.epoch)info(e.message||'La recherche visuelle n’a pas pu aboutir.');}
  finally{if(url)URL.revokeObjectURL(url);}
}
let dragDepth=0;
function fichiers(e){return Array.from(e.dataTransfer?.types||[]).includes('Files');}
window.addEventListener('dragenter',e=>{if(fichiers(e)){e.preventDefault();dragDepth++;if(!viewer.open)$('drop-layer').hidden=false;}});
window.addEventListener('dragover',e=>{if(fichiers(e))e.preventDefault();});
window.addEventListener('dragleave',e=>{if(fichiers(e)&&--dragDepth<=0){dragDepth=0;$('drop-layer').hidden=true;}});
window.addEventListener('drop',e=>{if(!fichiers(e))return;e.preventDefault();dragDepth=0;$('drop-layer').hidden=true;const f=e.dataTransfer.files[0];if(f&&!viewer.open)chercherPhoto(f);});
filtrer();
function ouvrirLien(){
  const m=location.hash.match(/^#ref-(P\d{2}|\d{1,4})$/i);
  if(!m)return;
  const num=m[1].toUpperCase().padStart(3,'0'),p=images.find(x=>x.num===num);
  if(!p)return;
  if(viewer.open)montrer(p,tirage);
  else ouvrir(p,$('query'));
}
window.addEventListener('hashchange',ouvrirLien);
ouvrirLien();
