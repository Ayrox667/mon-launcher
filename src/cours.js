// Emploi du temps, moyennes et pense-bêtes
const JOURS_COURS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const TEINTES = ['#2f6f9f', '#a5532a', '#3b7a4b', '#7b4fa3', '#a23b5e', '#7a6a1f', '#2c7a78', '#5a5fa8', '#8a4b3c', '#56702f'];
const noeud = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const minutesDe = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const heureDe = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const heureLue = (h) => `${Number(h.slice(0, 2))} h${h.slice(3) === '00' ? '' : ` ${h.slice(3)}`}`;
const matieresVues = () => [...new Set([...current.quotidien.matieres.map((m) => m.nom), ...current.quotidien.cours.map((c) => c.matiere)])].sort((a, b) => a.localeCompare(b, 'fr'));
const teinteDe = (nom) => TEINTES[[...plain(nom.trim())].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % TEINTES.length];
const jourSemaine = (d) => d.getDay() || 7;
// Semaine A ou B : on compte les lundis depuis toujours
const numeroSemaine = (d) => { const l = new Date(d.getFullYear(), d.getMonth(), d.getDate() - jourSemaine(d) + 1, 12); return Math.round(l.getTime() / 6048e5); };
const semaineAB = (d = new Date()) => ((numeroSemaine(d) + current.quotidien.parite) % 2 ? 'B' : 'A');
const coursDu = (d) => current.quotidien.cours.filter((c) => c.jour === jourSemaine(d) && (!c.semaine || c.semaine === semaineAB(d))).sort((a, b) => a.debut.localeCompare(b.debut));
let coursVue = 'temps';

async function garder(quoi, x) {
  const r = await launcher.quotidien(quoi, x);
  $('q-info').textContent = r.error || '';
  return r;
}
function drawCours() {
  for (const b of document.querySelectorAll('[data-cours]')) b.setAttribute('aria-pressed', b.dataset.cours === coursVue);
  $('q-temps').hidden = coursVue !== 'temps';
  $('q-moyennes').hidden = coursVue !== 'moyennes';
  $('q-matieres').replaceChildren(...matieresVues().map((m) => new Option(m)));
  if (coursVue === 'temps') drawTemps(); else drawMoyennes();
}
for (const b of document.querySelectorAll('[data-cours]')) b.onclick = () => { coursVue = b.dataset.cours; $('q-info').textContent = ''; drawCours(); };

// Emploi du temps
function drawTemps() {
  const { cours } = current.quotidien, now = new Date(), nb = cours.some((c) => c.jour === 7) ? 7 : cours.some((c) => c.jour === 6) ? 6 : 5, ab = cours.some((c) => c.semaine), lettre = semaineAB();
  const debut = Math.min(480, ...cours.map((c) => Math.floor(minutesDe(c.debut) / 60) * 60)), fin = Math.max(1080, ...cours.map((c) => Math.ceil(minutesDe(c.fin) / 60) * 60)), part = (m) => `${((m - debut) / (fin - debut)) * 100}%`;
  $('q-ab').hidden = !ab;
  for (const b of document.querySelectorAll('[data-ab]')) b.setAttribute('aria-pressed', b.dataset.ab === lettre);
  const garde = document.activeElement?.dataset?.leCours;
  const heures = noeud('div', { className: 'q-heures' }, ...Array.from({ length: (fin - debut) / 60 }, (_, i) => { const s = noeud('span', { textContent: `${debut / 60 + i} h` }); s.style.top = part(debut + i * 60); return s; }));
  const jours = Array.from({ length: nb }, (_, i) => {
    const j = i + 1, col = noeud('div', { className: `q-jour${j === jourSemaine(now) ? ' auj' : ''}` });
    col.style.setProperty('--lignes', (fin - debut) / 60);
    col.title = 'Clique pour ajouter un cours';
    col.onclick = (e) => { // l'heure cliquée, à la demi-heure
      if (e.target !== col) return;
      const m = debut + Math.floor((e.offsetY / col.clientHeight) * (fin - debut) / 30) * 30;
      ouvrirCours({ jour: j, debut: heureDe(m), fin: heureDe(Math.min(m + 60, 1439)) });
    };
    const list = cours.filter((c) => c.jour === j).sort((a, b) => a.debut.localeCompare(b.debut)), places = [];
    for (const c of list) { // deux cours en même temps sont côte à côte
      let k = places.findIndex((f) => f <= c.debut);
      if (k < 0) k = places.length;
      places[k] = c.fin;
      const b = noeud('button', { className: `q-cours${c.semaine && c.semaine !== lettre ? ' autre' : ''}` }, noeud('b', { textContent: c.matiere }), noeud('span', { textContent: [`${heureLue(c.debut)} à ${heureLue(c.fin)}`, c.salle].filter(Boolean).join(', ') }), ...(c.semaine ? [noeud('i', { textContent: c.semaine, title: `Semaine ${c.semaine}` })] : []));
      const croise = (x) => x !== c && x.debut < c.fin && x.fin > c.debut, n = list.some(croise) ? Math.max(2, k + 1) : 1;
      b.style.cssText = `top:${part(minutesDe(c.debut))};height:calc(${((minutesDe(c.fin) - minutesDe(c.debut)) / (fin - debut)) * 100}% - 3px);left:${(k / n) * 100}%;width:calc(${100 / n}% - 3px);background:${teinteDe(c.matiere)}`;
      b.title = `${c.matiere}, ${heureLue(c.debut)} à ${heureLue(c.fin)}`;
      b.dataset.leCours = c.id;
      b.onclick = () => ouvrirCours(c);
      col.append(b);
    }
    const m = now.getHours() * 60 + now.getMinutes();
    if (j === jourSemaine(now) && m > debut && m < fin) { const l = noeud('hr'); l.style.top = part(m); col.append(l); }
    return col;
  });
  $('q-grille').style.gridTemplateColumns = `44px repeat(${nb}, minmax(0, 1fr))`;
  $('q-grille').replaceChildren(noeud('span'), ...jours.map((_, i) => noeud('b', { textContent: JOURS_COURS[i + 1], className: i + 1 === jourSemaine(now) ? 'auj' : '' })), heures, ...jours);
  $('q-vide').hidden = cours.length > 0;
  if (garde) document.querySelector(`[data-le-cours="${garde}"]`)?.focus();
}
for (const b of document.querySelectorAll('[data-ab]')) b.onclick = () => { if (b.dataset.ab !== semaineAB()) garder('parite', { parite: 1 - current.quotidien.parite }); };
let coursOuvert = null;
function ouvrirCours(c) {
  coursOuvert = c.id || null;
  $('qc-titre').textContent = coursOuvert ? 'Modifier ce cours' : 'Nouveau cours';
  $('qc-matiere').value = c.matiere || '';
  $('qc-salle').value = c.salle || '';
  $('qc-jour').value = c.jour;
  $('qc-debut').value = c.debut;
  $('qc-fin').value = c.fin;
  $('qc-semaine').value = c.semaine || '';
  $('qc-erreur').textContent = '';
  $('qc-enlever').hidden = !coursOuvert;
  $('q-dialog').showModal();
  $('qc-matiere').focus();
}
$('q-nouveau').onclick = () => ouvrirCours({ jour: Math.min(5, jourSemaine(new Date())), debut: '08:00', fin: '09:00' });
$('qc-debut').onchange = () => { if ($('qc-debut').value && $('qc-fin').value <= $('qc-debut').value) $('qc-fin').value = heureDe(Math.min(minutesDe($('qc-debut').value) + 60, 1439)); };
$('q-dialog').querySelector('form').onsubmit = async (e) => {
  e.preventDefault();
  const r = await garder('cours', { ...(coursOuvert && { id: coursOuvert }), matiere: $('qc-matiere').value, salle: $('qc-salle').value, jour: Number($('qc-jour').value), debut: $('qc-debut').value, fin: $('qc-fin').value, semaine: $('qc-semaine').value });
  $('q-info').textContent = '';
  $('qc-erreur').textContent = r.error || '';
  if (!r.error) $('q-dialog').close();
};
$('qc-enlever').onclick = async () => { await garder('cours', { id: coursOuvert, enlever: true }); $('q-dialog').close(); };
$('qc-fermer').onclick = () => $('q-dialog').close();

// Moyennes
const virgule = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
function moyenneDe(m) {
  const poids = m.notes.reduce((n, x) => n + x.coef, 0);
  return poids ? m.notes.reduce((n, x) => n + (x.valeur / x.sur) * 20 * x.coef, 0) / poids : null;
}
function moyenneGenerale(list) {
  const vues = list.map((m) => [moyenneDe(m), m.coef]).filter(([v]) => v !== null), poids = vues.reduce((n, [, c]) => n + c, 0);
  return poids ? vues.reduce((n, [v, c]) => n + v * c, 0) / poids : null;
}
// La note à avoir au prochain contrôle (sur 20, coefficient 1) pour atteindre une moyenne
const ilFaut = (m, but) => { const poids = m.notes.reduce((n, x) => n + x.coef, 0); return but * (poids + 1) - (moyenneDe(m) ?? 0) * poids; };
const formulesNote = new Map(); // un formulaire par matière, gardé pour ne pas perdre ce qu'on écrit
function formulaireNote(id) {
  if (formulesNote.has(id)) return formulesNote.get(id);
  const champ = (placeholder, label, classe) => { const i = noeud('input', { placeholder, className: classe, maxLength: 8, inputMode: 'decimal' }); i.setAttribute('aria-label', label); return i; };
  const valeur = champ('Note', 'Note', 'court'), sur = champ('sur 20', 'Note sur combien', 'court'), coef = champ('coef 1', 'Coefficient de la note', 'court'), nom = champ('Contrôle, oral… (facultatif)', 'Nom de la note', '');
  nom.maxLength = 60; nom.inputMode = 'text';
  const f = noeud('form', { className: 'q-ajout' }, valeur, sur, coef, nom, noeud('button', { className: 'bouton', textContent: 'Ajouter' }));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const [v, s] = valeur.value.split('/'), chiffre = (t) => t.replace(/[^\d.,]/g, '');
    const r = await garder('note', { matiere: id, valeur: v, sur: chiffre(s || sur.value) || 20, coef: chiffre(coef.value) || 1, nom: nom.value });
    if (!r.error) for (const i of [valeur, sur, coef, nom]) i.value = '';
    valeur.focus();
  };
  formulesNote.set(id, f);
  return f;
}
let matiereOuverte = null;
function carteMatiere(m) {
  const v = moyenneDe(m), ouverte = matiereOuverte === m.id, point = noeud('i');
  point.style.background = teinteDe(m.nom);
  const tete = noeud('button', { className: 'q-tete' }, point, noeud('b', { textContent: m.nom }), noeud('small', { textContent: `coef ${virgule(m.coef)}, ${m.notes.length} note${m.notes.length > 1 ? 's' : ''}` }), noeud('strong', { textContent: v === null ? '' : virgule(v) }));
  tete.setAttribute('aria-expanded', ouverte);
  tete.onclick = () => { matiereOuverte = ouverte ? null : m.id; drawMoyennes(); if (!ouverte) formulaireNote(m.id).querySelector('input').focus(); };
  const div = noeud('div', { className: 'q-matiere' }, tete);
  if (!ouverte) return div;
  const notes = noeud('ul', { className: 'q-notes' }, ...m.notes.map((n) => {
    const x = noeud('button', { className: 'link', textContent: 'Enlever' });
    x.setAttribute('aria-label', `Enlever la note ${virgule(n.valeur)}`);
    x.onclick = () => garder('noteEnlever', { matiere: m.id, id: n.id });
    return noeud('li', {}, noeud('b', { textContent: `${virgule(n.valeur)}/${virgule(n.sur)}` }), noeud('span', { textContent: [n.nom, n.coef !== 1 && `coef ${virgule(n.coef)}`].filter(Boolean).join(', ') }), x);
  }));
  const but = v === null ? 0 : Math.min(20, Math.floor(v) + 1), faut = v === null ? null : ilFaut(m, but);
  const aide = faut === null || v >= 19 ? '' : faut <= 20 ? `Pour arriver à ${but} de moyenne, il te faut ${virgule(Math.max(0, Math.ceil(faut * 10) / 10))}/20 à la prochaine note.` : `Pour arriver à ${but} de moyenne, il faudra plus d'une bonne note.`;
  const coef = noeud('input', { className: 'court', value: virgule(m.coef), maxLength: 5 });
  coef.onchange = () => garder('matiere', { id: m.id, coef: coef.value });
  const enlever = noeud('button', { className: 'link', textContent: 'Enlever la matière' });
  enlever.onclick = () => { if (m.notes.length && enlever.textContent !== 'Clique encore pour confirmer') { enlever.textContent = 'Clique encore pour confirmer'; return; } garder('matiere', { id: m.id, enlever: true }); };
  div.append(formulaireNote(m.id), notes, ...(aide ? [noeud('p', { textContent: aide })] : []), noeud('div', { className: 'q-bas' }, noeud('label', {}, 'Coefficient de la matière ', coef), enlever));
  return div;
}
function drawMoyennes() {
  const { matieres, cours } = current.quotidien, g = moyenneGenerale(matieres), actif = $('q-liste').contains(document.activeElement) && document.activeElement;
  $('q-generale').textContent = g === null ? 'Pas encore de note' : `${virgule(g)}/20`;
  const manque = [...new Set(cours.map((c) => c.matiere))].filter((nom) => !matieres.some((m) => plain(m.nom) === plain(nom)));
  $('q-reprendre').hidden = !manque.length;
  $('q-reprendre').textContent = `Ajouter les matières de mon emploi du temps (${manque.length})`;
  $('q-reprendre').onclick = async () => { for (const nom of manque) await garder('matiere', { nom }); };
  $('q-liste').replaceChildren(...(matieres.length ? [...matieres].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(carteMatiere) : [note('Ajoute ta première matière en dessous.')]));
  if (actif?.isConnected) actif.focus();
}
$('q-matiere').onsubmit = async (e) => {
  e.preventDefault();
  const r = await garder('matiere', { nom: $('qm-nom').value, coef: $('qm-coef').value || 1 });
  if (r.error) return;
  $('qm-nom').value = $('qm-coef').value = '';
  matiereOuverte = r.id;
  render(await launcher.state());
  formulaireNote(r.id).querySelector('input').focus();
};

// Pense-bêtes : chaque carte garde sa place pendant qu'on écrit
const cartesMemo = new Map();
const TEINTES_MEMO = ['jaune', 'rose', 'bleu', 'vert', 'violet', 'gris'];
let memoNouveau = null;
function carteMemo(m) {
  const zone = noeud('textarea', { value: m.texte, maxLength: 5000, placeholder: 'Écris ici' }), bas = noeud('div', { className: 'm-bas' }), div = noeud('div', { className: 'memo' }, zone, bas);
  zone.setAttribute('aria-label', 'Pense-bête');
  let minuteur = null;
  const envoyer = () => { clearTimeout(minuteur); if (minuteur) launcher.quotidien('memo', { id: m.id, texte: zone.value }); minuteur = null; };
  zone.oninput = () => { clearTimeout(minuteur); minuteur = setTimeout(envoyer, 400); };
  zone.onblur = envoyer;
  const couleurs = noeud('span', {}, ...TEINTES_MEMO.map((c) => { const b = noeud('button', { className: `m-point ${c}`, title: c }); b.setAttribute('aria-label', `Couleur : ${c}`); b.onclick = () => launcher.quotidien('memo', { id: m.id, couleur: c }); return b; }));
  const tache = noeud('button', { className: 'link', textContent: 'En tâche', title: 'La première ligne devient une tâche' }), jeter = noeud('button', { className: 'link', textContent: 'Jeter' });
  tache.onclick = async () => {
    const t = lireTache(zone.value.trim().split('\n')[0]);
    if (!t.texte) return zone.focus();
    const r = await launcher.tacheRapide('', t);
    tache.textContent = r.error ? 'Raté' : 'Ajoutée';
    setTimeout(() => { tache.textContent = 'En tâche'; }, 2000);
  };
  jeter.onclick = () => { if (zone.value.trim() && jeter.textContent !== 'Sûr ?') { jeter.textContent = 'Sûr ?'; setTimeout(() => { jeter.textContent = 'Jeter'; }, 3000); return; } clearTimeout(minuteur); minuteur = null; launcher.quotidien('memo', { id: m.id, enlever: true }); };
  bas.append(couleurs, tache, jeter);
  return { div, zone, envoyer, attend: () => !!minuteur };
}
function drawMemos() {
  const { memos } = current.quotidien, ids = new Set(memos.map((m) => m.id));
  for (const [id, c] of cartesMemo) if (!ids.has(id)) { c.div.remove(); cartesMemo.delete(id); }
  const ordre = [...memos].sort((a, b) => b.cree - a.cree);
  ordre.forEach((m, i) => {
    if (!cartesMemo.has(m.id)) cartesMemo.set(m.id, carteMemo(m));
    const c = cartesMemo.get(m.id);
    if (document.activeElement !== c.zone && !c.attend() && c.zone.value !== m.texte) c.zone.value = m.texte;
    c.div.className = `memo ${m.couleur}`;
    if ($('m-liste').children[i] !== c.div) $('m-liste').insertBefore(c.div, $('m-liste').children[i] || null);
  });
  $('m-vide').hidden = memos.length > 0;
  if (memoNouveau && cartesMemo.has(memoNouveau)) { cartesMemo.get(memoNouveau).zone.focus(); memoNouveau = null; }
}
$('m-nouveau').onclick = async () => {
  const r = await launcher.quotidien('memo', { couleur: TEINTES_MEMO[current.quotidien.memos.length % 5] });
  memoNouveau = r.id;
  render(await launcher.state());
};
addEventListener('pagehide', () => { for (const c of cartesMemo.values()) c.envoyer(); });
$('cours-ouvrir').onclick = () => ouvrirCentre('cours');
$('memos-ouvrir').onclick = () => ouvrirCentre('memos');

// Sur l'accueil : les cours qui restent aujourd'hui, ou ceux du prochain jour de cours
function carteCours() {
  if (!current.quotidien.cours.length) return null;
  const now = new Date(), h = heureDe(now.getHours() * 60 + now.getMinutes());
  for (let n = 0; n < 14; n++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12), list = coursDu(d).filter((c) => n || c.fin > h);
    if (!list.length) continue;
    const ul = noeud('ul', { className: 'q-mini' }, ...list.slice(0, 5).map((c) => { const p = noeud('i'); p.style.background = teinteDe(c.matiere); return noeud('li', { className: !n && c.debut <= h ? 'la' : '' }, noeud('time', { textContent: heureLue(c.debut) }), p, noeud('b', { textContent: c.matiere }), noeud('span', { textContent: c.salle })); }));
    const voir = noeud('button', { className: 'link', textContent: 'Emploi du temps', onclick: () => { coursVue = 'temps'; ouvrirCentre('cours'); } });
    return partie(n === 0 ? "Tes cours aujourd'hui" : n === 1 ? 'Tes cours demain' : `Tes cours ${JOURS_COURS[jourSemaine(d)].toLowerCase()}`, [ul, ...(list.length > 5 ? [note(autres(list.length - 5))] : [])], voir, 'carte-a q-accueil');
  }
  return null;
}
function carteMemos() {
  const list = current.quotidien.memos.filter((m) => m.texte.trim()).sort((a, b) => b.cree - a.cree);
  if (!list.length) return null;
  const voir = noeud('button', { className: 'link', textContent: 'Tout voir', onclick: () => ouvrirCentre('memos') });
  return partie('Pense-bêtes', noeud('div', { className: 'm-mini' }, ...list.slice(0, 3).map((m) => noeud('button', { className: `memo ${m.couleur}`, textContent: m.texte.trim().split('\n')[0].slice(0, 90), onclick: () => { memoNouveau = m.id; ouvrirCentre('memos'); } }))), voir, 'carte-a q-accueil');
}
