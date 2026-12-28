// Mode console : tout en grand, à la manette ou au clavier. Il partage la liste et la sélection du launcher.
let enConsole = false, pisteCle = '';
const NOMS_ONGLETS = { tout: 'Tout', favoris: 'Favoris', recents: 'Récents', ...CATEGORIES };
const ongletsConsole = () => Object.keys(NOMS_ONGLETS).filter((k) => k === 'tout' || current.games.some((g) => dansEspace(g) && (k === 'favoris' ? g.favori : k === 'recents' ? g.last : g.category === k)));

function openConsole() {
  if (enConsole || !current.games.length || auTravail()) return;
  garderNotes();
  ouvert = labo = centre = null;
  tab = 'tout';
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  document.activeElement?.blur();
  $('search').value = '';
  enConsole = true;
  $('console').hidden = false;
  launcher.console(true);
  horloge();
  render();
}
function closeConsole() {
  enConsole = false;
  $('console').hidden = true;
  launcher.console(false);
}
function drawConsole() {
  if (!enConsole) return;
  const list = visible(current), game = current.games.find((g) => g.id === selected);
  if (list.length && !list.includes(game)) { selected = list[0].id; return render(); }
  $('c-nom').textContent = current.config.nom;
  $('c-onglets').replaceChildren(...ongletsConsole().map((k) => {
    const b = document.createElement('button');
    b.textContent = NOMS_ONGLETS[k];
    b.tabIndex = -1;
    b.setAttribute('aria-pressed', k === tab);
    b.onclick = () => { tab = k; render(); };
    return b;
  }));
  const cle = tab + list.map((g) => `${g.id}${g.thumb}${g.name}${g.favori}${icons.get(g.id) ? 1 : 0}`).join();
  if (cle !== pisteCle) { // les vignettes ne sont refaites que si la liste change
    pisteCle = cle;
    $('c-piste').replaceChildren(...list.map((g) => {
      const b = document.createElement('button');
      b.tabIndex = -1;
      b.dataset.jeu = g.id;
      b.setAttribute('aria-label', g.name);
      b.append(tileArt(g));
      if (g.favori) { const s = document.createElement('span'); s.textContent = '★'; b.append(s); }
      b.onclick = () => { if (selected === g.id) lancerConsole(); else { selected = g.id; problem = null; render(); } };
      return b;
    }));
  }
  const at = list.indexOf(game);
  for (const [i, b] of [...$('c-piste').children].entries()) b.setAttribute('aria-current', i === at);
  $('c-piste').style.setProperty('--at', Math.max(0, at));
  $('c-titre').textContent = game?.name || '';
  const issue = $('status').className === 'error';
  $('c-info').textContent = issue ? $('status').textContent : !game ? '' : game.running ? 'En cours' : !game.found ? 'Le fichier a disparu' : $('tagline').textContent;
  $('c-info').className = issue ? 'error' : '';
  setImg($('c-fond'), game?.image || current.config.fond || null);
  $('console').style.setProperty('--back', game ? tint(game) : 'transparent');
}
function lancerConsole() {
  const game = current.games.find((g) => g.id === selected);
  if (game?.type === 'video') closeConsole(); // la vidéo se regarde dans le launcher
  if (!$('play').disabled) $('play').click();
}
const ACTIONS = {
  gauche: () => bouger(-1), droite: () => bouger(1),
  haut: () => onglet(-1), bas: () => onglet(1), lb: () => onglet(-1), rb: () => onglet(1),
  a: lancerConsole, b: closeConsole, x: () => { if (selected) launcher.favori(selected); },
};
function bouger(d) {
  const list = visible(current), i = list.findIndex((g) => g.id === selected) + d;
  if (list[i]) { selected = list[i].id; problem = null; render(); }
}
function onglet(d) {
  const list = ongletsConsole(), i = list.indexOf(tab) + d;
  if (list[i]) { tab = list[i]; selected = visible(current)[0]?.id ?? selected; problem = null; render(); }
}
addEventListener('keydown', (e) => {
  if (!enConsole) return;
  const a = { ArrowLeft: 'gauche', ArrowRight: 'droite', ArrowUp: 'haut', ArrowDown: 'bas', Enter: 'a', Escape: 'b', KeyF: 'x' }[e.code];
  if (!a || (e.repeat && !['gauche', 'droite'].includes(a))) return;
  e.preventDefault();
  ACTIONS[a]();
});
$('mode-console').onclick = openConsole;
$('c-quitter').onclick = closeConsole;
$('c-lancer').onclick = lancerConsole;
$('c-favori').onclick = () => ACTIONS.x();
const horloge = () => { if (enConsole) $('c-heure').textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
setInterval(horloge, 5000);

// Manette : lue seulement si elle est branchée et que le launcher est devant
const BOUTONS = { 0: 'a', 1: 'b', 2: 'x', 4: 'lb', 5: 'rb', 9: 'start', 12: 'haut', 13: 'bas', 14: 'gauche', 15: 'droite' };
let tenus = new Map(), lecture = false, retour = true;
function lireManette() {
  const pad = [...navigator.getGamepads()].find(Boolean);
  if (!pad) { lecture = false; tenus.clear(); return; }
  if (!document.hasFocus()) { retour = true; return setTimeout(lireManette, 400); }
  const now = new Set(), t = performance.now(), [x = 0, y = 0] = pad.axes;
  for (const [i, a] of Object.entries(BOUTONS)) if (pad.buttons[i]?.pressed) now.add(a);
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) now.add(Math.abs(x) > Math.abs(y) ? (x < 0 ? 'gauche' : 'droite') : y < 0 ? 'haut' : 'bas');
  for (const a of now) {
    const next = tenus.get(a);
    if (next === undefined) {
      tenus.set(a, t + 380);
      if (!retour) appui(a, pad); // un bouton encore tenu en revenant d'un jeu ne compte pas
    } else if (t > next && ['gauche', 'droite'].includes(a)) { tenus.set(a, t + 130); appui(a, pad); }
  }
  for (const a of tenus.keys()) if (!now.has(a)) tenus.delete(a);
  retour = false;
  requestAnimationFrame(lireManette);
}
function appui(a, pad) {
  document.body.classList.toggle('playstation', /054c|dualsense|dualshock|playstation/i.test(pad.id));
  if (enConsole) ACTIONS[a]?.();
  else if (current.config.manette) openConsole();
}
addEventListener('gamepadconnected', () => { if (!lecture) { lecture = true; retour = !document.hasFocus(); lireManette(); } });
