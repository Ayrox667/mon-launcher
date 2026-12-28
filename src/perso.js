// Menu de personnalisation : chaque changement se voit et s'enregistre tout de suite.
const CHOIX = {
  theme: [['system', 'Automatique'], ['dark', 'Sombre'], ['light', 'Clair']],
  ambiance: [['auto', 'Couleur du jeu'], ['image', 'Mon image'], ['uni', 'Uni']],
  zoom: [[0.9, 'Petite'], [1, 'Normale'], [1.15, 'Grande']],
  tuiles: [['petites', 'Petites'], ['moyennes', 'Moyennes'], ['grandes', 'Grandes']],
  limite: [[0, 'Aucune'], [30, '30 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, '4 h']],
  forme: [['large', 'Large'], ['carree', 'Carrée'], ['affiche', 'Affiche']],
  tri: [['ajout', "Ordre d'ajout"], ['nom', 'Nom'], ['recent', 'Utilisés récemment'], ['joue', 'Les plus joués'], ['note', 'Les mieux notés']],
  accueil: [['accueil', 'Accueil'], ['tout', 'Tout'], ['favoris', 'Favoris'], ['recents', 'Récents']],
};
// Thèmes prêts à l'emploi : base sombre ou claire, et couleur des boutons. Le reste est dans style.css.
const PALETTES = {
  nuit: ['Nuit', 'dark', '#7aa2ff'],
  foret: ['Forêt', 'dark', '#7ccb8e'],
  ocean: ['Océan', 'dark', '#4cc9d9'],
  soleil: ['Coucher de soleil', 'dark', '#ff9466'],
  bonbon: ['Bonbon', 'light', '#c2256e'],
  retro: ['Rétro', 'dark', '#f2b632'],
  contraste: ['Contraste fort', 'dark', '#ffe600'],
};
const COULEURS = [['#eceff1', 'Neutre'], ['#f0a03c', 'Orange'], ['#f2c94c', 'Jaune'], ['#5bbf7a', 'Vert'], ['#3fb8c4', 'Turquoise'], ['#4c8df6', 'Bleu'], ['#8a6cf0', 'Violet'], ['#e26bb0', 'Rose'], ['#e5534b', 'Rouge']];

// Applique les réglages à la page
function look(c) {
  paint(c.couleur);
  const body = document.body;
  for (const k of ['tuiles', 'forme', 'ambiance', 'palette']) body.dataset[k] = c[k];
  for (const [k, name] of [['noms', 'sans-noms'], ['genres', 'sans-genres'], ['animations', 'calme']]) body.classList.toggle(name, !c[k]);
  body.style.setProperty('--voile', `${c.voile}%`);
  body.style.setProperty('--flou', `${c.flou}px`);
}
clair.onchange = () => render();

const attente = {};
function set(key, value, plusTard) {
  current.config[key] = value;
  render();
  clearTimeout(attente[key]);
  const espace = current.config.espace, send = async () => { const r = await launcher.setPerso({ [key]: value }, espace); current.toucheOk = r.toucheOk; current.photoOk = r.photoOk; drawPerso(); };
  if (plusTard) attente[key] = setTimeout(send, 250); // pendant qu'un curseur bouge
  else send();
}
// Un thème change plusieurs réglages : on les montre d'un coup, puis on les enregistre l'un après l'autre
async function setTheme(value) {
  const p = PALETTES[value], espace = current.config.espace;
  const patch = p ? { theme: p[1], palette: value, couleur: p[2] } : { theme: value, palette: 'aucune' };
  clearTimeout(attente.couleur);
  Object.assign(current.config, patch);
  render();
  for (const [k, v] of Object.entries(patch)) await launcher.setPerso({ [k]: v }, espace);
}
function radios(key, choices) {
  const box = document.querySelector(`[data-choix="${key}"]`);
  box.setAttribute('role', 'radiogroup');
  box.replaceChildren(...choices.map(([value, text]) => {
    const label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
    input.type = 'radio';
    input.name = key;
    input.value = value;
    input.onchange = () => (key === 'theme' ? setTheme(value) : set(key, value));
    span.textContent = text;
    label.append(input);
    if (key === 'theme') { const i = document.createElement('i'); i.className = `apercu ${value}`; label.append(i); }
    label.append(span);
    return label;
  }));
}
for (const [key, choices] of Object.entries(CHOIX)) radios(key, key === 'theme' ? [...choices, ...Object.entries(PALETTES).map(([k, [name]]) => [k, name])] : choices);
$('couleurs').prepend(...COULEURS.map(([hex, name]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.background = hex;
  b.dataset.couleur = hex;
  b.title = name;
  b.setAttribute('aria-label', name);
  b.onclick = () => set('couleur', hex);
  return b;
}));
$('couleur').oninput = () => set('couleur', $('couleur').value, true);
for (const k of ['voile', 'flou']) $(k).oninput = () => set(k, Number($(k).value), true);
for (const box of document.querySelectorAll('[data-coche]')) box.onchange = () => set(box.dataset.coche, box.checked);
$('touche').onchange = () => set('touche', Number($('touche').value));
$('photo').onchange = () => set('photo', Number($('photo').value));
$('nom').oninput = () => set('nom', $('nom').value, true);
$('demarrage').onchange = async () => { const r = await launcher.demarrage($('demarrage').checked); $('demarrage').checked = r.actif; info(r); };
$('essayer').onclick = () => launcher.rapide();

let page = 'style';
function drawPerso() {
  if (!$('perso').open) return;
  const c = current.config;
  for (const b of document.querySelectorAll('[data-page]')) b.setAttribute('aria-current', b.dataset.page === page);
  for (const s of document.querySelectorAll('#perso section')) s.hidden = s.id !== `page-${page}`;
  for (const key of Object.keys(CHOIX)) for (const i of document.querySelectorAll(`[name="${key}"]`)) i.checked = i.value === String(key === 'theme' && PALETTES[c.palette] ? c.palette : c[key]);
  for (const b of document.querySelectorAll('[data-couleur]')) b.setAttribute('aria-pressed', b.dataset.couleur === c.couleur.toLowerCase());
  $('couleur').value = c.couleur;
  for (const k of ['voile', 'flou']) $(k).value = c[k];
  for (const box of document.querySelectorAll('[data-coche]')) box.checked = c[box.dataset.coche];
  $('style-espace').textContent = `La couleur et le fond sont ceux de l'espace ${c.espace === 'travail' ? 'Travail' : 'Jeux'}. Le reste est commun aux deux.`;
  $('mon-fond').hidden = c.ambiance !== 'image';
  $('curseurs').hidden = $('fond-clear').hidden = !c.fond;
  $('fond-set').textContent = c.fond ? "Changer l'image" : 'Choisir une image';
  $('logo-clear').hidden = !c.logo;
  setImg($('logo-vu'), c.logo || null, 'icon.png');
  for (const [k, list, ok] of [['touche', current.touches, current.toucheOk], ['photo', current.touchesPhoto, current.photoOk]]) {
    if (!$(k).options.length) $(k).append(...list.map((t, i) => new Option(t, i)), new Option('Désactivée', -1));
    $(k).value = c[k];
    $(`${k}-prise`).hidden = ok || c[k] === -1;
  }
  $('sauve-ou').textContent = current.dossierSauvegardes;
  $('sauvee').textContent = current.sauvee ? `Dernière sauvegarde : ${new Date(current.sauvee).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.` : "Tu n'as encore jamais fait de sauvegarde.";
  $('version').textContent = `Version ${current.version}`;
  drawSynchro();
}
function openPerso() {
  $('nom').value = current.config.nom;
  $('perso-info').textContent = '';
  $('launcher-shortcut').textContent = 'Mettre le launcher sur le bureau';
  $('reset').textContent = "Remettre le style d'origine";
  $('confirmer').hidden = true;
  if (!$('perso').open) $('perso').showModal();
  drawPerso();
  listeSauvegardes();
  launcher.demarrage().then((r) => { $('demarrage').checked = r.actif; });
}
$('look').onclick = $('personnaliser').onclick = openPerso;
$('perso-close').onclick = () => $('perso').close();
$('perso').onclick = (e) => { if (e.target === $('perso') && e.clientX < $('perso').getBoundingClientRect().left) $('perso').close(); };
for (const b of document.querySelectorAll('[data-page]')) b.onclick = () => { page = b.dataset.page; $('perso-info').textContent = ''; drawPerso(); listeSauvegardes(); };
function info(r, text = '') {
  $('perso-info').className = r?.error ? 'error' : '';
  $('perso-info').textContent = r?.error || text;
}
for (const kind of ['logo', 'fond']) {
  $(`${kind}-set`).onclick = async () => info(await launcher.setImage(kind));
  $(`${kind}-clear`).onclick = () => launcher.clearImage(kind);
}
$('launcher-shortcut').onclick = async () => {
  const r = await launcher.shortcut(null);
  info(r);
  if (!r.error) $('launcher-shortcut').textContent = 'Le raccourci est sur ton bureau';
};
$('reset').onclick = async () => {
  if ($('reset').textContent !== 'Clique encore pour confirmer') { $('reset').textContent = 'Clique encore pour confirmer'; return; }
  await launcher.resetPerso();
  $('reset').textContent = "Remettre le style d'origine";
};

// Sauvegarde complète
async function travail(button, text, fn) {
  const before = button.textContent;
  button.disabled = true;
  button.textContent = text;
  info();
  const r = await fn();
  if (r.ok) return r; // le launcher redémarre
  button.disabled = false;
  button.textContent = before;
  info(r);
  return r;
}
$('sauver').onclick = async () => {
  $('confirmer').hidden = true;
  const r = await travail($('sauver'), 'Sauvegarde...', launcher.sauver);
  if (r.taille) info(null, `Sauvegarde réussie (${r.taille < 1e6 ? "moins d'1" : Math.round(r.taille / 1e6)} Mo), dans ${r.ou}`);
  listeSauvegardes();
};
// Les sauvegardes du dossier, prêtes à être remises
async function listeSauvegardes() {
  if (page !== 'sauve') return;
  const list = await launcher.sauveListe();
  $('sauve-liste').replaceChildren(...list.slice(0, 6).map((s) => {
    const row = document.createElement('div'), text = document.createElement('span'), size = document.createElement('small'), b = document.createElement('button');
    text.textContent = s.nom.replace(/\.zip$/, '');
    size.textContent = s.taille < 1e6 ? "moins d'1 Mo" : `${Math.round(s.taille / 1e6)} Mo`;
    text.append(size);
    b.className = 'link';
    b.textContent = 'Remettre';
    b.onclick = () => remettre(s.nom);
    row.append(text, b);
    return row;
  }));
}
$('sauve-ouvrir').onclick = () => launcher.sauveOuvrir();
$('sauve-changer').onclick = async () => { info(await launcher.sauveDossier()); listeSauvegardes(); };
$('restaurer').onclick = () => remettre();
async function remettre(nom) {
  $('confirmer').hidden = true;
  const r = await launcher.sauveLire(nom);
  info(r);
  if (!r.date) return;
  $('confirmer-texte').textContent = `Sauvegarde du ${new Date(r.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}, avec ${r.elements} élément${r.elements > 1 ? 's' : ''}. Elle remplace tout ce qu'il y a dans le launcher. L'état actuel est d'abord copié dans ton dossier de sauvegardes.`;
  $('confirmer').hidden = false;
  $('confirmer').scrollIntoView({ block: 'center' });
}
$('restaurer-ok').onclick = () => travail($('restaurer-ok'), 'Restauration...', launcher.restaurer);
// Synchro entre ordinateurs
const quand = (t) => (Date.now() - t < 90000 ? "à l'instant" : new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }));
function drawSynchro() {
  const s = current.synchro;
  $('sy-choix').hidden = s.actif;
  $('sy-marche').hidden = !s.actif;
  $('sy-google').hidden = !google;
  $('sy-absent').hidden = $('sy-installer').hidden = $('sy-verifier').hidden = google;
  $('sy-passer-bloc').hidden = !google || s.service === 'Google Drive';
  $('sy-etat').className = s.erreur ? 'error' : '';
  $('sy-etat').textContent = s.erreur || (s.attente ? "Des éléments arrivent encore par ton dossier partagé. Le launcher réessaie tout seul." : s.date ? `Tout est à jour${s.service ? ` avec ${s.service}` : ''}, ${quand(s.date)}.` : 'Première synchro en cours...');
  $('sy-ordis').replaceChildren(...[{ nom: s.nom, ici: true }, ...s.appareils].map((a) => {
    const row = document.createElement('div'), text = document.createElement('span'), small = document.createElement('small');
    text.textContent = a.nom;
    small.textContent = a.ici ? 'Cet ordinateur' : `${a.plateforme}, vu ${quand(a.date)}`;
    text.append(small);
    row.append(text);
    return row;
  }), ...(s.appareils.length ? [] : [Object.assign(document.createElement('p'), { textContent: "Fais maintenant la même chose sur ton autre ordinateur, avec le même compte Google." })]));
  $('sy-manque-bloc').hidden = !s.manque.length;
  $('sy-manque').textContent = s.manque.join(', ');
  $('sy-gros').textContent = s.tropGros.length ? `Trop gros pour voyager (plus de 200 Mo) : ${s.tropGros.join(', ')}.` : '';
}
async function rallier(button, service) {
  const r = await travail(button, 'Préparation...', () => launcher.synchroActiver(service).then(({ ok, ...rest }) => ({ ...rest, fait: ok })));
  if (r.fait && !r.error) info(null, 'La synchro est en route.');
}
let google = false; // Google Drive est installé et ouvert ici
async function servicesSynchro() {
  google = (await launcher.synchroServices()).some((s) => s.nom === 'Google Drive');
  drawSynchro();
}
document.querySelector('[data-page=synchro]').addEventListener('click', servicesSynchro);
addEventListener('focus', () => { if ($('perso').open && page === 'synchro') servicesSynchro(); }); // de retour après l'installation
$('sy-verifier').onclick = servicesSynchro;
$('sy-installer').onclick = () => launcher.synchroInstaller();
$('sy-google').onclick = () => rallier($('sy-google'), 'Google Drive');
$('sy-passer').onclick = () => rallier($('sy-passer'), 'Google Drive');
$('sy-dossier').onclick = () => rallier($('sy-dossier'));
$('sy-maintenant').onclick = () => travail($('sy-maintenant'), 'Synchro...', async () => { await launcher.synchroMaintenant(); return {}; });
$('sy-ouvrir').onclick = () => launcher.synchroOuvrir();
$('sy-arreter').onclick = () => launcher.synchroArreter();

// Premier affichage, une fois tous les scripts chargés
launcher.state().then((s) => { if (!dejaClique) tab = s.config.accueil; render(s); launcher.ready(); });
