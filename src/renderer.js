const CATEGORIES = { jeux: 'Jeux', applis: 'Applis', projets: 'Projets', documents: 'Documents', sites: 'Sites', medias: 'Médias', groupes: 'Groupes' };
const ordreDe = (espace) => (espace === 'travail' ? ['projets', 'documents', 'applis', 'sites', 'groupes', 'jeux', 'medias'] : Object.keys(CATEGORIES));
const nameOf = (id) => current.games.find((g) => g.id === id)?.name;
let current = { games: [] };
let selected = null;
let problem = null; // { id, error, install }

function duration(s) {
  if (s < 60) return s ? "moins d'une minute" : 'jamais';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

const isMedia = (g) => g?.type === 'audio' || g?.type === 'video';
function setImg(img, file, fallback) {
  const src = file ? `media://image/${file}` : fallback;
  img.hidden = !src;
  if (!src) img.removeAttribute('src');
  else if (img.getAttribute('src') !== src) img.src = src;
}
const icons = new Map(); // id -> vraie icône de l'appli, ou null
function iconOf(g) {
  if (g.icone) return g.icone;
  if (!['native', 'fichier', 'dossier'].includes(g.type) || !g.found) return null;
  if (!icons.has(g.id)) {
    icons.set(g.id, null);
    launcher.icon(g.id).then((src) => { if (src) { icons.set(g.id, src); render(); } });
  }
  return icons.get(g.id);
}
function tileArt(g) {
  const art = document.createElement('div'), icon = !g.thumb && iconOf(g);
  art.className = 'art';
  art.style.background = icon ? 'var(--tile)' : tint(g);
  if (g.thumb || icon) {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.className = icon ? 'icon' : '';
    img.src = icon || `media://image/${g.thumb}`;
    art.append(img);
  } else if (g.category === 'jeux') {
    [art.style.background] = paletteDe(g);
    art.append(imageAuto(g));
  } else {
    const i = document.createElement('i');
    i.textContent = initials(g);
    art.append(i);
  }
  return art;
}
function artGrand(g) { // la même image, en grande taille
  const art = tileArt(g), img = art.querySelector('img:not(.icon)');
  if (g.image && img) img.src = `media://image/${g.image}`;
  return art;
}
function artIcon(g) { // la même tuile, dessinée pour le bureau
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 256;
  x.fillStyle = tint(g);
  x.beginPath(); x.roundRect(12, 12, 232, 232, 52); x.fill();
  x.fillStyle = '#eceff1';
  x.font = '600 92px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(initials(g), 128, 134);
  return c.toDataURL('image/png');
}

// Onglets et recherche
let tab = 'tout';
const espaceVu = () => (enConsole ? 'jeux' : current.config.espace); // le mode console montre toujours les jeux
const dansEspace = (g) => g.ou === 'deux' || g.ou === espaceVu();
const STATUTS = { afaire: 'À faire', encours: 'En cours', termine: 'Terminé' };
let filtre = ''; // statut choisi à côté de la recherche
const statutDe = (g) => (g.category === 'jeux' && STATUTS[g.statut] ? g.statut : '');
const filtrable = () => !enConsole && ['tout', 'favoris', 'recents', 'jeux'].includes(tab); // ailleurs, il n'y a pas de jeu
const TRIS = {
  nom: (a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }),
  recent: (a, b) => (b.last || 0) - (a.last || 0),
  joue: (a, b) => b.seconds - a.seconds,
  note: (a, b) => (b.etoiles || 0) - (a.etoiles || 0),
};
function visible(s) {
  const query = plain($('search').value.trim()), order = ordreDe(espaceVu());
  const trouves = s.games.filter((g) => plain(g.name).includes(query)), ici = trouves.filter(dansEspace); // on cherche dans l'autre espace seulement si rien n'est trouvé ici
  if (tab === 'accueil' && !query) return aReprendre(s);
  let list = (query && !ici.length ? trouves : ici).filter((g) => (tab === 'favoris' ? g.favori : tab === 'recents' ? g.last : ['tout', 'accueil'].includes(tab) || g.category === tab));
  if (filtre && filtrable()) list = list.filter((g) => g.category === 'jeux' && statutDe(g) === (filtre === 'sans' ? '' : filtre));
  if (tab === 'recents') return list.sort(TRIS.recent).slice(0, 20);
  list.sort(TRIS[s.config.tri] || ((a, b) => order.indexOf(a.category) - order.indexOf(b.category)));
  if (s.config.favorisHaut) list = [...list.filter((g) => g.favori), ...list.filter((g) => !g.favori)];
  return list;
}
function drawTabs(s) {
  const count = (k) => (k === 'accueil' ? s.games.length : s.games.filter((g) => dansEspace(g) && (k === 'favoris' ? g.favori : k === 'recents' ? g.last : g.category === k)).length);
  if (tab !== 'tout' && !count(tab) && !(tab === 'projets' && s.config.espace === 'travail')) tab = 'tout';
  const avecStatut = s.games.some((g) => dansEspace(g) && statutDe(g));
  if (!avecStatut) filtre = '';
  $('filtre').hidden = !avecStatut || !filtrable();
  $('filtre').value = filtre;
  for (const b of document.querySelectorAll('#rail [data-tab]')) {
    const k = b.dataset.tab;
    b.setAttribute('aria-pressed', !ouvert && !labo && !centre && k === (['accueil', 'projets'].includes(tab) ? tab : 'tout'));
    b.hidden = k === 'projets' ? s.config.espace !== 'travail' && !count(k) : !s.games.length;
  }
  $('ai-home').setAttribute('aria-pressed', !!labo || (!!centre && !PAGES[centre]));
  for (const [b, k] of [['stats-ouvrir', 'stats'], ['envies-ouvrir', 'envies'], ['agenda-ouvrir', 'agenda'], ['co-ouvrir', 'concentration'], ['cours-ouvrir', 'cours'], ['memos-ouvrir', 'memos'], ['fabrique-ouvrir', 'fabrique']]) $(b).setAttribute('aria-pressed', centre === k);
  $('stats-ouvrir').hidden = !s.games.length;
  $('tabs').hidden = tab === 'projets';
  const focused = document.activeElement?.closest('#tabs button')?.dataset.tab;
  $('tabs').replaceChildren(...[['tout', 'Tout'], ...[['favoris', 'Favoris'], ['recents', 'Récents'], ...ordreDe(espaceVu()).map((k) => [k, CATEGORIES[k]])].filter(([k]) => count(k))].map(([k, title]) => {
    const b = document.createElement('button'), n = document.createElement('small');
    b.textContent = title;
    b.dataset.tab = k;
    b.setAttribute('aria-pressed', k === tab);
    n.textContent = k === 'tout' ? s.games.filter(dansEspace).length : count(k);
    if (!['recents', 'accueil'].includes(k)) b.append(n);
    b.onclick = () => { tab = k; render(); $('games').scrollTop = 0; };
    return b;
  }));
  if (focused) document.querySelector(`#tabs [data-tab="${focused}"]`)?.focus();
}
// Le menu de gauche quitte la page ouverte, quelle qu'elle soit
for (const b of document.querySelectorAll('#rail [data-tab]')) b.onclick = () => {
  garderNotes();
  ouvert = labo = centre = null;
  tab = b.dataset.tab;
  dejaClique = true;
  $('search').value = '';
  propose = null;
  render();
  $('games').scrollTop = 0;
};
function drawEntete(s, surAccueil) {
  const [titre, texte] = !s.games.length && !centre ? ['', ''] : ouvert || labo ? ['', ''] : centre === 'stats' ? ['Temps de jeu', ''] : centre === 'agenda' ? ['Agenda', ''] : centre === 'fiche' ? ['', ''] : centre === 'envies' ? ["Liste d'envies", ''] : centre === 'cours' ? ['Cours', ''] : centre === 'memos' ? ['Pense-bêtes', ''] : centre === 'concentration' ? ['Concentration', ''] : centre === 'fabrique' ? ['Créer un jeu', ''] : centre === 'reparer' ? ['Réparer', ''] : centre ? ['Centre IA', 'Tu écris ce que tu veux, Claude le fait.'] : surAccueil ? bonjour(s)
    : $('search').value.trim() ? ['Recherche', ''] : [tab === 'projets' ? 'Projets' : 'Bibliothèque', ''];
  $('titre').textContent = titre;
  $('sous-titre').textContent = texte;
  $('entete').className = surAccueil ? 'a-bonjour' : '';
  $('p-retour').hidden = !ouvert;
  $('l-retour').hidden = !labo;
}
$('filtre').onchange = () => { filtre = $('filtre').value; render(); $('games').scrollTop = 0; };
$('search').oninput = () => render();
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !e.repeat) { e.preventDefault(); launcher.rapide(); } });
$('search').onkeydown = (e) => {
  const [first] = visible(current);
  if (e.key === 'Enter' && first) { e.preventDefault(); selected = first.id; problem = null; render(); $('play').focus(); }
};

// Lecteur : la musique continue quand on change de page
const player = $('player');
let nowPlaying = null;
const joues = new Set(); // morceaux déjà passés, pour ne pas entendre deux fois le même au hasard
function playMedia(id) {
  const item = current.games.find((g) => g.id === id);
  joues.add(id);
  if (nowPlaying !== id) {
    nowPlaying = id;
    player.className = item.type;
    player.src = `media://file/${id}`;
  }
  player.play().catch(() => {});
  render();
}
function stopMedia() {
  joues.clear();
  nowPlaying = null;
  player.pause();
  player.removeAttribute('src');
  player.load();
}
function nextMedia() {
  const { hasard, boucle } = current.config, list = current.games.filter((g) => g.category === 'medias' && g.found);
  let next = list[list.findIndex((g) => g.id === nowPlaying) + 1];
  if (hasard) { // une vidéo ne s'invite pas au milieu de la musique
    const pareils = list.filter((g) => g.type === current.games.find((x) => x.id === nowPlaying)?.type);
    let reste = pareils.filter((g) => !joues.has(g.id));
    if (!reste.length && boucle) { // tout est passé : on recommence, sans rejouer tout de suite le même
      joues.clear();
      reste = pareils.filter((g) => g.id !== nowPlaying);
      if (!reste.length) reste = pareils;
    }
    next = reste[Math.floor(Math.random() * reste.length)];
  } else if (!next && boucle) [next] = list;
  const follow = selected === nowPlaying;
  if (!next) stopMedia();
  else {
    if (follow) selected = next.id;
    if (next.id === nowPlaying) player.currentTime = 0; // un seul morceau, en boucle
    playMedia(next.id);
  }
  render();
}
player.onplay = player.onpause = () => render();
player.onended = nextMedia;
player.onerror = () => {
  if (!nowPlaying) return;
  problem = { id: nowPlaying, error: 'Ce fichier ne peut pas être lu.' };
  stopMedia();
  render();
};

let dejaClique = false; // clic avant la fin du chargement : la page choisie s'affiche juste après
function render(s = current) {
  if (!s.config) return;
  current = s;
  if (s.error) problem = { id: s.errorId, error: s.error };
  if (!s.games.some((g) => g.id === selected && (dansEspace(g) || $('search').value.trim() || g.id === ouvert))) selected = (visible(s)[0] || s.games.find(dansEspace))?.id ?? null; // la première vignette
  const surAccueil = accueilVu(s), game = surAccueil ? undefined : s.games.find((g) => g.id === selected); // l'accueil ne met aucun jeu en avant
  document.body.classList.toggle('sur-accueil', surAccueil);
  const issue = problem && (problem.id === selected || !problem.id) ? problem : null;

  document.body.classList.toggle('vide', !s.games.length);
  document.body.classList.toggle('sans-choix', !game);
  document.title = $('library').textContent = s.config.nom;
  setImg($('logo'), s.config.logo || null, 'icon.png');
  document.body.classList.toggle('mac', s.mac);

  look(s.config);
  document.body.dataset.espace = s.config.espace;
  for (const b of document.querySelectorAll('[data-espace]')) if (b !== document.body) { b.setAttribute('aria-pressed', b.dataset.espace === s.config.espace); if (b.dataset.espace === 'jeux') { b.disabled = auTravail(); b.title = b.disabled ? 'Les jeux reviennent à la pause' : ''; } }
  const focused = document.activeElement?.dataset?.id, starred = document.activeElement?.dataset?.star, shown = (drawTabs(s), visible(s));
  const row = (g) => {
    const li = document.createElement('li'), b = document.createElement('button');
    const name = document.createElement('b'), label = document.createElement('span');
    name.textContent = g.name;
    label.textContent = g.running ? 'En cours' : !g.found && g.type === 'group' ? 'Groupe vide' : g.type === 'projet' ? faire(aFaireDe(g).length) : !g.found ? 'Fichier introuvable' : surAccueil && g.category === 'jeux' && g.seconds ? duration(g.seconds) : g.label;
    b.className = 'tile';
    b.dataset.id = g.id;
    b.setAttribute('aria-current', !surAccueil && g.id === selected);
    const art = tileArt(g), statut = statutDe(g);
    if (statut) {
      const badge = document.createElement('em');
      badge.textContent = STATUTS[statut];
      badge.dataset.statut = statut;
      art.append(badge);
    }
    b.append(art, name, label);
    b.classList.toggle('missing', !g.found);
    b.onclick = (e) => {
      if (surAccueil) { tab = 'tout'; quitteAccueil = { t: Date.now(), x: e.clientX, y: e.clientY }; }
      selected = g.id;
      problem = null;
      render();
      if (e.detail === 2 && !$('play').disabled) $('play').click();
    };
    const star = document.createElement('button');
    star.className = 'star';
    star.dataset.star = g.id;
    star.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3.4l2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.8L6.6 20l1.1-6-4.4-4.2 6-.9z"/></svg>';
    star.title = g.favori ? 'Enlever des favoris' : 'Ajouter aux favoris';
    star.setAttribute('aria-label', `${star.title} : ${g.name}`);
    star.setAttribute('aria-pressed', !!g.favori);
    star.onclick = () => launcher.favori(g.id);
    li.append(b, star);
    if (surAccueil && g.found && !g.running) li.append(boutonLancer(g));
    return li;
  };
  const scroll = $('games').scrollTop, ecrit = rapideAccueil.contains(document.activeElement) && document.activeElement;
  const ul = document.createElement('ul');
  ul.append(...shown.map(row));
  if (tab === 'accueil' && !$('search').value.trim()) $('games').replaceChildren(...drawAccueil(s, row));
  else $('games').replaceChildren(shown.length || !s.games.length ? ul : note($('search').value.trim() ? 'Rien ne correspond à ta recherche.' : filtre && filtrable() ? 'Aucun jeu avec ce statut ici.' : tab === 'projets' ? "Pas encore de projet. Clique sur Nouveau projet pour ranger un devoir, avec ses tâches et ses notes." : "Rien dans cet espace pour le moment. Clique sur Ajouter."));
  $('games').scrollTop = scroll;
  if (ecrit && rapideAccueil.isConnected) ecrit.focus({ preventScroll: true });
  if (focused || starred) document.querySelector(focused ? `#games [data-id="${focused}"]` : `#games [data-star="${starred}"]`)?.focus();

  if (document.activeElement !== $('name')) $('name').value = game ? game.name : 'Bienvenue';
  $('name').readOnly = !game;
  const group = game?.type === 'group', isGame = game?.category === 'jeux', projet = game?.type === 'projet', doc = ['fichier', 'dossier'].includes(game?.type);
  $('tagline').textContent = !game ? 'Ajoute tes jeux, tes applis et tes sites préférés pour tout lancer au même endroit.'
    : group ? `Lance ensemble : ${game.members.map(nameOf).join(', ') || 'rien pour le moment'}.`
    : projet ? resumeProjet(game) : doc ? game.label : game.texte && !isGame ? game.texte : isMedia(game) ? game.label : game.type === 'boutique' ? `${game.label}. Son temps de jeu est dans ${game.boutique}.` : isGame ? `${game.label}. Temps de jeu : ${duration(game.seconds)}.` : game.type === 'site' ? 'Site web' : 'Application';
  $('category-row').hidden = !game || group || projet || doc || !!game.inclus || ['site', 'boutique'].includes(game.type) || isMedia(game);
  if (game) $('ou').value = game.ou;
  $('statut-row').hidden = !isGame;
  $('statut').value = game ? statutDe(game) : '';
  $('image').textContent = game?.image ? "Changer l'image" : 'Mettre une image';
  $('no-image').hidden = !game?.image;
  const file = s.config.ambiance === 'image' ? s.config.fond : null, vedette = game || (surAccueil && (s.games.find((g) => g.id === propose) || aReprendre(s)[0]));
  setImg($('cover'), file);
  $('scene').style.setProperty('--back', !vedette ? 'var(--calm)' : vedette.category === 'jeux' ? paletteDe(vedette)[1] : tint(vedette));
  $('affiche').replaceChildren(...(game ? [artGrand(game)] : []));
  document.body.classList.toggle('plein', !!file);
  if (nowPlaying && !s.games.some((g) => g.id === nowPlaying)) stopMedia();
  const here = !!game && game.id === nowPlaying;
  player.hidden = !here;
  document.body.classList.toggle('watching', here && game.type === 'video');
  $('mini').hidden = !nowPlaying;
  $('mini-name').textContent = nameOf(nowPlaying) || '';
  for (const k of ['hasard', 'boucle']) $(`mini-${k}`).setAttribute('aria-pressed', s.config[k]);
  $('mini-pause').textContent = player.paused ? 'Reprendre' : 'Pause';
  if (game) $('category').value = game.category;
  $('status').className = issue ? 'error' : done && done === selected ? 'done' : '';
  $('status').textContent = issue ? issue.error : done && done === selected ? 'Le raccourci est sur ton bureau' : !game ? 'Ta bibliothèque est vide'
    : game.running ? 'En cours' : game.found ? (isGame ? 'Prêt à jouer' : 'Prêt') : group ? 'Ce groupe est vide' : game.type === 'dossier' ? 'Le dossier a disparu' : 'Le fichier a disparu';
  $('path').textContent = $('path').title = game?.inclus || game?.type === 'boutique' ? '' : game?.path || '';
  $('play').textContent = !game ? 'Ajouter' : game.running ? (isGame ? 'En jeu' : 'Ouvert') : isGame ? 'Jouer' : isMedia(game) ? (here && !player.paused ? 'Pause' : 'Lire') : group ? 'Tout lancer' : projet ? 'Ouvrir le projet' : 'Ouvrir';
  $('tout').hidden = !projet || !game.members.length;
  $('remove').textContent = projet ? 'Supprimer le projet' : 'Retirer du launcher';
  $('play').disabled = !!game && (game.running || !game.found);
  $('install').hidden = !issue?.install;
  $('edit').hidden = !group;
  $('fiche-ouvrir').hidden = !isGame;
  $('ai').hidden = !game?.found || game.running || !aModifier(game);
  $('ai').lastElementChild.textContent = game?.erreur ? "Corriger l'erreur" : "Modifier avec l'IA";
  $('undo').hidden = !game?.versions?.length || game.running;
  $('reparer-jeu').hidden = !game || !reparables(s).includes(game);
  $('folder').hidden = !game?.found || group || projet || !!game.inclus || ['site', 'boutique'].includes(game.type);
  $('remove').hidden = !game || game.running;
  $('more').hidden = $('shortcut').hidden = !game;
  $('chercher').hidden = $('add').hidden = !s.games.length;
  if (!s.games.length) $('tabs').hidden = true;
  drawEntete(s, surAccueil);
  $('captures').hidden = !game?.captures;
  $('captures').lastElementChild.textContent = `Captures (${game?.captures})`;
  drawPerso();
  drawConsole();
  drawProjet();
  drawLabo();
  drawCentre();
  drawMini();
  voirTrouve();
}

// Raccourcis sur le bureau
let done = null; // dernier élément dont le raccourci vient d'être créé
$('shortcut').onclick = async () => {
  $('menu').hidePopover();
  const game = current.games.find((g) => g.id === selected);
  const r = await launcher.shortcut(game.id, artIcon(game));
  problem = r.error ? { id: game.id, error: r.error } : null;
  done = r.error ? null : game.id;
  render();
  setTimeout(() => { done = null; render(); }, 5000);
};
// Fenêtre d'ajout
let apps = [];
let editing = null;
function show(step, title) {
  for (const s of ['menu', 'app', 'boutique', 'site', 'projet', 'group', 'paste', 'check', 'ferme', 'maj']) $(`step-${s}`).hidden = s !== step;
  $('dialog-title').textContent = title;
  $('dialog-error').textContent = '';
  if (!$('dialog').open) $('dialog').showModal();
}
async function finish(r) {
  if (r.error) { $('dialog-error').textContent = r.error; return; }
  if (!r.id) return;
  $('dialog').close();
  problem = null;
  if (cible) { await launcher.projetAjouter(cible, r.ids || r.id); return render(await launcher.state()); }
  selected = r.id;
  await montrer(await launcher.state(), r.id);
}
// Affiche un élément, en changeant d'espace s'il est dans l'autre
async function montrer(s, id) {
  const g = s.games.find((x) => x.id === id);
  filtre = ''; // sinon l'élément pourrait rester caché
  if (g && !['deux', s.config.espace].includes(g.ou)) { await launcher.espace(g.ou); s = await launcher.state(); selected = id; }
  if (id !== ouvert) ouvert = null;
  if (id !== labo) labo = null;
  centre = null;
  if (tab === 'accueil') tab = 'tout'; // un nouvel élément n'est pas encore sur l'accueil
  render(s);
}
let cible = null; // projet qui reçoit ce qu'on ajoute
function add(projet) {
  cible = typeof projet === 'string' ? projet : null;
  $('add-inclus').hidden = !current.masques || !!cible;
  $('add-projet').hidden = $('add-group').hidden = !!cible;
  $('add-biblio').hidden = !cible;
  show('menu', cible ? 'Ajouter au projet' : 'Ajouter');
}
$('dialog').addEventListener('close', () => { setTimeout(() => { if (!$('dialog').open) cible = null; }); });
for (const k of ['fichier', 'dossier']) $(`add-${k}`).onclick = async () => finish(await launcher.choose(k));
$('add-biblio').onclick = () => groupForm(projetDe(cible));
$('add-inclus').onclick = async () => finish(await launcher.remettre());
$('add').onclick = () => add();
$('cancel').onclick = () => $('dialog').close();
$('add-game').onclick = async () => finish(await launcher.choose('jeux'));
$('app-file').onclick = async () => finish(await launcher.choose('applis'));

function note(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}
function listApps() {
  const query = $('app-search').value.trim().toLowerCase();
  const rows = apps.filter((a) => a.name.toLowerCase().includes(query)).map((a) => {
    const b = document.createElement('button');
    b.textContent = a.name;
    b.onclick = async () => finish(await launcher.addApp(a.path));
    return b;
  });
  $('app-list').replaceChildren(...(rows.length ? rows : [note('Aucune appli trouvée.')]));
}
$('app-search').oninput = listApps;
$('add-app').onclick = async () => {
  $('app-search').value = '';
  $('app-list').replaceChildren(note('Recherche des applis...'));
  show('app', 'Ajouter une appli');
  $('app-search').focus();
  apps = await launcher.apps();
  listApps();
};
$('add-site').onclick = () => {
  $('step-site').reset();
  show('site', 'Ajouter un site web');
  $('site-url').focus();
};
$('step-site').onsubmit = async (e) => {
  e.preventDefault();
  finish(await launcher.addSite($('site-url').value, $('site-name').value));
};
function groupForm(group) {
  const projet = group?.type === 'projet';
  editing = group?.id ?? null;
  $('group-name-row').hidden = projet;
  $('group-ok').textContent = projet ? 'Ajouter au projet' : 'Enregistrer le groupe';
  $('group-name').value = group?.name ?? '';
  const rows = current.games.filter((g) => !['group', 'projet'].includes(g.type) && (group?.members.includes(g.id) ? !projet : dansEspace(g))).map((g) => {
    const label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox';
    box.value = g.id;
    box.checked = !!group?.members.includes(g.id);
    label.append(box, g.name);
    return label;
  });
  $('group-list').replaceChildren(...(rows.length ? rows : [note("Ajoute d'abord des jeux, des applis ou des sites.")]));
  show('group', projet ? 'Ajouter au projet' : group ? 'Modifier le groupe' : 'Créer un groupe');
  if (!projet) $('group-name').focus();
}
$('add-group').onclick = () => groupForm();
$('edit').onclick = () => groupForm(current.games.find((g) => g.id === selected));
$('step-group').onsubmit = async (e) => {
  e.preventDefault();
  const members = [...$('group-list').querySelectorAll('input:checked')].map((b) => b.value);
  if (cible) return members.length ? finish({ id: members[0], ids: members }) : finish({ error: 'Coche au moins un élément.' });
  finish(await launcher.saveGroup({ id: editing, name: $('group-name').value, members }));
};
$('add-media').onclick = async () => finish(await launcher.choose('medias'));
$('mini-pause').onclick = () => (player.paused ? player.play() : player.pause());
$('mini-next').onclick = nextMedia;
$('mini-hasard').onclick = () => { joues.clear(); joues.add(nowPlaying); set('hasard', !current.config.hasard); };
$('mini-boucle').onclick = () => set('boucle', !current.config.boucle);
$('mini-stop').onclick = () => { stopMedia(); render(); };

// Images et apparence
$('image').onclick = async () => {
  $('menu').hidePopover();
  const id = selected, r = await launcher.setImage(id);
  problem = r.error ? { id, error: r.error } : null;
  render();
};
$('no-image').onclick = () => { $('menu').hidePopover(); launcher.clearImage(selected); };
launcher.onUpdate((u) => {
  $('update-text').textContent = u.texte || (u.fait ? `Mise à jour réussie, version ${u.fait}` : `Version ${u.version} disponible`);
  $('download').textContent = u.nom ? 'Mettre à jour' : 'Télécharger';
  $('download').hidden = !!(u.fait || u.texte);
  $('update').hidden = false;
  const list = u.fait && u.depuis && !enConsole && !document.querySelector('dialog[open]') ? nouveautesDepuis(u.depuis) : [];
  if (list.length) { $('update').hidden = true; ouvrirNouveautes(list); }
});

// Modifier avec l'IA
let aiTarget = null; // id du jeu, ou « new » pour en créer un
const aModifier = (g) => g.code || g.category === 'jeux'; // sans son code, on propose autre chose
const aiArgs = () => [aiTarget, $('ai-file').value];
$('ai').onclick = () => askAi(selected);
async function askAi(id) {
  if (id === 'new') {
    choisirGenre('jeu');
    $('ai-request').value = '';
    ouvrirCentre('creer');
    $('ai-request').focus();
  } else if (await preparerIa(id)) ouvrirLabo(id);
}
// Remplit la fenêtre d'échange avec les fichiers du jeu. Rend faux si son code ne peut pas être lu
async function preparerIa(id) {
  aiTarget = id;
  if (!['new', 'launcher'].includes(id) && !current.games.find((g) => g.id === id)?.code) { show('ferme', `Modifier ${nameOf(id)}`); return false; }
  const { noms: files = [], reste = [], error } = id === 'new' ? {} : await launcher.aiFiles(id);
  if (error) { show('ferme', `Modifier ${nameOf(id)}`); $('dialog-error').textContent = error; return false; }
  $('ai-file').replaceChildren(...files.map((f) => new Option(f, f)));
  $('ai-file-row').hidden = files.length < 2;
  $('ai-send').hidden = id === 'new' || !files.length;
  $('ai-quoi').textContent = `${files.length > 1 ? 'Ajoute les fichiers' : 'Ajoute le fichier'} ${id === 'launcher' ? 'du launcher' : 'du jeu'} : glisse ce cadre dans la page de Claude.`;
  $('ai-drag').textContent = files.join(', ');
  $('ai-reste').hidden = !reste.length;
  $('ai-reste').textContent = `Ce jeu a ${files.length + reste.length} fichiers de code. Claude en accepte ${files.length} à la fois : les autres sont écrits dans la demande.`;
  $('ai-last').textContent = $('ai-send').hidden ? '2.' : '3.';
  document.querySelector('#step-paste details').open = false;
  return true;
}
$('ferme-code').onclick = async () => {
  const r = await launcher.choose('jeux');
  if (r.error) { $('dialog-error').textContent = r.error; return; }
  if (!r.id) return;
  current = await launcher.state();
  if (!current.games.find((g) => g.id === r.id)?.code) { $('dialog-error').textContent = "Ce fichier est aussi un programme fermé. Il faut le code : un fichier .html, .py, .js, .rb, .lua ou .love."; return; }
  selected = r.id;
  await montrer(current, r.id);
  askAi(r.id);
};
$('ferme-genre').onclick = async () => {
  const nom = nameOf(aiTarget);
  await askAi('new');
  $('ai-request').value = `Un jeu original dans le même genre que « ${nom} », avec d'autres personnages, d'autres décors et un autre nom.\n\nVoici comment on y joue : `;
};
$('ai-drag').ondragstart = (e) => { e.preventDefault(); launcher.aiDrag(aiTarget); };
$('ai-show').onclick = async () => { const r = await launcher.aiShow(aiTarget); if (r.error) $('dialog-error').textContent = r.error; };
$('ai-read').onclick = async () => review(await launcher.aiRead(...aiArgs()));
$('ai-drop').onclick = async () => review(await launcher.aiFilesIn(aiTarget));
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => e.preventDefault();
// Mettre à jour le launcher avec un fichier
$('maj').onclick = () => {
  $('perso').close();
  $('maj-text').textContent = `Tu as la version ${current.version}. Mets ici le fichier de la nouvelle version, sans l'ouvrir.`;
  $('maj-drop').hidden = false;
  $('maj-install').hidden = true;
  show('maj', 'Mettre à jour le launcher');
};
async function majCheck(reading) {
  $('dialog-error').textContent = '';
  const r = await reading;
  $('dialog-error').textContent = r.error || '';
  if (!r.version) return;
  $('maj-text').textContent = `Le launcher va passer à la version ${r.version}. Il se ferme, puis se rouvre tout seul. Tes jeux, tes documents et tes réglages sont gardés.`;
  $('maj-drop').hidden = true;
  $('maj-install').hidden = false;
}
$('download').onclick = async () => {
  show('maj', 'Mettre à jour le launcher');
  $('maj-text').textContent = 'Téléchargement...';
  $('maj-drop').hidden = $('maj-install').hidden = true;
  $('download').disabled = true;
  await majCheck(launcher.download());
  $('download').disabled = false;
  if ($('maj-install').hidden) $('maj-text').textContent = $('dialog-error').textContent ? "La nouvelle version n'a pas pu être préparée." : "La page de téléchargement s'est ouverte dans ton navigateur.";
};
launcher.onAvance((p) => { if ($('download').disabled) $('maj-text').textContent = `Téléchargement... ${p} %`; });
$('maj-drop').onclick = () => majCheck(launcher.majFile());
$('maj-drop').ondrop = (e) => { if (e.dataTransfer.files[0]) majCheck(launcher.majDrop(e.dataTransfer.files[0])); };
$('maj-install').onclick = async () => {
  const b = $('maj-install');
  b.disabled = true;
  b.textContent = 'Installation...';
  const r = await launcher.majInstall();
  if (r.ok) return;
  b.disabled = false;
  b.textContent = 'Installer et redémarrer';
  $('dialog-error').textContent = r.error;
};
$('ai-drop').ondragenter = () => $('ai-drop').classList.add('over');
$('ai-drop').ondragleave = () => $('ai-drop').classList.remove('over');
$('ai-drop').ondrop = async (e) => {
  e.preventDefault();
  $('ai-drop').classList.remove('over');
  review(await launcher.aiDrop(aiTarget, [...e.dataTransfer.files]));
};
function review(r) {
  if (r.error) { $('dialog-error').textContent = r.error; return; }
  if (!r.files) return;
  const fresh = aiTarget === 'new', chez = aiTarget === 'launcher';
  show('check', fresh ? (genreIa === 'appli' ? 'Ton appli est prête' : 'Ton jeu est prêt') : 'Vérifie avant de mettre à jour');
  $('ai-title-row').hidden = !fresh;
  $('ai-title').value = '';
  $('ai-nouveaute-row').hidden = !chez;
  $('ai-nouveaute').checked = false;
  if (chez) $('ai-nouveaute-texte').textContent = `La version s'appellera ${r.prochaine}. Sinon, GitHub ajoute 1 au dernier chiffre.`;
  $('ai-apply').textContent = fresh ? (genreIa === 'appli' ? 'Ajouter à mes applis' : 'Ajouter à mes jeux') : chez ? 'Ranger dans mon dossier' : 'Mettre à l\'essai';
  $('ai-size').textContent = fresh ? `Rangé dans Documents, dossier « ${genreIa === 'appli' ? 'Mes applis' : 'Mes jeux'} ».` : chez ? 'Chaque fichier va à sa place dans le dossier du launcher. Les anciens sont gardés, tu pourras revenir en arrière.' : "Tu pourras l'essayer, puis la garder ou la jeter. L'ancienne version est conservée.";
  $('ai-changes').replaceChildren(...r.files.map((f) => {
    const li = document.createElement('li');
    li.textContent = `${f.name} : ${!f.replaces ? 'nouveau fichier' : f.after ? `passe de ${f.before} à ${f.after} lignes` : 'remplacé'}`;
    return li;
  }));
  $('ai-code').textContent = r.code;
  $('ai-code').hidden = !r.code;
  $('ai-code').scrollTop = 0;
  if (r.files.some((f) => f.before && f.after < f.before / 2)) $('dialog-error').textContent = 'Attention : le nouveau fichier est bien plus court. Il est peut-être incomplet.';
  if (r.alerte) $('dialog-error').textContent = r.alerte;
}
$('ai-apply').onclick = async () => {
  const id = aiTarget, r = await launcher.aiApply(id, $('ai-title').value, id === 'launcher' ? $('ai-nouveaute').checked : genreIa);
  if (id === 'launcher' && !r.error) { $('i-demande').value = ''; return ouvrirCentre('launcher'); }
  if (id !== 'new' && !r.error) { retourCentre ||= !!centre; ouvert = centre = null; labo = id; ideesLabo(current.games.find((g) => g.id === id)); $('l-info').textContent = ''; }
  finish(r);
};
$('undo').onclick = async () => {
  $('menu').hidePopover();
  const id = selected, r = await launcher.aiUndo(id);
  problem = r.error ? { id, error: r.error } : null;
  render(await launcher.state());
  if (!r.error) $('status').textContent = 'Ancienne version remise';
};

$('category').onchange = () => launcher.move(selected, $('category').value);
$('play').onclick = async () => {
  if (!selected) return add();
  const id = selected;
  if (projetDe(id)) return ouvrirProjet(id);
  if (id === nowPlaying) return player.paused ? player.play() : player.pause();
  problem = null;
  $('play').disabled = true;
  const r = await launcher.play(id);
  if (r.media) playMedia(r.media);
  if (r.error) problem = { id, ...r };
  render(await launcher.state());
};
$('statut').onchange = () => launcher.statut(selected, $('statut').value);
$('name').onkeydown = (e) => { if (e.key === 'Enter') $('name').blur(); };
$('name').onfocus = () => { $('name').dataset.id = selected || ''; };
$('name').onblur = () => {
  const id = $('name').dataset.id;
  if (id) launcher.rename(id, $('name').value);
};
$('install').onclick = () => launcher.install(problem.install);
$('folder').onclick = () => { $('menu').hidePopover(); launcher.folder(selected); };
$('remove').onclick = () => {
  if (projetDe(selected) && $('remove').textContent !== 'Clique encore pour confirmer') { $('remove').textContent = 'Clique encore pour confirmer'; return; } // ses tâches et ses notes partent avec lui
  $('menu').hidePopover(); problem = null; launcher.remove(selected); };
$('min').onclick = () => launcher.minimize();
$('close').onclick = () => launcher.close();
launcher.onState((s) => {
  if (s.select) { selected = s.select; tab = 'tout'; $('search').value = ''; }
  if (s.error && !s.select && tab === 'accueil') { tab = 'tout'; if (s.errorId) selected = s.errorId; } // l'accueil n'a pas de place pour l'erreur
  if (s.select && !enConsole) montrer(s, s.select); else render(s);
  if (s.error && s.install) { problem.install = s.install; render(); }
  if (s.media) playMedia(s.media);
  if (s.fabrique) recuFabrique(s.fabrique);
  const menu = s.ouvrir && document.querySelector(`#rail [data-tab="${s.ouvrir}"]`);
  if (menu) menu.click();
  else if (s.ouvrir?.startsWith('projet:')) ouvrirProjet(s.ouvrir.slice(7));
  else if (s.ouvrir === 'reglages') openPerso();
  else if (s.ouvrir === 'agenda') ouvrirAgenda();
  else if (s.ouvrir === 'reparer') ouvrirReparer(repVue);
  else if (s.ouvrir) ouvrirCentre(s.ouvrir);
});
