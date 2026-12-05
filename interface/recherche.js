/* Recherche locale sur les fiches et les empreintes des images. */
const Recherche = (() => {
  const champs = [['Secteur','secteur'],['Mood','mood'],['Lumière','lumiere'],['Couleur','couleur'],['Cadrage','cadrage'],['Sujet','sujet'],['Matière / décor','matiere_decor'],['Traitement','traitement'],['Époque','epoque']];
  const texte = value => Array.isArray(value) ? value.join(' · ') : String(value ?? '');
  const normal = value => texte(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('œ','oe').replace(/\bn\s*&\s*b\b/g,'noir blanc');
  const stop = new Set('a au aux avec cet cette ces de des dans du en et la le les l d un une je cherche recherche pour ref reference references sur ou par qui que son sa ses comme entre dont elle il tres'.split(' '));
  const mots = s => (normal(s).match(/[a-z0-9]+/g) || []).filter(w=>!stop.has(w)).map(w=>w==='yeux'?'oeil':w.length>3 && w.endsWith('s')?w.slice(0,-1):w);
  const simples = new Set('image regard visuel visuelle composition forme fond cree creant creent effet sujet scene element point attirent attire accentue leger legere photo photographie niveau couleu'.split(' '));
  const familles = [
    [/^(reflet|reflect|reflech|miroir)/,'reflet'],[/^(superpos|surimpress|double.expo)/,'superposition'],
    [/^(repet|rythm|serie|demultip|dedoubl)/,'repetition'],[/^(symetr|symmet)/,'symetrie'],
    [/^(masqu|dissimul|cach|occlu)/,'masque'],[/^(fusion|fusionn|metamorph|hybrid|prolong)/,'fusion'],
    [/^(disproport|echelle|miniatur|gigant)/,'echelle'],[/^(silhouett|detour)/,'silhouette'],
    [/^(geometri|graphiqu)/,'graphique'],[/^(flou|brouill|trainee)/,'flou'],[/^(clair.obscur|chiaroscuro)/,'clairobscur']
  ];
  function concept(w){for(const [re,k] of familles) if(re.test(w)) return k;return w;}
  function de64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
  const index = window.INDEX_PHOTOS?.photos || {};
  const images = window.CATALOGUE.fiches.map((f,i)=>{
    const row=index[f.numero], num=typeof f.numero==='number'?String(f.numero).padStart(3,'0'):f.numero;
    const words=new Set(mots([num,f.titre,...f.categories,...f.origines,...champs.map(([,k])=>texte(f[k])),f.idee,...f.procede_visuel,...Object.values(f.credit)].join(' ')));
    const photo={f,i,num,words,ratio:row?row[1]/row[2]:1,thumb:row?'interface/vignettes/'+row[0]+'.webp':f.image,sha:row?.[0]};
    if(row){
      photo.neural=de64(row[3]);photo.structure=de64(row[4]);
      photo.norme=Math.sqrt(photo.neural.reduce((s,v)=>s+v*v,0));
    }
    return photo;
  });
  const vocab = new Set(images.flatMap(p=>[...p.words]));
  const aliases={backlight:['contre','jour'],backlit:['contre','jour'],macro:['macro','rapproche'],closeup:['rapproche','serre'],hand:['main'],hands:['main']};
  function chercher(query){
    const brut=query.trim();
    if(/^(?:p\d{2}|\d{1,4})$/i.test(brut)){
      const n=/^p/i.test(brut)?brut.toUpperCase():brut.padStart(3,'0');
      if(images.some(p=>p.num===n))return p=>p.num===n;
    }
    const termes=mots(brut.replace(/\bbacklit\b|\bbacklight\b/gi,'contre-jour'));
    const secteurParfum=termes.some(t=>t==='parfum'||t==='fragrance'||t==='perfume');
    const groupes=termes.filter(t=>!['parfum','fragrance','perfume'].includes(t)).map(t=>aliases[t]||((vocab.has(t)||t.length<3)?[t]:[...vocab].filter(v=>v.startsWith(t))));
    return p=>(!secteurParfum||p.f.secteur.some(s=>normal(s)==='parfum'))&&groupes.every(g=>g.some(t=>p.words.has(t)));
  }
  const descriptions={
    idea:[['procede_visuel',4],['idee',1.6],['titre',0.6]],
    mood:[['mood',5],['lumiere',2],['couleur',1.7],['traitement',0.9],['matiere_decor',0.55]],
    cadre:[['cadrage',3],['sujet',0.8]]
  };
  // Les mots d'une même opération peuvent varier entre les fiches du pilote et celles du modèle.
  const operations=[
    /fusion|metamorph|hybrid|se confond|remplac|se fond dans|devient|double lecture|se transforme/,
    /superpos|surimpress|double exposition|chevauch/,
    /masqu|dissimul|cach[eé]|occult|couvr|camouflage/,
    /reflet|reflect|reflexion|miroir/,/repet|rythm|serie de|demultip|dedoubl/,
    /echelle|disproport|miniatur|gigant|perspective forcee/,
    /cadre dans|encadr|fenetre|dans le cadre/,/silhouette|decoup|detour/,
    /diagonal|oblique/,/symetr|effet miroir/,/fragment|mosaique|morcel|collage/,
    /fil[eé] de|trainee|etir|decompos|flou de mouvement/,/suspend|levit|apesanteur/,
    /transluc|transparen|a travers/,/vide|espace negatif/,/align|prolong|continuite/
  ];
  const motifs=[
    /\b(main|doigt|paume|ongle|gant)s?\b/,/\b(visage|oeil|yeux|bouche|levre|joue|portrait)s?\b/,
    /\b(flacon|bouteille|parfum)s?\b/,/\b(peau|epiderme|nu|nue)s?\b/,
    /\b(fleur|petale|plante|feuille|vegetal)s?\b/,/\b(corps|danseur|danseuse|silhouette|jambe)s?\b/,
    /\b(sac|pochette)s?\b/,/\b(montre|bracelet|bague|bijou|bijoux|collier)s?\b/,
    /\b(voiture|moto|vehicule)s?\b/,/\b(tissu|robe|manteau|vetement)s?\b/,
    /\b(eau|liquide|goutte|vague)s?\b/,/\b(cheveux|chevelure|coiffure)s?\b/,
    /\b(fenetre|escalier|immeuble|facade|architecture)s?\b/,/\b(chaussure|botte|talon)s?\b/
  ];
  function signes(s,patterns){return patterns.reduce((mask,re,i)=>re.test(s)?mask|(1<<i):mask,0);}
  function nombre(mask){let n=0;while(mask){mask&=mask-1;n++;}return n;}
  function accord(a,b){return a&&b?2*nombre(a&b)/(nombre(a)+nombre(b)):0;}
  for(const p of images){
    const f=p.f;
    p.motifs=signes(normal([texte(f.sujet),f.idee,f.titre].join(' ')),motifs);
    p.operations=signes(normal([texte(f.procede_visuel),f.idee].join(' ')),operations);
  }
  const corpus={};
  function lexique(mode){
    if(corpus[mode])return corpus[mode];
    const df=new Map();
    const vecteurs=images.map(({f})=>{
      const v=new Map();
      for(const [k,poids] of descriptions[mode]){
        const liste=mots(texte(f[k])).filter(w=>w.length>2 && !simples.has(w));
        const coeff=poids/Math.sqrt(Math.max(1,liste.length));
        for(const word of new Set(liste)){
          const key=mode==='idea'?concept(word):word;
          v.set(key,(v.get(key)||0)+coeff);
        }
      }
      for(const k of v.keys()) df.set(k,(df.get(k)||0)+1);
      return v;
    });
    for(const v of vecteurs){
      let norme=0;
      for(const [k,t] of v){const w=t*(1+Math.log((images.length+1)/(df.get(k)+1)));v.set(k,w);norme+=w*w;}
      norme=Math.sqrt(norme)||1;
      for(const [k,w] of v)v.set(k,w/norme);
    }
    corpus[mode]=vecteurs;return vecteurs;
  }
  function produit(a,b){let s=0;for(const [k,v] of a)s+=v*(b.get(k)||0);return s;}
  function composition(a,b){
    if(!a.neural || !b.neural)return 0;
    let dot=0,tons=0,contours=0;
    for(let i=0;i<512;i++)dot+=a.neural[i]*b.neural[i];
    for(let i=0;i<64;i++){tons+=(a.structure[i]-b.structure[i])**2;contours+=(a.structure[64+i]-b.structure[64+i])**2;}
    const reseau=dot/Math.max(1,a.norme*b.norme);
    const lumiere=Math.exp(-Math.sqrt(tons/64)/64);
    const lignes=Math.exp(-Math.sqrt(contours/64)/68);
    const format=Math.exp(-Math.abs(Math.log(a.ratio/b.ratio)));
    return .57*reseau+.22*lumiere+.15*lignes+.06*format;
  }
  function classer(p,mode,limit=24){
    const interne=Number.isInteger(p.i),lex=(mode!=='layout'||interne)?lexique(mode==='layout'?'cadre':mode):null;
    const source=lex && interne?lex[p.i]:null;
    const scores=[];
    for(const q of images){
      if(interne && q.i===p.i)continue;
      let s=0;
      if(mode==='layout'){
        s=composition(p,q);
        if(source){
          const motifsCommuns=accord(p.motifs,q.motifs);
          const cadre=produit(source,lex[q.i]);
          if(p.motifs) s=.72*s+.12*cadre+.16*motifsCommuns;
          else s=.87*s+.13*cadre;
        }
      }else if(source){
        s=produit(source,lex[q.i]);
        if(mode==='idea' && p.operations){
          const op=accord(p.operations,q.operations);
          s=.50*s+.38*op+.12*op*accord(p.motifs,q.motifs);
        }
      }
      if(s>0)scores.push([s,q]);
    }
    scores.sort((a,b)=>b[0]-a[0]||a[1].i-b[1].i);
    return scores.slice(0,limit).map(x=>x[1]);
  }
  return {images,champs,texte,normal,chercher,classer};
})();
