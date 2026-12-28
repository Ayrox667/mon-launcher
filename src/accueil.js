// Page d'accueil : reprendre un jeu, voir ses tâches, choisir quoi faire, lancer sa musique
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

function bonjour(taches) {
  const div = document.createElement('div'), h = document.createElement('h2'), p = document.createElement('p'), d = new Date(), heure = d.getHours();
  const retard = taches.filter(({ t }) => t.date && t.date < auJour()).length, jour = taches.filter(({ t }) => t.date === auJour()).length;
  const date = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const reste = [retard && `${retard} tâche${retard > 1 ? 's' : ''} en retard`, jour && `${jour} tâche${jour > 1 ? 's' : ''} pour aujourd'hui`].filter(Boolean).join(', ');
  div.className = 'a-bonjour';
  h.textContent = heure < 5 || heure >= 18 ? 'Bonsoir' : 'Bonjour';
  p.textContent = `${date[0].toUpperCase()}${date.slice(1)}${reste ? `. ${reste}` : ''}.`;
  div.append(h, p);
  return div;
}
function boutonLancer(g) { // lance sans quitter l'accueil
  const b = document.createElement('button');
  b.className = 'a-lancer';
  b.textContent = g.category === 'jeux' ? 'Jouer' : 'Ouvrir';
  b.setAttribute('aria-label', `${b.textContent} : ${g.name}`);
  b.onclick = async () => {
    if (g.type === 'projet') return ouvrirProjet(g.id);
    if (isMedia(g)) { if (g.type === 'video') { tab = 'tout'; selected = g.id; } return playMedia(g.id); }
    const r = await launcher.play(g.id);
    if (r.media) playMedia(r.media);
    if (r.error) { problem = { id: g.id, ...r }; tab = 'tout'; selected = g.id; }
    render(await launcher.state());
  };
  return b;
}

function partie(titre, contenu, aCote) {
  const div = document.createElement('div'), tete = document.createElement('div'), h = document.createElement('h2');
  div.className = 'partie';
  tete.className = 'tete';
  h.textContent = titre;
  tete.append(h);
  if (aCote) { const s = document.createElement('span'); s.textContent = aCote; tete.append(s); }
  div.append(tete, ...[contenu].flat());
  return div;
}
function vignettes(list, row) {
  const ul = document.createElement('ul');
  ul.append(...list.map(row));
  return ul;
}
function bouton(texte, action) {
  const b = document.createElement('button');
  b.className = 'bouton';
  b.textContent = texte;
  b.onclick = action;
  return b;
}
function ligneAccueil({ p, t }) {
  const div = document.createElement('div'), box = document.createElement('input'), b = document.createElement('button'), projet = document.createElement('small'), date = document.createElement('time');
  div.className = 'a-tache';
  box.type = 'checkbox';
  box.setAttribute('aria-label', `Tâche faite : ${t.texte}`);
  box.onchange = () => launcher.projetTache(p.id, { id: t.id, fait: box.checked });
  projet.textContent = p.name;
  b.append(t.texte, projet);
  b.title = 'Ouvrir le projet';
  b.onclick = () => ouvrirProjet(p.id);
  if (t.date) { date.textContent = t.date < auJour() ? `en retard, ${pourLe(t.date)}` : quandTache(t.date); if (t.date <= auJour()) date.className = 'presse'; }
  div.append(box, b, date);
  return div;
}
function semaineDeJeu(s) {
  const jours = Array.from({ length: 7 }, (_, i) => { const d = lundi(0); d.setDate(d.getDate() + i); return cleJour(d); });
  return s.games.filter((g) => g.category === 'jeux').reduce((n, g) => n + jours.reduce((m, j) => m + (g.jours?.[j] || 0), 0), 0);
}
function lancerMusique() {
  const list = current.games.filter((g) => g.type === 'audio' && g.found);
  joues.clear();
  playMedia((current.config.hasard ? list[Math.floor(Math.random() * list.length)] : list[0]).id);
}
function drawAccueil(s, row) {
  const jeux = espaceVu() === 'jeux', reprendre = aReprendre(s), taches = tachesOuvertes(s), afaire = jeuxAFaire(s), semaine = jeux && semaineDeJeu(s), parties = [bonjour(taches)];
  for (const g of essaisEnCours(s)) {
    const p = document.createElement('p');
    p.textContent = `Tu essaies une nouvelle version de ${g.name}. Tu la gardes ?`;
    const div = document.createElement('div');
    div.className = 'a-essai';
    div.append(p, bouton('Décider', () => ouvrirLabo(g.id)));
    parties.push(div);
  }
  if (reprendre.length) parties.push(partie(jeux ? 'Continuer à jouer' : 'Reprendre', vignettes(reprendre, row), semaine ? `${duration(semaine)} de jeu cette semaine` : ''));
  else parties.push(partie('Ta bibliothèque', vignettes(s.games.filter(dansEspace).slice(0, 6), row)));
  if (taches.length) parties.push(partie('Tes tâches', taches.slice(0, 6).map(ligneAccueil), taches.length > 6 ? `et ${taches.length - 6} autre${taches.length > 7 ? 's' : ''}` : ''));
  if (afaire.length) parties.push(partie('Jeux à faire', vignettes(afaire.slice(0, 6), row), afaire.length > 6 ? `et ${afaire.length - 6} autre${afaire.length > 7 ? 's' : ''}` : ''));
  const musique = s.games.filter((g) => g.type === 'audio' && g.found).length;
  if (jeux && musique && !nowPlaying) parties.push(partie('Ta musique', bouton(s.config.hasard ? 'Lancer au hasard' : 'Lancer ma musique', lancerMusique), `${musique} morceau${musique > 1 ? 'x' : ''}`));
  return parties;
}
