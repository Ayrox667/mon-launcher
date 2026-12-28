// Page d'accueil : son dernier jeu en grand, ses tâches, ses récents, sa semaine, ses captures, sa musique
const tachesOuvertes = (s) => s.games.filter((g) => g.type === 'projet').flatMap((p) => aFaireDe(p).map((t) => ({ p, t }))).sort((a, b) => (a.t.date || '9999').localeCompare(b.t.date || '9999') || a.t.cree - b.t.cree);
const jeuxAFaire = (s) => s.games.filter((g) => dansEspace(g) && statutDe(g) === 'afaire');
const essaisEnCours = (s) => s.games.filter((g) => dansEspace(g) && essaiDe(g));
function aReprendre(s) { // dans l'espace Jeux, d'abord de vrais jeux
  const list = s.games.filter((g) => dansEspace(g) && g.last && g.type !== 'group').sort(TRIS.recent), jeux = list.filter((g) => g.category === 'jeux');
  return (espaceVu() === 'jeux' && jeux.length ? jeux : list).slice(0, 6);
}
const accueilVu = (s) => tab === 'accueil' && !!s.games.length && !$('search').value.trim() && !enConsole && !ouvert && !labo && !centre;
let quitteAccueil = null; // le clic qui a fait quitter l'accueil
// Double clic sur l'accueil : au deuxième clic, la page a déjà changé. On lance l'élément choisi, pas ce qui est arrivé sous la souris.
document.addEventListener('click', (e) => {
  const q = quitteAccueil;
  if (!q || !e.isTrusted || Date.now() - q.t > 500 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 6) return;
  quitteAccueil = null;
  e.preventDefault();
  e.stopPropagation();
  if (!$('play').disabled) $('play').click();
}, true);

function bonjour(s) { // titre et phrase, en haut de la page
  const taches = tachesOuvertes(s), d = new Date(), heure = d.getHours();
  const retard = taches.filter(({ t }) => t.date && t.date < auJour()).length, jour = taches.filter(({ t }) => t.date === auJour()).length;
  const date = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const reste = [retard && `${retard} tâche${retard > 1 ? 's' : ''} en retard`, jour && `${jour} tâche${jour > 1 ? 's' : ''} pour aujourd'hui`].filter(Boolean).join(', ');
  return [heure < 5 || heure >= 18 ? 'Bonsoir' : 'Bonjour', `${date[0].toUpperCase()}${date.slice(1)}${reste ? `. ${reste}.` : ''}`];
}
const verbe = (g) => (g.category === 'jeux' ? 'Jouer' : isMedia(g) ? 'Lire' : 'Ouvrir');
async function lancerDici(g) { // lance sans quitter l'accueil
  if (g.type === 'projet') return ouvrirProjet(g.id);
  if (isMedia(g)) { if (g.type === 'video') { tab = 'tout'; selected = g.id; } return playMedia(g.id); }
  const r = await launcher.play(g.id);
  if (r.media) playMedia(r.media);
  if (r.error) { problem = { id: g.id, ...r }; tab = 'tout'; selected = g.id; }
  render(await launcher.state());
}
function boutonLancer(g) {
  const b = document.createElement('button');
  b.className = 'a-lancer';
  b.textContent = verbe(g);
  b.setAttribute('aria-label', `${b.textContent} : ${g.name}`);
  b.onclick = () => lancerDici(g);
  return b;
}

function partie(titre, contenu, aCote, classe = '') {
  const div = document.createElement('div'), tete = document.createElement('div'), h = document.createElement('h2');
  div.className = `partie ${classe}`;
  tete.className = 'tete';
  h.textContent = titre;
  tete.append(h);
  if (aCote) { const s = document.createElement('span'); s.append(aCote); tete.append(s); }
  div.append(tete, ...[contenu].flat());
  return div;
}
function vignettes(list, row) {
  const ul = document.createElement('ul');
  ul.append(...list.map(row));
  return ul;
}
function bouton(texte, action, classe = '') {
  const b = document.createElement('button');
  b.className = `bouton ${classe}`;
  b.textContent = texte;
  b.onclick = action;
  return b;
}
const autres = (n) => (n > 0 ? `et ${n} autre${n > 1 ? 's' : ''}` : '');

// Le grand jeu du haut. « Choisis pour moi » en propose un autre
let propose = null;
function choisirPourMoi() {
  const tous = current.games.filter((g) => dansEspace(g) && g.category === 'jeux' && g.found && !g.running && statutDe(g) !== 'termine');
  const vu = propose || aReprendre(current)[0]?.id, sans = tous.filter((g) => g.id !== vu), jamais = sans.filter((g) => statutDe(g) === 'afaire' || !g.last);
  const list = jamais.length && Math.random() < 0.6 ? jamais : sans; // un peu plus souvent un jeu pas encore commencé
  if (list.length) propose = list[Math.floor(Math.random() * list.length)].id;
  render();
  document.querySelector('.a-hasard')?.focus();
}
function grandJeu(g, s) {
  const div = document.createElement('div'), texte = document.createElement('div'), small = document.createElement('small'), nom = document.createElement('button'), p = document.createElement('p'), ligne = document.createElement('div'), jeu = g.category === 'jeux';
  div.className = 'une';
  small.textContent = propose ? (g.last ? 'Et si tu y rejouais ?' : 'Et si tu le commençais ?') : !g.last ? 'À découvrir' : jeu ? 'Continuer à jouer' : 'Reprendre';
  nom.className = 'a-nom';
  nom.textContent = g.name;
  nom.title = 'Voir dans la bibliothèque';
  nom.onclick = () => { tab = 'tout'; selected = g.id; problem = null; render(); };
  p.textContent = g.running ? 'En cours' : !g.found ? 'Le fichier a disparu' : jeu ? (g.seconds ? `${duration(g.seconds)} de jeu` : g.label) : g.type === 'projet' ? resumeProjet(g) : g.texte || g.label;
  const lancer = bouton(g.running ? (jeu ? 'En jeu' : 'Ouvert') : verbe(g), () => lancerDici(g), 'fort a-jouer');
  lancer.disabled = g.running || !g.found;
  ligne.className = 'ligne';
  ligne.append(lancer);
  if (s.games.filter((x) => dansEspace(x) && x.category === 'jeux' && x.found && statutDe(x) !== 'termine').length > 2) ligne.append(bouton('Choisis pour moi', choisirPourMoi, 'a-hasard'));
  texte.append(small, nom, p, ligne);
  div.append(artGrand(g), texte);
  return div;
}

function ligneAccueil({ p, t }) {
  const div = document.createElement('div'), box = document.createElement('input'), b = document.createElement('button'), projet = document.createElement('small'), date = document.createElement('time');
  div.className = 'a-tache';
  box.type = 'checkbox';
  box.setAttribute('aria-label', `Tâche faite : ${t.texte}`);
  box.onchange = () => launcher.projetTache(p.id, { id: t.id, fait: box.checked });
  projet.textContent = [p.name, REPETITIONS[t.repete]].filter(Boolean).join(', ');
  b.append(t.texte, projet);
  b.title = 'Ouvrir le projet';
  b.onclick = () => ouvrirProjet(p.id);
  if (t.date) { date.textContent = t.date < auJour() ? 'en retard' : quandTache(t.date); date.title = pourLe(t.date); if (t.date <= auJour()) date.className = 'presse'; }
  div.append(box, b, date);
  return div;
}
function carteSemaine(jeux, titre, action) { // des jeux, ou des projets avec leur temps de concentration
  const jours = Array.from({ length: 7 }, (_, i) => { const d = lundi(0); d.setDate(d.getDate() + i); return d; });
  const total = (d) => jeux.reduce((n, g) => n + (g.jours?.[cleJour(d)] || 0), 0), valeurs = jours.map(total), max = Math.max(...valeurs), somme = valeurs.reduce((a, b) => a + b, 0);
  if (!somme) return null;
  const b = document.createElement(action ? 'button' : 'div'), gros = document.createElement('strong'), graphe = document.createElement('div');
  b.className = 'a-semaine';
  if (action) { b.title = 'En voir plus'; b.onclick = action; }
  gros.textContent = duration(somme);
  graphe.className = 'barres';
  graphe.append(...jours.map((d, i) => {
    const col = document.createElement('span'), bar = document.createElement('i');
    bar.style.height = `${Math.round((valeurs[i] / max) * 100)}%`;
    col.dataset.jour = d.toLocaleDateString('fr-FR', { weekday: 'narrow' });
    col.title = `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} : ${temps(valeurs[i])}`;
    if (cleJour(d) === auJour()) col.className = 'jour';
    col.append(bar);
    return col;
  }));
  b.append(gros, graphe);
  return partie(titre, b, '', 'carte-a');
}
let photosVues = { cle: '', list: [] }; // les dernières captures, tous jeux réunis
function carteCaptures(s) {
  const cle = s.games.map((g) => g.captures || 0).join();
  if (cle !== photosVues.cle) {
    photosVues = { cle, list: photosVues.list };
    if (/[1-9]/.test(cle)) launcher.capturesRecentes().then((list) => { photosVues.list = list; render(); });
    else photosVues.list = [];
  }
  const list = photosVues.list.filter((c) => s.games.some((g) => g.id === c.id));
  if (!list.length) return null;
  const div = document.createElement('div');
  div.className = 'a-photos';
  div.append(...list.map(({ id, nom }) => {
    const b = document.createElement('button'), img = document.createElement('img');
    img.src = `media://vignette/${id}/${encodeURIComponent(nom)}`;
    img.alt = b.title = `Capture de ${nameOf(id)}`;
    b.append(img);
    b.onclick = () => openGalerie(id, nom);
    return b;
  }));
  return partie('Dernières captures', div, '', 'carte-a');
}
function lancerMusique() {
  const list = current.games.filter((g) => g.type === 'audio' && g.found);
  joues.clear();
  playMedia((current.config.hasard ? list[Math.floor(Math.random() * list.length)] : list[0]).id);
}
function rangee(...cartes) {
  const div = document.createElement('div'), list = cartes.filter(Boolean);
  div.className = 'a-rang';
  div.append(...list);
  return list.length ? [div] : [];
}
function drawAccueil(s, row) {
  const c = s.config, jeux = espaceVu() === 'jeux', reprendre = aReprendre(s), taches = c.aTaches ? tachesOuvertes(s) : [], afaire = c.aJeux ? jeuxAFaire(s) : [], parties = [];
  for (const g of essaisEnCours(s)) {
    const p = document.createElement('p');
    p.textContent = `Tu essaies une nouvelle version de ${g.name}. Tu la gardes ?`;
    const div = document.createElement('div');
    div.className = 'a-essai';
    div.append(p, bouton('Décider', () => ouvrirLabo(g.id)));
    parties.push(div);
  }
  if (!jeux || !s.games.some((g) => g.id === propose && g.found && dansEspace(g))) propose = null;
  const vedette = c.bandeau && (s.games.find((g) => g.id === propose) || reprendre[0] || s.games.find((g) => dansEspace(g) && g.found));
  const versAgenda = document.createElement('button');
  versAgenda.className = 'link';
  versAgenda.textContent = 'Agenda';
  versAgenda.onclick = () => ouvrirAgenda();
  rapideAccueil.maj();
  const aFaire = c.aTaches && (taches.length || !jeux) ? partie('À faire', [...taches.slice(0, 3).map(ligneAccueil), taches.length > 3 ? note(autres(taches.length - 3)) : '', rapideAccueil], versAgenda, 'carte-a a-taches') : null;
  const semaine = !c.aSemaine ? null : jeux ? carteSemaine(s.games.filter((g) => g.category === 'jeux'), 'Ta semaine de jeu', () => ouvrirCentre('stats')) : carteSemaine(projetsVus(), 'Ton travail cette semaine', () => ouvrirCentre('concentration')), cote = aFaire || (vedette ? semaine : null);
  if (vedette || cote) {
    const haut = document.createElement('div');
    haut.className = 'a-haut';
    haut.append(...[vedette && grandJeu(vedette, s), cote].filter(Boolean));
    parties.push(haut);
  }
  const suite = reprendre.filter((g) => g !== vedette).slice(0, 5), reste = s.games.filter((g) => dansEspace(g) && g !== vedette).slice(0, 5);
  if (suite.length) parties.push(partie('Récents', vignettes(suite, row)));
  else if (reste.length) parties.push(partie('Ta bibliothèque', vignettes(reste, row)));
  if (afaire.length) parties.push(partie('Jeux à faire', vignettes(afaire.slice(0, 5), row), autres(afaire.length - 5)));
  const n = s.games.filter((g) => g.type === 'audio' && g.found).length;
  const musique = jeux && c.aMusique && n && !nowPlaying ? partie('Ta musique', bouton(c.hasard ? 'Lancer au hasard' : 'Lancer ma musique', lancerMusique), `${n} morceau${n > 1 ? 'x' : ''}`, 'carte-a') : null;
  if (!jeux) parties.push(...rangee(c.aCours ? carteCours() : null, c.aMemos ? carteMemos() : null));
  parties.push(...rangee(cote === semaine ? null : semaine, jeux && c.aCaptures ? carteCaptures(s) : null, musique));
  const choisir = bouton('Choisir ce que je vois ici', () => { page = 'accueil'; openPerso(); }, 'link a-choisir');
  choisir.classList.remove('bouton');
  parties.push(choisir);
  return parties;
}
