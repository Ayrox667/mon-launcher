// La recherche rapide : jeux et applis, calculs, pages, tâches, pense-bêtes et internet
let games = [], memos = [], shown = [], at = 0, occupe = null;
const icons = new Map(); // vraies icônes des applis
async function loadIcons() {
  for (const g of shown.map((x) => x.g).filter((x) => x?.type === 'native' && !x.thumb && !icons.has(x.id))) { icons.set(g.id, null); const src = await launcher.icon(g.id); if (src) { icons.set(g.id, src); draw(); } }
}
const DESSINS = { calcul: 'M5 3h10v14H5zM8 6.500h4M8 10h.01M12 10h.01M8 13.500h.01M12 13.500h.01', page: 'M3 4h14v12H3zM8 4v12', tache: 'M3.500 3.500h13v13h-13zM6.500 10l2.500 2.500 4.500-5', memo: 'M3.500 3.500h13V12L12 16.500H3.500zM16.500 12H12v4.500', web: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM3 10h14M10 3c4.500 4.500 4.500 9.500 0 14M10 3c-4.500 4.500-4.500 9.500 0 14' };
const PAGES = [['accueil', 'Accueil', ''], ['tout', 'Bibliothèque', 'jeux applis'], ['projets', 'Projets', 'travail'], ['agenda', 'Agenda', 'calendrier'], ['cours', 'Cours', 'emploi du temps moyennes notes'], ['memos', 'Pense-bêtes', 'notes'], ['concentration', 'Concentration', 'minuteur'], ['fabrique', 'Créer un jeu', 'fabriquer'], ['creer', 'Centre IA', 'claude ia'], ['envies', 'Envies', 'liste'], ['stats', 'Statistiques', 'temps trophees'], ['reparer', 'Réparer', 'erreur bug marche plus version avant'], ['reglages', 'Réglages', 'themes options sauvegarde']];
const debutMot = (t, q) => plain(t).split(/[\s-]+/).some((m, i, l) => l.slice(i).join(' ').startsWith(q)); // le début d'un des mots
const dit = (texte) => { $('rows').replaceChildren(); $('none').textContent = texte; $('none').hidden = false; clearTimeout(occupe); occupe = setTimeout(() => launcher.rapideClose(), 1100); };
async function copier(texte) { await launcher.rapideFaire('copier', texte); dit(`Copié : ${texte}`); }
async function noter(t) {
  const id = localStorage.getItem('projetRapide') || '', r = await launcher.tacheRapide(id, t), p = games.find((g) => g.id === id && g.type === 'projet');
  dit(r.error || `C'est noté dans ${p?.name || 'Mes tâches'}${t.date ? `, pour ${jourEntier(t.date).toLowerCase()}` : ''}.`);
}
function rows() {
  const brut = $('q').value.trim(), query = plain(brut).replace(/\s+/g, ' '), score = (g) => { const n = plain(g.name); return n.startsWith(query) ? 0 : n.includes(` ${query}`) ? 1 : n.includes(query) ? 2 : 9; };
  const jeux = games.filter((g) => score(g) < 9).sort((a, b) => (query ? score(a) - score(b) : 0) || !!b.favori - !!a.favori || (b.last || 0) - (a.last || 0)).map((g) => ({ g, nom: g.name, dit: g.running ? 'En cours' : g.label, faire: () => launcher.rapidePlay(g.id) }));
  shown = jeux.slice(0, 7);
  if (query) {
    const r = calculer(brut) || convertir(brut), calcul = r ? [{ d: 'calcul', gros: true, nom: `= ${r.texte}`, dit: 'Copier', faire: () => copier(r.copie) }] : [];
    const pages = query.length < 2 ? [] : PAGES.filter(([, nom, mots]) => debutMot(nom, query) || (query.length > 2 && debutMot(mots, query))).map(([id, nom]) => ({ d: 'page', nom, dit: 'Ouvrir la page', faire: () => launcher.rapideFaire('page', id) }));
    const taches = query.length < 3 ? [] : games.filter((g) => g.type === 'projet').flatMap((p) => p.taches.filter((t) => !t.fait && plain(t.texte).includes(query)).map((t) => ({ d: 'tache', nom: t.texte, dit: p.name, faire: () => launcher.rapideFaire('page', `projet:${p.id}`) })));
    const notes = query.length < 3 ? [] : memos.filter((m) => plain(m.texte).includes(query)).map((m) => ({ d: 'memo', nom: m.texte.trim().split('\n').find((l) => plain(l).includes(query)) || m.texte.trim(), dit: 'Pense-bête', faire: () => launcher.rapideFaire('page', 'memos') }));
    const t = lireTache(brut), noterTache = { d: 'tache', nom: `Ajouter la tâche « ${t.texte} »`, dit: t.date ? `${jourEntier(t.date)}${t.repete ? `, ${REPETITIONS[t.repete]}` : ''}` : 'Sans date', faire: () => noter(t) }, web = { d: 'web', nom: `Chercher « ${brut} » sur internet`, dit: 'Google', faire: () => launcher.rapideFaire('web', brut) };
    const suite = query.length < 2 ? [] : r ? [web] : !t.texte ? [web] : t.date || /\s/.test(query) ? [noterTache, web] : [web, noterTache]; // avec une date ou plusieurs mots, c'est sûrement une tâche
    shown = [...calcul, ...jeux.slice(0, 4), ...pages.slice(0, 2), ...taches.slice(0, 2), ...notes.slice(0, 1)].slice(0, 7 - suite.length).concat(suite);
  }
  at = 0;
  draw();
  loadIcons();
}
function draw() {
  $('none').textContent = 'Rien ne correspond.';
  $('none').hidden = shown.length > 0;
  $('rows').replaceChildren(...shown.map((x, i) => {
    const li = document.createElement('li'), name = document.createElement('b'), label = document.createElement('span'), { g } = x, src = g && (g.thumb ? `media://image/${g.thumb}` : g.icone || icons.get(g.id));
    let art;
    if (g) {
      art = document.createElement(src ? 'img' : 'i');
      if (src) { art.src = src; art.alt = ''; } else { art.textContent = initials(g); art.style.background = tint(g); }
    } else {
      art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const trait = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      art.setAttribute('viewBox', '0 0 20 20');
      art.setAttribute('aria-hidden', 'true');
      trait.setAttribute('d', DESSINS[x.d]);
      art.append(trait);
    }
    li.className = x.gros ? 'gros' : '';
    name.textContent = name.title = x.nom;
    label.textContent = x.dit;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', i === at);
    li.onmousemove = () => { if (at !== i) { at = i; for (const [n, el] of [...$('rows').children].entries()) el.setAttribute('aria-selected', n === at); } };
    li.onclick = x.faire;
    li.append(art, name, label);
    return li;
  }));
}
function fill(s) {
  paint(s.config.couleur);
  games = s.games.filter((g) => g.found);
  memos = s.quotidien.memos;
  clearTimeout(occupe);
  occupe = null;
  $('q').value = '';
  rows();
  $('q').focus();
}
$('q').oninput = () => { clearTimeout(occupe); occupe = null; rows(); };
document.onkeydown = (e) => {
  if (e.key === 'Escape') launcher.rapideClose();
  else if (e.key === 'Enter') { if (!occupe && !e.repeat && !e.isComposing) shown[at]?.faire(); } else if (['ArrowDown', 'ArrowUp'].includes(e.key) && shown.length) {
    e.preventDefault();
    at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
    draw();
  }
};
launcher.onState(fill);
launcher.state().then(fill);
