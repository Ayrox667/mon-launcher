// Tâche rapide, agenda et concentration
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const majuscule = (t) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
const jourEntier = (cle) => majuscule(new Date(`${cle}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
const QUAND = new RegExp(`(?:^|\\s)((?:pour|avant|d'ici|le|a rendre)\\s+)*(aujourd'?hui|ce soir|apres[- ]demain|demain|(${SEMAINE.join('|')})(?: prochain)?|(\\d{1,2})(?:er)? (${MOIS.join('|')})(?: (\\d{4}))?|dans (\\d{1,2}) (jours?|semaines?)|(?:le|pour|avant) (\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?)(?=$|[\\s.,!])`);
// « Exercices de maths pour vendredi » -> le texte sans la date, et la date
function lireDate(brut, now = new Date()) {
  const texte = brut.normalize('NFC').replace(/’/g, "'"), m = QUAND.exec(plain(texte));
  const rien = { texte: texte.trim(), date: null };
  if (!m) return rien;
  const [tout, , mot, semaine, j, mois, an, n, unite, jj, mm, aa] = m, d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const fixe = (jour, m0, annee) => { // sans année : la prochaine fois que ce jour arrive
    const r = new Date(annee || d.getFullYear(), m0, jour, 12);
    if (!annee && r < d) r.setFullYear(r.getFullYear() + 1);
    return r.getDate() === jour && r.getMonth() === m0 ? r : null;
  };
  let r = d;
  if (semaine) d.setDate(d.getDate() + ((SEMAINE.indexOf(semaine) - d.getDay() + 7) % 7 || 7));
  else if (mois) r = fixe(Number(j), MOIS.indexOf(mois), Number(an));
  else if (jj) r = fixe(Number(jj), Number(mm) - 1, Number(aa));
  else if (n) d.setDate(d.getDate() + n * (unite.startsWith('s') ? 7 : 1));
  else if (mot.startsWith('apres')) d.setDate(d.getDate() + 2);
  else if (mot === 'demain') d.setDate(d.getDate() + 1);
  if (!r) return rien;
  return { texte: `${texte.slice(0, m.index)} ${texte.slice(m.index + tout.length)}`.replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim(), date: cleJour(r) };
}

// « Sortir le chien tous les jours » -> la tâche, sa première date, et chaque combien elle revient
const REPETITIONS = { jour: 'chaque jour', ecole: 'du lundi au vendredi', semaine: 'chaque semaine', mois: 'chaque mois' };
const CHAQUE = new RegExp(`(?:^|\\s)(?:tou(?:s|tes) les|chaque) (?:(jours? d'ecole)|(jours?|matins?|soirs?)|(semaines?)|(mois)|(${SEMAINE.join('|')})s?)(?=$|[\\s.,!])`);
function lireRepete(brut, now = new Date()) {
  const texte = brut.normalize('NFC').replace(/’/g, "'"), m = CHAQUE.exec(plain(texte));
  if (!m) return { texte: brut.trim(), date: null, repete: null };
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (m[5]) d.setDate(d.getDate() + ((SEMAINE.indexOf(m[5]) - d.getDay() + 7) % 7));
  if (m[1]) while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  const moment = /^(matin|soir)/.exec(m[2] || '');
  return { texte: `${texte.slice(0, m.index)}${moment ? ` le ${moment[0]}` : ''} ${texte.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim(), date: cleJour(d), repete: m[1] ? 'ecole' : m[2] ? 'jour' : m[4] ? 'mois' : 'semaine' };
}
function lireTache(brut, now) {
  const r = lireRepete(brut, now), d = lireDate(r.texte, now);
  return { texte: d.texte, date: d.date || r.date, repete: r.repete };
}

// Un même petit formulaire, gardé d'un affichage à l'autre pour ne pas perdre ce qu'on écrit
const projetsVus = () => current.games.filter((g) => g.type === 'projet').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const nomTaches = 'Mes tâches';
function formulaireTache(jourChoisi) {
  const form = document.createElement('form'), input = document.createElement('input'), bas = document.createElement('div'), quand = document.createElement('span'), choix = document.createElement('select'), ok = document.createElement('button');
  form.className = 'rapide';
  input.maxLength = 200;
  input.placeholder = jourChoisi ? 'Nouvelle tâche ce jour-là' : 'Maths pour vendredi';
  input.setAttribute('aria-label', 'Nouvelle tâche');
  choix.setAttribute('aria-label', 'Dans quel projet');
  ok.textContent = 'Ajouter';
  ok.className = 'bouton';
  bas.append(quand, choix, ok);
  form.append(input, bas);
  const lire = () => { const r = lireTache(input.value), choisi = jourChoisi?.(); return { texte: r.texte, repete: r.repete, date: r.repete ? r.date : r.date || choisi || null }; };
  form.maj = () => {
    const list = projetsVus(), garde = choix.value || localStorage.getItem('projetRapide') || '', perso = list.find((p) => p.name === nomTaches);
    choix.replaceChildren(...(perso ? [] : [new Option(nomTaches, '')]), ...list.map((p) => new Option(p.name, p.id)));
    choix.value = list.some((p) => p.id === garde) ? garde : perso?.id || '';
    const { date, repete } = lire();
    quand.textContent = date ? `${jourEntier(date)}${repete ? `, puis ${REPETITIONS[repete]}` : ''}` : 'Sans date';
    quand.className = date ? 'date' : '';
    form.classList.toggle('ecrit', !!input.value.trim());
  };
  input.oninput = form.maj;
  choix.onchange = () => { localStorage.setItem('projetRapide', choix.value); input.focus(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const t = lire();
    if (!t.texte) return input.focus();
    input.value = '';
    form.maj();
    const r = await launcher.tacheRapide(choix.value, t);
    if (r.error) quand.textContent = r.error;
    input.focus();
  };
  return form;
}
const rapideAccueil = formulaireTache();

// Agenda
let moisVu = null, jourVu = null; // le mois affiché et le jour choisi
const rapideAgenda = formulaireTache(() => jourVu);
const tachesDates = () => current.games.filter((g) => g.type === 'projet').flatMap((p) => p.taches.filter((t) => t.date).map((t) => ({ p, t }))).sort((a, b) => a.t.fait - b.t.fait || a.t.cree - b.t.cree);
function ouvrirAgenda(jour = auJour()) {
  jourVu = jour;
  moisVu = new Date(`${jour.slice(0, 7)}-01T12:00`);
  ouvrirCentre('agenda');
}
function ligneAgenda({ p, t }) { // comme sur l'accueil, avec sa date à changer
  const div = ligneAccueil({ p, t }), date = document.createElement('input');
  div.querySelector('input').checked = t.fait;
  div.classList.toggle('fait', t.fait);
  date.type = 'date';
  date.value = t.date || '';
  date.title = 'Changer la date';
  date.setAttribute('aria-label', `Date de la tâche : ${t.texte}`);
  date.onchange = () => launcher.projetTache(p.id, { id: t.id, date: date.value });
  const rep = document.createElement('select');
  rep.append(new Option('Une seule fois', ''), ...Object.entries(REPETITIONS).map(([k, nom]) => new Option(majuscule(nom), k)));
  rep.value = t.repete || '';
  rep.disabled = t.fait;
  rep.title = 'Répéter';
  rep.setAttribute('aria-label', `Répéter la tâche : ${t.texte}`);
  rep.onchange = () => launcher.projetTache(p.id, { id: t.id, repete: rep.value });
  const quand = document.createElement('span');
  quand.className = 'a-quand';
  quand.append(date, rep);
  div.querySelector('time').replaceWith(quand);
  div.querySelector('small').textContent = p.name;
  return div;
}
function drawAgenda() {
  if (!moisVu) { jourVu = auJour(); moisVu = new Date(`${jourVu.slice(0, 7)}-01T12:00`); }
  const toutes = tachesDates(), par = new Map(), debut = new Date(moisVu);
  for (const x of toutes) par.set(x.t.date, [...(par.get(x.t.date) || []), x]);
  $('ag-mois').textContent = majuscule(moisVu.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
  debut.setDate(1 - ((moisVu.getDay() + 6) % 7));
  const semaines = Math.ceil(((moisVu.getDay() + 6) % 7 + new Date(moisVu.getFullYear(), moisVu.getMonth() + 1, 0).getDate()) / 7);
  const focus = document.activeElement?.dataset?.jour, ecrit = document.activeElement?.closest('.rapide') && document.activeElement;
  $('ag-jours').style.gridTemplateRows = `repeat(${semaines}, minmax(0, 1fr))`;
  $('ag-jours').replaceChildren(...Array.from({ length: semaines * 7 }, (_, i) => {
    const d = new Date(debut);
    d.setDate(d.getDate() + i);
    const cle = cleJour(d), list = par.get(cle) || [], b = document.createElement('button'), n = document.createElement('b');
    b.dataset.jour = cle;
    b.className = `${d.getMonth() === moisVu.getMonth() ? '' : 'autre'} ${cle === auJour() ? 'auj' : ''}`;
    b.setAttribute('aria-pressed', cle === jourVu);
    b.setAttribute('aria-label', `${jourEntier(cle)}${list.length ? `, ${list.length} tâche${list.length > 1 ? 's' : ''}` : ''}`);
    n.textContent = d.getDate();
    b.append(n, ...list.slice(0, list.length > 3 ? 2 : 3).map(({ p, t }) => {
      const s = document.createElement('span');
      s.textContent = t.texte;
      s.title = `${t.texte}, ${p.name}`;
      s.className = t.fait ? 'fait' : cle < auJour() ? 'retard' : '';
      s.style.setProperty('--c', paletteDe(p)[2]);
      s.draggable = true;
      s.ondragstart = (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ p: p.id, t: t.id })); e.dataTransfer.effectAllowed = 'move'; };
      return s;
    }));
    if (list.length > 3) { const s = document.createElement('small'); s.textContent = `et ${list.length - 2} autres`; b.append(s); }
    b.onclick = () => { jourVu = cle; drawAgenda(); };
    b.ondblclick = () => rapideAgenda.querySelector('input').focus();
    b.ondragenter = () => b.classList.add('vise');
    b.ondragleave = (e) => { if (!b.contains(e.relatedTarget)) b.classList.remove('vise'); };
    b.ondrop = (e) => {
      b.classList.remove('vise');
      let x;
      try { x = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; } // autre chose qu'une tâche
      jourVu = cle;
      launcher.projetTache(x.p, { id: x.t, date: cle });
    };
    return b;
  }));
  $('ag-titre').textContent = jourVu === auJour() ? "Aujourd'hui" : jourEntier(jourVu);
  const duJour = par.get(jourVu) || [], retard = toutes.filter(({ t }) => !t.fait && t.date < auJour() && t.date !== jourVu), sans = tachesOuvertes(current).filter(({ t }) => !t.date);
  $('ag-liste').replaceChildren(...(duJour.length ? duJour.map(ligneAgenda) : [note('Rien de prévu ce jour-là.')]));
  if (!$('ag-rapide').contains(rapideAgenda)) $('ag-rapide').append(rapideAgenda);
  rapideAgenda.maj();
  for (const [k, list] of [['retard', retard], ['sans', sans]]) {
    $(`ag-${k}`).hidden = !list.length;
    $(`ag-${k}-liste`).replaceChildren(...list.map(ligneAgenda));
  }
  if (focus) document.querySelector(`[data-jour="${focus}"]`)?.focus();
  else if (ecrit) ecrit.focus();
}
const changerMois = (n) => { moisVu = new Date(moisVu.getFullYear(), moisVu.getMonth() + n, 1, 12); drawAgenda(); };
$('ag-avant').onclick = () => changerMois(-1);
$('ag-apres').onclick = () => changerMois(1);
$('ag-auj').onclick = () => ouvrirAgenda();
$('agenda-ouvrir').onclick = () => ouvrirAgenda();
$('ag-jours').onkeydown = (e) => {
  const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!pas) return;
  e.preventDefault();
  const d = new Date(`${jourVu}T12:00`);
  d.setDate(d.getDate() + pas);
  jourVu = cleJour(d);
  moisVu = new Date(d.getFullYear(), d.getMonth(), 1, 12);
  drawAgenda();
  document.querySelector(`[data-jour="${jourVu}"]`)?.focus();
};

// Concentration : le minuteur est tenu par la partie système, ici on l'affiche
let minutesVues = 25;
const auTravail = () => current.concentration?.etape === 'travail';
const restant = () => { const s = Math.max(0, Math.ceil((current.concentration.fin - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function tic() {
  const c = current.concentration;
  if (!c) return;
  $('co-temps').textContent = $('co-mini-temps').textContent = restant();
  $('co-barre').style.width = `${Math.min(100, ((Date.now() - c.debut) / (c.fin - c.debut)) * 100)}%`;
}
setInterval(tic, 500);
function drawMini() { // toujours visible dans le menu de gauche
  const c = current.concentration;
  $('co-mini').hidden = !c;
  if (!c) return;
  $('co-mini-nom').textContent = c.etape === 'pause' ? 'Pause' : 'Concentration';
  tic();
}
function drawConcentration() {
  const c = current.concentration, projets = projetsVus(), garde = $('co-projet').value, p = c && projetDe(c.projet);
  $('co-choix').hidden = !!c;
  $('co-cours').hidden = !c;
  $('co-projet').replaceChildren(new Option('Aucun', ''), ...projets.map((x) => new Option(x.name, x.id)));
  $('co-projet').value = projets.some((x) => x.id === garde) ? garde : '';
  $('co-tout-ligne').hidden = !projetDe($('co-projet').value)?.members.length;
  for (const b of document.querySelectorAll('[data-minutes]')) b.setAttribute('aria-pressed', Number(b.dataset.minutes) === minutesVues);
  if (c) {
    $('co-titre').textContent = c.etape === 'pause' ? 'Pause' : p ? p.name : 'Au travail';
    $('co-texte').textContent = c.etape === 'pause' ? 'Bien joué. Lève-toi un peu, tes jeux sont débloqués.' : 'Tes jeux sont bloqués jusqu\'à la pause.';
    $('co-stop').textContent = c.etape === 'pause' ? 'Finir la pause' : 'Arrêter';
    $('co-encore').hidden = c.etape !== 'pause';
    const taches = p ? aFaireDe(p) : [];
    $('co-taches').hidden = !taches.length;
    $('co-taches-liste').replaceChildren(...taches.slice(0, 6).map((t) => ligneAccueil({ p, t })));
    tic();
  }
  const carte = carteSemaine(projets, 'Ton travail cette semaine');
  $('co-semaine').replaceChildren(...(carte ? [carte] : []));
}
for (const b of document.querySelectorAll('[data-minutes]')) b.onclick = () => { minutesVues = Number(b.dataset.minutes); drawConcentration(); };
$('co-projet').onchange = drawConcentration;
async function concentrer(projet, minutes, tout) {
  tab = 'accueil';
  const r = await launcher.concentrer(projet, minutes);
  if (!r.error && tout) await launcher.play(projet);
}
$('co-choix').onsubmit = (e) => { e.preventDefault(); concentrer($('co-projet').value, minutesVues, !$('co-tout-ligne').hidden && $('co-tout').checked); };
$('co-encore').onclick = () => concentrer(current.concentration.projet, current.concentration.minutes);
$('co-stop').onclick = () => launcher.concentrerStop();
$('co-mini').onclick = $('co-ouvrir').onclick = () => ouvrirCentre('concentration');
