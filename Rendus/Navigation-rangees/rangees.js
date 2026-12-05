(() => {
  'use strict';
  const plan = document.getElementById('rangees');
  const statut = document.getElementById('statut');
  const bulle = document.getElementById('infobulle');
  const miniature = bulle.querySelector('img');
  const libelle = bulle.querySelector('span');
  const visionneuse = document.getElementById('agrandissement');
  const grand = document.getElementById('grand-format');
  const modes = {idea: 'Même idée', mood: 'Même ambiance', layout: 'Même composition'};
  const familles = new Map();
  const liens = new WeakMap();
  const photosParDepart = 8;
  const minimumParAssociation = 24;
  const enTete = document.getElementById('barre');
  const occurrences = new Map();
  const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)');
  let selection = null;
  let familleActive = null;
  let survol = null;
  let marqueTemporaire = null;
  let etatAvantPhoto = null;

  function element(tag, classe) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    return el;
  }
  function bouton(classe, label) {
    const b = element('button', classe);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    return b;
  }
  function symbole(nom) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const dessin = document.getElementById('pic-' + nom);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', dessin.getAttribute('viewBox'));
    for (const forme of dessin.children) svg.append(forme.cloneNode(true));
    return svg;
  }
  function cle(i, mode) { return i + '-' + mode; }
  function chemin(url) { return new URL(url, document.baseURI).href; }
  function defilement() { return mouvementReduit.matches ? 'instant' : 'smooth'; }

  function activer(marqueur, famille) {
    marqueur.classList.add('ouvert');
    const derniere = famille.rangees.at(-1);
    marqueur.setAttribute('aria-controls', derniere.id);
    marqueur.classList.toggle('prolongeable', famille.restantes.length > 0);
    const action = famille.restantes.length ? 'Ajouter une rangée' : 'Rejoindre la dernière rangée';
    marqueur.setAttribute('aria-label', modes[famille.mode] + ' · ' + action);
  }
  function creerCarte(photo, position) {
    const carte = element('div', 'photo');
    carte.dataset.photo = photo.i;
    carte.style.setProperty('--ratio', photo.ratio || 1);
    const ouvrir = bouton('ouvrir', 'Agrandir · ' + photo.f.titre + ' · Réf. ' + photo.num);
    const image = new Image();
    image.alt = photo.f.titre;
    image.loading = position < 4 ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    image.src = chemin(photo.thumb);
    ouvrir.append(image);
    const controles = element('div', 'modes');
    for (const [mode, nom] of Object.entries(modes)) {
      const b = bouton('mode', nom);
      b.dataset.mode = mode;
      b.append(symbole(mode));
      const famille = familles.get(cle(photo.i, mode));
      if (famille?.rangees.length) activer(b, famille);
      controles.append(b);
    }
    if (!occurrences.has(photo.i)) occurrences.set(photo.i, new Set());
    occurrences.get(photo.i).add(carte);
    carte.append(ouvrir, controles);
    return carte;
  }
  function fleche(sens) {
    const b = bouton('fleche ' + sens, sens === 'prev' ? 'Défiler vers la gauche' : 'Défiler vers la droite');
    b.append(symbole(sens));
    return b;
  }
  function majFleches(bande) {
    const piste = bande.querySelector('.defile');
    bande.querySelector('.prev').disabled = piste.scrollLeft <= 1;
    bande.querySelector('.next').disabled = piste.scrollWidth - piste.clientWidth - piste.scrollLeft <= 1;
  }
  const redimensionnement = new ResizeObserver(entrees => {
    for (const entree of entrees) majFleches(entree.target);
    actualiserBulle();
  });
  function creerRangee(photos, source, mode, numero) {
    const rangee = element('section', source ? 'rangee' : 'rangee depart');
    if (source) {
      const p = Recherche.images[+source.dataset.photo];
      rangee.dataset.mode = mode;
      rangee.id = 'branche-' + cle(p.i, mode) + '-' + numero;
      rangee.setAttribute('aria-label', modes[mode] + ' · ' + p.f.titre + ' · Réf. ' + p.num);
      const origine = bouton('origine', 'Revenir à la source · ' + modes[mode] + ' · Réf. ' + p.num);
      origine.append(symbole(mode));
      rangee.append(origine);
    } else {
      rangee.id = 'depart-' + photos[0].i;
      rangee.setAttribute('aria-label', 'Photographies de départ');
    }
    const bande = element('div', 'bande');
    const piste = element('div', 'defile');
    piste.append(...photos.map(creerCarte));
    if (source) {
      const suite = bouton('continuer', 'Ajouter une rangée en dessous · ' + modes[mode]);
      suite.dataset.mode = mode;
      suite.title = 'Continuer à défiler vers la droite ou cliquer pour ouvrir la suite';
      const signe = element('span', 'signe-suite');
      signe.setAttribute('aria-hidden', 'true');
      signe.textContent = '+';
      suite.append(signe);
      piste.append(suite);
      observerGeste(piste, suite);
    }
    bande.append(piste, fleche('prev'), fleche('next'));
    rangee.append(bande);
    piste.addEventListener('scroll', () => { majFleches(bande); actualiserBulle(); }, {passive: true});
    redimensionnement.observe(bande);
    return rangee;
  }
  function rejoindreVertical(el) {
    const rect = el.getBoundingClientRect();
    const marge = enTete.getBoundingClientRect().bottom + 7;
    const limite = window.innerHeight - 7;
    let delta = 0;
    if (rect.top < marge || rect.height > limite - marge) delta = rect.top - marge;
    else if (rect.bottom > limite) delta = rect.bottom - limite;
    if (Math.abs(delta) > 1) window.scrollBy({top: delta, behavior: defilement()});
  }
  function marquer(el, classe) {
    if (marqueTemporaire) {
      clearTimeout(marqueTemporaire.timer);
      marqueTemporaire.el.classList.remove(marqueTemporaire.classe);
    }
    el.classList.add(classe);
    const timer = setTimeout(() => {
      el.classList.remove(classe);
      marqueTemporaire = null;
    }, 750);
    marqueTemporaire = {el, classe, timer};
  }
  function observerGeste(piste, suite) {
    let distance = 0, expiration = 0, validation = 0, doigt = null;
    function auBout() {
      const maximum = piste.scrollWidth - piste.clientWidth;
      return maximum > suite.offsetWidth && piste.scrollLeft >= maximum - 2;
    }
    function annuler() {
      clearTimeout(expiration);
      clearTimeout(validation);
      validation = 0;
      distance = 0;
      suite.style.removeProperty('--avance');
    }
    function avancer(dx) {
      if (dx <= 0 || !auBout() || suite.disabled || suite.dataset.destination) {
        annuler();
        return;
      }
      if (validation) return;
      const seuil = Math.min(360, Math.max(220, piste.clientWidth * .28));
      // Un seul cran, même exprimé en pages, ne doit pas valider le geste.
      distance = Math.min(seuil, distance + Math.min(dx, seuil / 8));
      suite.style.setProperty('--avance', String(distance / seuil));
      clearTimeout(expiration);
      if (distance < seuil) {
        expiration = setTimeout(annuler, 1100);
        return;
      }
      // Laisser apparaître le + entièrement opaque avant d’ouvrir l’espace.
      validation = setTimeout(() => {
        if (piste.isConnected && auBout() && !visionneuse.open && !suite.disabled && !suite.dataset.destination) suite.click();
        annuler();
      }, 120);
    }
    piste.addEventListener('wheel', ev => {
      const dx = ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX;
      if (ev.ctrlKey || (!ev.shiftKey && Math.abs(dx) <= Math.abs(ev.deltaY) * 1.4)) {
        if (distance) annuler();
        return;
      }
      const unite = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? piste.clientWidth : 1;
      avancer(dx * unite);
    }, {passive: true});
    piste.addEventListener('touchstart', ev => {
      doigt = ev.touches.length === 1 ? ev.touches[0] : null;
      if (!doigt) annuler();
    }, {passive: true});
    piste.addEventListener('touchmove', ev => {
      const point = ev.touches[0];
      if (!doigt || ev.touches.length !== 1 || point.identifier !== doigt.identifier) {
        doigt = null;
        annuler();
        return;
      }
      const dx = doigt.clientX - point.clientX, dy = doigt.clientY - point.clientY;
      doigt = point;
      if (Math.abs(dx) > Math.abs(dy) * 1.4) avancer(dx);
      else if (distance) annuler();
    }, {passive: true});
    piste.addEventListener('touchcancel', () => { doigt = null; annuler(); }, {passive: true});
    piste.addEventListener('scroll', () => { if (distance && !auBout()) annuler(); }, {passive: true});
    suite.addEventListener('click', annuler);
  }
  function ouvrirEspace(rangee) {
    if (mouvementReduit.matches) return;
    const hauteur = rangee.offsetHeight + 'px';
    const marge = getComputedStyle(rangee).marginBottom;
    rangee.animate([
      {height: '0px', marginBottom: '0px', opacity: 0, overflow: 'clip'},
      {height: hauteur, marginBottom: marge, opacity: 1, overflow: 'clip'}
    ], {duration: 380, easing: 'cubic-bezier(.25,.68,.28,1)'});
  }
  function selectionner(carte, rangee = null) {
    if (selection !== carte) {
      selection?.classList.remove('selectionnee');
      selection?.querySelector('.ouvrir').removeAttribute('aria-current');
      selection = carte;
      selection?.classList.add('selectionnee');
      selection?.querySelector('.ouvrir').setAttribute('aria-current', 'true');
    }
    const famille = rangee ? liens.get(rangee).famille : null;
    if (famille !== familleActive) {
      for (const ligne of familleActive?.rangees || []) ligne.classList.remove('rang-active');
      familleActive = famille;
      for (const ligne of famille?.rangees || []) ligne.classList.add('rang-active');
    } else {
      rangee?.classList.add('rang-active');
    }
    plan.classList.toggle('exploration-active', Boolean(carte));
  }
  function ajouterBranche(carte, mode, apres) {
    const i = +carte.dataset.photo;
    const key = cle(i, mode);
    const p = Recherche.images[i];
    const marqueur = carte.querySelector('[data-mode="' + mode + '"]');
    effacerSurvol();
    let famille = familles.get(key);
    if (!famille) {
      const exclues = new Set([i]);
      let lien = liens.get(carte.closest('.rangee'));
      while (lien) {
        exclues.add(+lien.source.dataset.photo);
        lien = liens.get(lien.source.closest('.rangee'));
      }
      const restantes = Associations.explorer(p, mode, false, -1, 120)
        .map(r => r.photo).filter(q => !exclues.has(q.i));
      if (!restantes.length) {
        afficherInfo(marqueur, 'Aucune correspondance disponible.');
        return;
      }
      famille = {mode, restantes, rangees: []};
      familles.set(key, famille);
    }
    if (!famille.restantes.length) {
      const derniere = famille.rangees.at(-1);
      selectionner(carte, derniere);
      rejoindreVertical(derniere);
      marquer(derniere, 'destination');
      return;
    }
    const numero = famille.rangees.length + 1;
    const resultats = famille.restantes.splice(0, minimumParAssociation);
    const rangee = creerRangee(resultats, carte, mode, numero);
    (apres || carte.closest('.rangee')).after(rangee);
    const piste = rangee.querySelector('.defile');
    const fin = piste.querySelector('.continuer');
    // Sur un grand écran ou en planche-contact, remplir aussi un deuxième écran de photos.
    while (famille.restantes.length && piste.scrollWidth - fin.offsetWidth < 2 * piste.clientWidth) {
      const supplement = famille.restantes.splice(0, 4);
      fin.before(...supplement.map((photo, i) => creerCarte(photo, resultats.length + i)));
      resultats.push(...supplement);
    }
    liens.set(rangee, {source: carte, marqueur, rangee, famille});
    famille.rangees.push(rangee);
    for (const occurrence of occurrences.get(i)) {
      activer(occurrence.querySelector('[data-mode="' + mode + '"]'), famille);
    }
    // Une suite consommée peut encore être prolongée à partir de sa nouvelle rangée.
    if (apres) {
      const plus = apres.querySelector('.continuer');
      if (plus) {
        plus.dataset.destination = rangee.id;
        plus.querySelector('.signe-suite').textContent = '↓';
        plus.setAttribute('aria-label', 'Rejoindre la suite de cette rangée');
        plus.title = 'Rejoindre la suite';
      }
    }
    if (!famille.restantes.length) {
      for (const ligne of famille.rangees) {
        const plus = ligne.querySelector('.continuer');
        if (!plus.dataset.destination) plus.disabled = true;
      }
    }
    selectionner(carte, rangee);
    majFleches(rangee.querySelector('.bande'));
    if (apres) majFleches(apres.querySelector('.bande'));
    rejoindreVertical(rangee);
    ouvrirEspace(rangee);
    statut.textContent = modes[mode] + ', rangée ' + numero + ', ' + resultats.length + ' références depuis ' + p.f.titre;
  }
  function brancheDuBouton(b) {
    if (b.classList.contains('origine')) return liens.get(b.closest('.rangee'));
    const famille = familles.get(cle(b.closest('.photo').dataset.photo, b.dataset.mode));
    return famille && liens.get(famille.rangees.at(-1));
  }
  function rejoindreSource(branche) {
    effacerSurvol();
    const {source, marqueur} = branche;
    selectionner(source, branche.rangee);
    const piste = source.closest('.defile');
    const vue = piste.getBoundingClientRect();
    const rect = source.getBoundingClientRect();
    if (rect.left < vue.left || rect.right > vue.right) {
      piste.scrollBy({left: rect.left + rect.width / 2 - vue.left - vue.width / 2, behavior: defilement()});
    }
    rejoindreVertical(source);
    source.style.setProperty('--lien', getComputedStyle(marqueur).getPropertyValue('--couleur'));
    marquer(source, 'destination');
    marqueur.focus({preventScroll: true});
  }
  function sourceVisible(source) {
    const rect = source.querySelector('.ouvrir').getBoundingClientRect();
    const zone = source.closest('.defile').getBoundingClientRect();
    const largeur = Math.min(rect.right, zone.right, innerWidth) - Math.max(rect.left, zone.left, 0);
    const hauteur = Math.min(rect.bottom, innerHeight) - Math.max(rect.top, enTete.getBoundingClientRect().bottom);
    return largeur > Math.min(20, rect.width) && hauteur > Math.min(20, rect.height);
  }
  function actualiserBulle() {
    if (!survol || bulle.hidden) return;
    const ancre = survol.b.getBoundingClientRect();
    if (ancre.bottom < 0 || ancre.top > innerHeight || ancre.right < 0 || ancre.left > innerWidth) {
      effacerSurvol();
      return;
    }
    const source = survol.source;
    const montrer = source && !sourceVisible(source);
    if (montrer && miniature.hidden) miniature.src = chemin(Recherche.images[+source.dataset.photo].thumb);
    miniature.hidden = !montrer;
    const largeur = bulle.offsetWidth, hauteur = bulle.offsetHeight;
    let x = ancre.left + (ancre.width - largeur) / 2;
    let y = ancre.bottom + 5;
    if (y + hauteur > innerHeight - 4) y = ancre.top - hauteur - 5;
    bulle.style.left = Math.max(4, Math.min(x, innerWidth - largeur - 4)) + 'px';
    bulle.style.top = Math.max(4, y) + 'px';
  }
  function afficherInfo(b, texte, source = null, branche = null) {
    survol = {b, source, branche};
    libelle.textContent = texte;
    b.setAttribute('aria-describedby', bulle.id);
    bulle.hidden = false;
    actualiserBulle();
  }
  function effacerSurvol() {
    if (survol) {
      const {b, branche, source} = survol;
      b.removeAttribute('aria-describedby');
      if (source && branche) {
        source.classList.remove('reliee');
        branche.marqueur.classList.remove('relie');
      } else if (branche) branche.rangee.classList.remove('reliee');
    }
    survol = null;
    bulle.hidden = true;
    miniature.hidden = true;
    miniature.removeAttribute('src');
  }
  function indiquer(b) {
    if (survol?.b === b) return;
    effacerSurvol();
    const branche = brancheDuBouton(b);
    if (b.classList.contains('origine')) {
      const {source, marqueur, rangee} = branche;
      source.style.setProperty('--lien', getComputedStyle(marqueur).getPropertyValue('--couleur'));
      source.classList.add('reliee');
      marqueur.classList.add('relie');
      afficherInfo(b, modes[rangee.dataset.mode] + ' · Revenir à la source', source, branche);
    } else {
      if (branche) branche.rangee.classList.add('reliee');
      afficherInfo(b, modes[b.dataset.mode] + (branche ? (branche.famille.restantes.length ? ' · Ajouter une rangée ↓' : ' · Revoir la dernière rangée') : ' · Explorer ↓'), null, branche);
    }
  }
  for (const type of ['pointerover', 'focusin']) {
    plan.addEventListener(type, ev => {
      const b = ev.target.closest('.mode,.origine');
      if (b) indiquer(b);
    });
  }
  for (const type of ['pointerout', 'focusout']) {
    plan.addEventListener(type, ev => {
      if (survol && survol.b.contains(ev.target) && !survol.b.contains(ev.relatedTarget)) effacerSurvol();
    });
  }
  window.addEventListener('scroll', actualiserBulle, {passive: true});
  function agrandir(b) {
    const p = Recherche.images[+b.closest('.photo').dataset.photo];
    const piste = b.closest('.defile');
    etatAvantPhoto = {b, piste, x: piste.scrollLeft, y: window.scrollY};
    effacerSurvol();
    grand.alt = p.f.titre;
    grand.onerror = () => { grand.onerror = null; grand.src = chemin(p.thumb); };
    grand.src = chemin(/\.hei[cf]$/i.test(p.f.image) ? p.thumb : p.f.image);
    visionneuse.showModal();
  }
  document.getElementById('fermer').onclick = () => visionneuse.close();
  visionneuse.onclick = ev => { if (ev.target === visionneuse || ev.target === grand) visionneuse.close(); };
  visionneuse.addEventListener('close', () => {
    const {b, piste, x, y} = etatAvantPhoto;
    grand.onerror = null;
    grand.removeAttribute('src');
    b.focus({preventScroll: true});
    piste.scrollTo({left: x, behavior: 'instant'});
    window.scrollTo({top: y, behavior: 'instant'});
    etatAvantPhoto = null;
  });
  plan.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.classList.contains('ouvrir')) return agrandir(b);
    if (b.classList.contains('mode')) return ajouterBranche(b.closest('.photo'), b.dataset.mode);
    if (b.classList.contains('origine')) return rejoindreSource(brancheDuBouton(b));
    if (b.classList.contains('continuer')) {
      if (b.dataset.destination) {
        const suivante = document.getElementById(b.dataset.destination);
        selectionner(liens.get(suivante).source, suivante);
        rejoindreVertical(suivante);
        marquer(suivante, 'destination');
        return;
      }
      const ligne = b.closest('.rangee');
      return ajouterBranche(liens.get(ligne).source, b.dataset.mode, ligne);
    }
    const piste = b.closest('.bande').querySelector('.defile');
    const direction = b.classList.contains('prev') ? -1 : 1;
    piste.scrollBy({left: direction * Math.round(piste.clientWidth * .82), behavior: defilement()});
  });
  function vider() {
    selectionner(null);
    effacerSurvol();
    for (const bande of plan.querySelectorAll('.bande')) redimensionnement.unobserve(bande);
    plan.replaceChildren();
    familles.clear();
    occurrences.clear();
  }
  function conserverParcours() {
    const gardees = new Set();
    effacerSurvol();
    for (const ligne of plan.querySelectorAll('.depart')) {
      const exploree = ligne.nextElementSibling && !ligne.nextElementSibling.classList.contains('depart');
      for (const carte of ligne.querySelectorAll('.photo')) {
        const i = +carte.dataset.photo;
        if (exploree) gardees.add(i);
        else {
          if (selection === carte) selectionner(null);
          const groupe = occurrences.get(i);
          groupe.delete(carte);
          if (!groupe.size) occurrences.delete(i);
        }
      }
      if (!exploree) {
        redimensionnement.unobserve(ligne.querySelector('.bande'));
        ligne.remove();
      }
    }
    return gardees;
  }
  function afficherDeparts(photos, avant = null) {
    for (let i = 0; i < photos.length; i += photosParDepart) {
      const ligne = creerRangee(photos.slice(i, i + photosParDepart));
      plan.insertBefore(ligne, avant);
      majFleches(ligne.querySelector('.bande'));
    }
  }
  if (typeof Recherche === 'undefined' || typeof Associations === 'undefined' || !Recherche.images.length) {
    const erreur = element('p', 'erreur');
    erreur.textContent = 'Le catalogue local est indisponible.';
    plan.append(erreur);
    document.getElementById('suite').hidden = true;
    enTete.hidden = true;
  } else {
    initialiserCatalogue({vider, afficherDeparts, conserverParcours, plan, visionneuse});
  }
  plan.setAttribute('aria-busy', 'false');
})();
