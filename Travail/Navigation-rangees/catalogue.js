'use strict';

function initialiserCatalogue({vider, afficherDeparts, conserverParcours, plan, visionneuse}) {
  const {images, normal, chercher, classer} = Recherche;
  const parId = id => document.getElementById(id);
  const zoneSuite = parId('suite');
  const boutonSuite = zoneSuite.querySelector('button');
  const finSuite = document.createElement('p');
  finSuite.className = 'fin-suite';
  finSuite.hidden = true;
  zoneSuite.append(finSuite);
  // Accueil : chargement automatique jusqu’à AUTO photos, puis bouton jusqu’à MAXIMUM.
  const PAS = 32, AUTO = 160, MAXIMUM = 320;
  // Recharger démarre un nouveau parcours : repartir du haut plutôt que de charger jusqu’à l’ancienne position.
  history.scrollRestoration = 'manual';
  const boutonsCategories = [...parId('categories').querySelectorAll('button')];
  const options = [['cat-filtre', 'categories'], ['secteur', 'secteur'], ['mood', 'mood'], ['origines', 'origines']];
  const recherche = parId('query');
  const cle = valeur => normal(valeur).trim();
  let tirage = melanger(images), aMontrer = [], position = 0;
  let ordreVisuel = null, urlVisuelle = null, numeroRequete = 0, moteur = null;
  let delai;

  function melanger(items) {
    const copie = items.slice();
    for (let i = copie.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  }
  function ajouter(avant = null) {
    const fin = Math.min(position + PAS, aMontrer.length, MAXIMUM);
    afficherDeparts(aMontrer.slice(position, fin), avant);
    position = fin;
    const reste = position < aMontrer.length, plafond = reste && position >= MAXIMUM;
    zoneSuite.hidden = !reste;
    boutonSuite.hidden = plafond;
    finSuite.hidden = !plafond;
    finSuite.textContent = plafond ? MAXIMUM + ' images affichées · Mélanger ou préciser la recherche pour en voir d’autres' : '';
  }
  function filtrer(garder = false) {
    clearTimeout(delai);
    const match = chercher(recherche.value);
    const filtres = options.map(([id, champ]) => [champ, parId(id).value]).filter(([,v]) => v);
    const hits = (ordreVisuel || tirage).filter(p => match(p) &&
      filtres.every(([champ, valeur]) => p.f[champ].some(v => cle(v) === valeur)));
    const exclues = garder ? conserverParcours() : new Set();
    if (!garder) vider();
    aMontrer = hits.filter(p => !exclues.has(p.i));
    position = 0;
    ajouter(garder ? plan.firstElementChild : null);
    parId('total').textContent = hits.length.toLocaleString('fr-FR') + (hits.length === 1 ? ' image' : ' images');
    parId('vide').hidden = hits.length > 0;
    parId('shuffle').disabled = hits.length < 2;
    parId('shuffle').hidden = !!ordreVisuel;
    const categorie = parId('cat-filtre').value;
    for (const b of boutonsCategories) b.setAttribute('aria-pressed', String(b.dataset.categorie === categorie));
    const nb = filtres.filter(([champ]) => champ !== 'categories' || !boutonsCategories.some(b => b.dataset.categorie === categorie)).length;
    parId('nb-filtres').textContent = nb ? String(nb) : '';
    window.scrollTo({top: 0, behavior:'instant'});
    relancer();
  }
  for (const [id, champ] of options) {
    const libelles = new Map();
    for (const p of images) for (const valeur of p.f[champ]) {
      const v = valeur.trim(), k = cle(v);
      if (k && !libelles.has(k)) libelles.set(k, v.charAt(0).toLocaleUpperCase('fr') + v.slice(1));
    }
    for (const [k,v] of [...libelles].sort((a,b) => a[1].localeCompare(b[1], 'fr'))) {
      parId(id).add(new Option(v,k));
    }
    parId(id).onchange = () => filtrer();
  }
  for (const b of boutonsCategories) b.onclick = () => {
    if (parId('cat-filtre').value === b.dataset.categorie) return;
    parId('cat-filtre').value = b.dataset.categorie;
    filtrer();
  };
  parId('shuffle').onclick = () => { tirage = melanger(images); filtrer(true); };
  recherche.oninput = () => { clearTimeout(delai); delai = setTimeout(filtrer, 125); };
  parId('filtres-btn').onclick = () => {
    const panneau = parId('filtres');
    panneau.hidden = !panneau.hidden;
    parId('filtres-btn').setAttribute('aria-expanded', String(!panneau.hidden));
  };
  function retirerFiltres() { for (const [id] of options) parId(id).value = ''; }
  parId('retirer-filtres').onclick = () => { retirerFiltres(); filtrer(); };
  parId('effacer').onclick = () => { retirerFiltres(); recherche.value = ''; effacerVisuel(); };
  boutonSuite.onclick = () => ajouter();
  const guetteur = new IntersectionObserver(entrees => {
    if (!entrees.some(e => e.isIntersecting) || zoneSuite.hidden || visionneuse.open || position >= AUTO) return;
    ajouter();
    // Si la suite reste visible (petites vignettes, grand écran), vérifier à nouveau.
    relancer();
  }, {rootMargin:'160px 0px'});
  function relancer() { guetteur.unobserve(zoneSuite); guetteur.observe(zoneSuite); }

  const tailles = [...parId('densite').querySelectorAll('button')];
  function densite(taille) {
    document.documentElement.dataset.taille = taille;
    for (const b of tailles) b.setAttribute('aria-pressed', String(b.dataset.taille === taille));
  }
  try {
    const taille = localStorage.getItem('references-densite');
    if (tailles.some(b => b.dataset.taille === taille)) densite(taille);
  } catch {}
  for (const b of tailles) b.onclick = () => {
    densite(b.dataset.taille);
    try { localStorage.setItem('references-densite', b.dataset.taille); } catch {}
  };
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !visionneuse.open && !e.metaKey && !e.ctrlKey && !e.altKey &&
        !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      recherche.focus();
    }
  });

  function message(texte) {
    parId('message').textContent = texte;
    parId('message').hidden = !texte;
  }
  function retirerApercu() {
    parId('reference').hidden = true;
    parId('reference').querySelector('img').removeAttribute('src');
    if (urlVisuelle) URL.revokeObjectURL(urlVisuelle);
    urlVisuelle = null;
  }
  function effacerVisuel() {
    numeroRequete++;
    retirerApercu();
    ordreVisuel = null;
    message('');
    filtrer();
  }
  function chargerVisuel() {
    if (!moteur) moteur = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'interface/visuel.js';
      s.onload = ok;
      s.onerror = () => ko(new Error('Le moteur visuel local est indisponible.'));
      document.head.append(s);
    }).catch(e => { moteur = null; throw e; });
    return moteur;
  }
  async function chercherPhoto(fichier) {
    const requete = ++numeroRequete;
    let url = URL.createObjectURL(fichier);
    message('Recherche de compositions proches…');
    try {
      let connue;
      if (window.crypto?.subtle) {
        const empreinte = await crypto.subtle.digest('SHA-256', await fichier.arrayBuffer());
        const sha = Array.from(new Uint8Array(empreinte), n => n.toString(16).padStart(2,'0')).join('');
        connue = images.find(p => p.sha === sha);
      }
      let source = connue;
      if (!source) {
        const image = new Image();
        image.src = url;
        try { await image.decode(); } catch { throw new Error('Image illisible. Essaie un JPEG, un PNG ou un WebP.'); }
        await chargerVisuel();
        if (requete !== numeroRequete) return;
        source = await Visuel.empreinte(image);
      }
      if (requete !== numeroRequete) return;
      const proches = classer(source, 'layout', 96);
      if (connue) proches.unshift(connue);
      if (!proches.length) throw new Error('Aucune composition disponible.');
      retirerApercu();
      ordreVisuel = proches;
      urlVisuelle = url;
      url = null;
      const reference = parId('reference');
      reference.querySelector('img').src = connue ? connue.thumb : urlVisuelle;
      reference.querySelector('span').textContent = fichier.name;
      reference.hidden = false;
      recherche.value = '';
      retirerFiltres();
      message('');
      filtrer();
    } catch (e) {
      if (requete === numeroRequete) message(e.message || 'Recherche visuelle indisponible.');
    } finally { if (url) URL.revokeObjectURL(url); }
  }
  parId('reference').querySelector('button').onclick = effacerVisuel;
  parId('visuel-btn').onclick = () => parId('fichier').click();
  parId('fichier').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) chercherPhoto(f);
  };
  for (const type of ['dragover','drop']) window.addEventListener(type, ev => {
    if (!ev.dataTransfer?.types.includes('Files')) return;
    ev.preventDefault();
    if (type === 'drop' && !visionneuse.open && ev.dataTransfer.files[0]) chercherPhoto(ev.dataTransfer.files[0]);
  });
  filtrer();
}
