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
const state={hits:images,shown:72,size:'medium',mode:'idea',varier:false,current:null,order:null,epoch:0};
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
  if(remember){try{localStorage.setItem('references-exploration-densite',size);}catch{}}
  dessiner();
}
for(const b of sizes)b.onclick=()=>choisirDensite(b.dataset.size,true);
try{const old=localStorage.getItem('references-exploration-densite');if(sizes.some(b=>b.dataset.size===old))state.size=old;}catch{}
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
const recent=new Map(), parNumero=new Map(images.map(p=>[p.num,p]));
const axes={idea:'Même idée',mood:'Même ambiance',layout:'Même composition'};
const famille=new Map();
let courant=null,precedents=[],suivants=[],selection=null,identifiant=0,zone=-1,zonesOuvertes=false;
const memoire='references-exploration-parcours-v1';
function nouveau(p,parent=null,axe=null){
  const node={id:++identifiant,num:p.num,parent,axe,mode:axe||'idea',varier:false,zone:-1,zones:false,vues:{}};
  famille.set(node.id,node);return node;
}
function noterVue(){
  if(!courant || !state.current)return;
  courant.mode=state.mode;courant.varier=state.varier;courant.zone=zone;courant.zones=zonesOuvertes;
  courant.vues[state.mode]={scroll:$('neighbors').scrollTop,numero:selection?.num||null};
}
function sauver(){
  try{sessionStorage.setItem(memoire,JSON.stringify({nodes:[...famille.values()],at:courant?.id,precedents,suivants}));}catch{}
}
function souvenir(){
  try{
    const doc=JSON.parse(sessionStorage.getItem(memoire)||'null');
    if(!doc||!Array.isArray(doc.nodes))return;
    for(const n of doc.nodes){
      if(!Number.isSafeInteger(n.id)||!parNumero.has(n.num)||(n.parent!==null&&!famille.has(n.parent)))continue;
      if(!Object.hasOwn(axes,n.mode))n.mode='idea';
      famille.set(n.id,n);identifiant=Math.max(identifiant,n.id);
    }
    courant=famille.get(doc.at)||null;
    precedents=(doc.precedents||[]).filter(n=>famille.has(n));suivants=(doc.suivants||[]).filter(n=>famille.has(n));
  }catch{}
  $('resume').hidden=!courant;
}
function urlNavigation(grille=false){
  try{history.pushState({exploration:grille?null:courant.id,precedents:[...precedents],suivants:[...suivants]},'');}catch{}
}
function afficherArbre(){
  $('trail-count').textContent=famille.size;
  if($('trail').hidden)return;
  const enfants=new Map();
  for(const n of famille.values()){
    if(!enfants.has(n.parent))enfants.set(n.parent,[]);
    enfants.get(n.parent).push(n);
  }
  function niveau(parent){
    const ul=element('ul');
    for(const n of enfants.get(parent)||[]){
      const p=parNumero.get(n.num),li=element('li'),b=element('button');
      b.dataset.node=n.id;b.setAttribute('aria-current',n===courant?'step':'false');
      const img=new Image();img.src=p.thumb;img.alt='';b.append(img);
      const lib=element('span');lib.append(element('small','',n.parent===null?'Départ':axes[n.axe]),document.createTextNode(p.f.titre));b.append(lib);
      li.append(b);if(enfants.has(n.id))li.append(niveau(n.id));ul.append(li);
    }
    return ul;
  }
  $('tree').replaceChildren(niveau(null));
}
function ouvrirArbre(oui){
  $('trail').hidden=!oui;$('trail-toggle').setAttribute('aria-expanded',String(oui));afficherArbre();
}
function historique(){
  $('back-related').disabled=!precedents.length&&!selection;
  $('forward-related').disabled=!suivants.length;
  $('resume').hidden=!famille.size;
  afficherArbre();
}
function imageGrande(img,p){
  img.alt=p.f.titre;
  img.onerror=()=>{img.onerror=null;img.src=p.thumb;};
  img.src=/\.hei[cf]$/i.test(p.f.image)?p.thumb:p.f.image;
}
function reference(p){return 'Réf. '+p.num;}
function comparer(p){
  selection=p||null;
  const oui=!!selection, box=$('compare-frame');
  box.hidden=!oui;$('pivot').hidden=!oui;$('viewer-body').classList.toggle('comparer',oui);
  $('source-name').textContent=oui?'Point de départ · '+state.current.num:'';
  if(oui){
    imageGrande($('preview-image'),p);$('preview-name').textContent='Suggestion · '+p.num;
    $('focus-title').textContent=p.f.titre;
    const r=state.echos.find(x=>x.photo===p);
    $('bridge').textContent=r?.raison||'';$('bridge').hidden=!r?.raison;
  }else{
    $('preview-image').removeAttribute('src');$('focus-title').textContent=state.current.f.titre;
    $('bridge').hidden=true;$('bridge').textContent='';
  }
  for(const b of $('neighbors').children)b.setAttribute('aria-pressed',String(oui&&+b.dataset.id===p.i));
  const pos=state.voisins.indexOf(p);
  $('prev').disabled=!state.voisins.length||pos===0;
  $('next').disabled=!state.voisins.length||pos===state.voisins.length-1;
  $('details-toggle').title=oui?'Détails de l’image comparée':'Détails de la référence';
  if(!$('details').hidden)detail(p||state.current);
  historique();
}
function dessinerZones(){
  const p=state.current,idee=state.mode==='idea',regions=Associations.regions(p);
  const disponible=idee&&regions.length>0;
  $('regions-toggle').hidden=!disponible;
  $('regions-toggle').setAttribute('aria-expanded',String(disponible&&zonesOuvertes));
  $('regions-toggle').textContent=zone<0?'Cibler un détail':'Détail '+(zone+1);
  $('regions').hidden=!disponible||!zonesOuvertes;$('regions').replaceChildren();
  if($('regions').hidden)return;
  const tout=element('button','tout','Image entière');tout.dataset.region=-1;tout.setAttribute('aria-pressed',String(zone<0));$('regions').append(tout);
  for(const [i,[x,y,w,h]] of regions.entries()){
    const b=element('button','detail-zone');b.dataset.region=i;b.setAttribute('aria-label','Rechercher le détail '+(i+1));b.setAttribute('aria-pressed',String(zone===i));b.title='Détail '+(i+1);
    const img=new Image();img.src=p.thumb;img.alt='';img.style.width=(100/w)+'%';img.style.height=(100/h)+'%';img.style.left=(-100*x/w)+'%';img.style.top=(-100*y/h)+'%';
    b.append(img);$('regions').append(b);
  }
}
function similaires(){
  const p=state.current,idee=state.mode==='idea',key=[p.i,state.mode,idee&&state.varier,idee?zone:-1].join(':');
  if(!recent.has(key)){
    if(recent.size>140)recent.delete(recent.keys().next().value);
    recent.set(key,Associations.explorer(p,state.mode,idee&&state.varier,idee?zone:-1));
  }
  state.echos=recent.get(key);state.voisins=state.echos.map(r=>r.photo);
  modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
  $('variation-label').hidden=!idee;$('varier').checked=state.varier;
  $('result-count').textContent=state.voisins.length+' échos';
  const list=$('neighbors');list.replaceChildren(...state.echos.map(({photo,raison})=>{
    const b=tile(photo),legende=raison||photo.f.titre;
    b.append(element('span','tile-caption',legende));
    b.title='Comparer · '+photo.f.titre;b.setAttribute('aria-label','Comparer · '+reference(photo)+' · '+photo.f.titre);
    return b;
  }));
  list.scrollTop=0;dessinerZones();
}
function montrerNode(n){
  courant=n;state.current=parNumero.get(n.num);state.mode=n.mode;state.varier=!!n.varier;zone=n.zone??-1;zonesOuvertes=!!n.zones;
  $('ref').textContent=reference(state.current);
  imageGrande($('hero'),state.current);similaires();
  const vue=n.vues[state.mode];
  comparer(vue?.numero?state.voisins.find(q=>q.num===vue.numero):null);
  $('neighbors').scrollTop=vue?.scroll||0;
  sauver();
}
function aller(n,push=true){
  if(!n||n===courant)return;
  noterVue();if(courant)precedents.push(courant.id);suivants=[];
  montrerNode(n);if(push)urlNavigation();
}
function ouvrirModal(trigger){
  opener=trigger;pageY=scrollY;afficherDetails(false);ouvrirArbre(false);
  document.body.style.overflow='hidden';viewer.showModal();$('close').focus({preventScroll:true});
}
function ouvrir(p,trigger){
  if(!viewer.open)ouvrirModal(trigger);
  const n=[...famille.values()].find(x=>x.parent===null&&x.num===p.num)||nouveau(p);
  if(n===courant)montrerNode(n);else aller(n,false);
  urlNavigation();
}
function fermer(){if(viewer.open){urlNavigation(true);viewer.close();}}
function parcourir(de,vers){
  if(!de.length)return;
  noterVue();vers.push(courant.id);montrerNode(famille.get(de.pop()));urlNavigation();
}
function feuilleter(d){
  const prev=state.voisins.indexOf(selection);
  const index=prev<0?(d>0?0:state.voisins.length-1):prev+d;
  if(state.voisins[index]){
    comparer(state.voisins[index]);
    const b=$('neighbors').children[index];if(b)b.scrollIntoView({block:'nearest'});
    noterVue();sauver();
  }
}
$('gallery').onclick=e=>{const b=e.target.closest('.tile');if(b)ouvrir(images[+b.dataset.id],b);};
$('neighbors').onclick=e=>{const b=e.target.closest('.tile');if(b){comparer(images[+b.dataset.id]);noterVue();sauver();}};
$('dismiss').onclick=()=>{comparer(null);noterVue();sauver();};
$('pivot').onclick=()=>{
  if(!selection)return;
  const n=[...famille.values()].find(x=>x.parent===courant.id&&x.axe===state.mode&&x.num===selection.num)
    ||nouveau(selection,courant.id,state.mode);
  aller(n);$('back-related').focus({preventScroll:true});
};
$('back-related').onclick=()=>{if(precedents.length)parcourir(precedents,suivants);else if(selection)$('dismiss').click();};
$('forward-related').onclick=()=>parcourir(suivants,precedents);
$('trail-toggle').onclick=()=>ouvrirArbre($('trail').hidden);
$('tree').onclick=e=>{const b=e.target.closest('[data-node]');if(b){aller(famille.get(+b.dataset.node));ouvrirArbre(false);$('trail-toggle').focus({preventScroll:true});}};
$('resume').onclick=()=>{if(courant){ouvrirModal($('resume'));montrerNode(courant);urlNavigation();}};
$('regions-toggle').onclick=()=>{zonesOuvertes=!zonesOuvertes;dessinerZones();noterVue();sauver();};
$('regions').onclick=e=>{const b=e.target.closest('[data-region]');if(b){zone=+b.dataset.region;similaires();comparer(null);noterVue();sauver();$('regions').querySelector('[data-region="'+zone+'"]').focus({preventScroll:true});}};
$('varier').onchange=()=>{state.varier=$('varier').checked;similaires();comparer(null);noterVue();sauver();};
modes.forEach(b=>b.onclick=()=>{
  if(state.mode===b.dataset.mode)return;
  noterVue();courant.mode=b.dataset.mode;montrerNode(courant);
});
$('prev').onclick=()=>feuilleter(-1);$('next').onclick=()=>feuilleter(1);
$('close').onclick=fermer;$('details-toggle').onclick=()=>{const ouvrir=$('details').hidden;if(ouvrir)detail(selection||state.current);afficherDetails(ouvrir);};
viewer.addEventListener('cancel',e=>{
  if(!$('trail').hidden){e.preventDefault();ouvrirArbre(false);}
  else if(!$('details').hidden){e.preventDefault();afficherDetails(false);}
  else if(selection){e.preventDefault();$('dismiss').click();}
  else{e.preventDefault();fermer();}
});
viewer.addEventListener('close',()=>{
  noterVue();sauver();document.body.style.overflow='';opener?.focus({preventScroll:true});window.scrollTo(0,pageY);state.current=null;
});
window.addEventListener('pagehide',()=>{noterVue();sauver();});
function restaurerEntree(entree){
  const n=famille.get(entree?.exploration);
  if(n){
    noterVue();
    if(!viewer.open)ouvrirModal($('resume'));
    precedents=(entree.precedents||[]).filter(id=>famille.has(id));
    suivants=(entree.suivants||[]).filter(id=>famille.has(id));
    montrerNode(n);
  }else if(viewer.open)viewer.close();
}
window.addEventListener('popstate',e=>restaurerEntree(e.state));
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(viewer.open && ['1','2','3'].includes(e.key)){e.preventDefault();modes[Number(e.key)-1].click();return;}
  if(viewer.open){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();feuilleter(e.key==='ArrowRight'?1:-1);}return;}
  if(e.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();$('query').focus();}
});
souvenir();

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
  ouvrir(p,$('query'));
}
window.addEventListener('hashchange',()=>{if(!history.state)ouvrirLien();});
if(history.state && Object.hasOwn(history.state,'exploration'))restaurerEntree(history.state);
else ouvrirLien();
