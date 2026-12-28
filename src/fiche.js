// La page d'un jeu : étoiles, objectifs, astuces, temps de jeu et captures
let fiche = null, astucesMinuteur = null, fichePhotos = { cle: null, noms: [] };
const jeuFiche = () => current.games.find((g) => g.id === fiche && g.category === 'jeux');
function ouvrirFiche(id) { garderAstuces(); fiche = id; selected = id; $('j-info').textContent = ''; ouvrirCentre('fiche'); $('fiche').scrollTop = 0; }
function garderAstuces() { if (!astucesMinuteur) return; clearTimeout(astucesMinuteur); astucesMinuteur = null; launcher.fiche(fiche, { astuces: $('j-astuces').value }); }
$('j-astuces').oninput = () => { clearTimeout(astucesMinuteur); astucesMinuteur = setTimeout(garderAstuces, 500); };
$('j-astuces').onblur = garderAstuces;
addEventListener('pagehide', garderAstuces);
$('fiche-ouvrir').onclick = () => ouvrirFiche(selected);
$('j-retour').onclick = () => { garderAstuces(); const id = fiche; montrer(current, id); };
$('j-jouer').onclick = async () => { const id = fiche, r = await launcher.play(id); $('j-info').textContent = r.error || ''; };
$('j-statut').onchange = () => launcher.statut(fiche, $('j-statut').value);
$('j-objectif').onsubmit = (e) => { e.preventDefault(); const texte = $('j-but').value.trim(); if (!texte) return $('j-but').focus(); launcher.fiche(fiche, { but: { texte } }); $('j-but').value = ''; };
function drawFiche() {
  const g = jeuFiche();
  if (!g) { centre = null; setTimeout(() => render()); return; } // retiré
  const garde = document.activeElement?.closest?.('#j-etoiles button, #j-buts [data-but]'), focus = garde && (garde.dataset.etoile ? `[data-etoile="${garde.dataset.etoile}"]` : `[data-but="${garde.dataset.but}"] input`);
  $('j-image').replaceChildren(artGrand(g));
  $('j-nom').textContent = g.name;
  $('j-genre').textContent = g.label;
  $('j-jouer').textContent = g.running ? 'En jeu' : 'Jouer';
  $('j-jouer').disabled = g.running || !g.found;
  $('j-statut').value = statutDe(g);
  $('j-etoiles').replaceChildren(...[1, 2, 3, 4, 5].map((n) => {
    const b = noeud('button', { type: 'button', className: n <= (g.etoiles || 0) ? 'on' : '', title: n === g.etoiles ? 'Enlever ma note' : `${n} sur 5`, innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.700 5.500 6 .9-4.400 4.200 1.100 6-5.400-2.800L6.600 20l1.100-6-4.400-4.200 6-.9z"/></svg>', onclick: () => launcher.fiche(g.id, { etoiles: n === g.etoiles ? 0 : n }) });
    b.dataset.etoile = n;
    b.setAttribute('aria-label', `${n} étoile${n > 1 ? 's' : ''}`);
    b.setAttribute('aria-pressed', n === g.etoiles);
    return b;
  }));
  const jours = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return d; }), valeurs = jours.map((d) => g.jours?.[cleJour(d)] || 0), max = Math.max(...valeurs), nb = Object.values(g.jours || {}).filter((s) => s > 0).length;
  const chiffre = (gros, petit) => noeud('p', {}, noeud('b', { textContent: gros }), petit);
  $('j-chiffres').replaceChildren(...(g.type === 'boutique' ? [] : [chiffre(temps(g.seconds), 'en tout'), chiffre(temps(valeurs.reduce((a, b) => a + b, 0)), 'ces 30 jours'), chiffre(nb, `jour${nb > 1 ? 's' : ''} de jeu`)]), chiffre(g.last ? new Date(g.last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : 'Jamais', 'dernière partie'));
  $('j-jours').hidden = !max;
  $('j-jours').replaceChildren(...jours.map((d, i) => { const b = noeud('i'), s = noeud('span', { title: `${majuscule(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))} : ${temps(valeurs[i])}` }, b); b.style.height = `${max ? (valeurs[i] / max) * 100 : 0}%`; return s; }));
  const buts = g.buts || [];
  $('j-buts').replaceChildren(...buts.map((b) => {
    const box = noeud('input', { type: 'checkbox', checked: b.fait, onchange: () => launcher.fiche(g.id, { but: { id: b.id, fait: box.checked } }) }), x = noeud('button', { className: 'link', textContent: 'Enlever', onclick: () => launcher.fiche(g.id, { but: { id: b.id, enlever: true } }) }), li = noeud('li', { className: b.fait ? 'fait' : '' }, noeud('label', {}, box, noeud('span', { textContent: b.texte })), x);
    x.setAttribute('aria-label', `Enlever : ${b.texte}`);
    li.dataset.but = b.id;
    return li;
  }));
  $('j-buts-compte').textContent = buts.length ? `${buts.filter((b) => b.fait).length} sur ${buts.length}` : '';
  if (document.activeElement !== $('j-astuces') && !astucesMinuteur) $('j-astuces').value = g.astuces || '';
  $('j-photos-titre').hidden = $('j-photos').hidden = !g.captures;
  const cle = `${g.id} ${g.captures}`;
  if (g.captures && fichePhotos.cle !== cle) { fichePhotos = { cle, noms: [] }; launcher.captures(g.id).then((noms) => { if (fichePhotos.cle === cle) { fichePhotos.noms = noms.slice(0, 6); if (centre === 'fiche') drawPhotos(g.id); } }); }
  drawPhotos(g.id);
  if (focus) document.querySelector(focus)?.focus();
}
let photosFiche = null;
function drawPhotos(id) {
  if (photosFiche === fichePhotos.noms) return; // rien de neuf : un clic en cours n'est pas perdu
  photosFiche = fichePhotos.noms;
  $('j-photos').replaceChildren(...fichePhotos.noms.map((nom) => { const img = noeud('img', { src: `media://vignette/${id}/${encodeURIComponent(nom)}`, alt: `Capture du ${nom.replace(/\.\w+$/, '')}` }); return noeud('button', { onclick: () => openGalerie(id, nom) }, img); }));
}
