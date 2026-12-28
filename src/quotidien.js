// Emploi du temps, notes de cours et pense-bêtes : ce qui est gardé, et les tâches qui se répètent
const { createHash, randomUUID } = require('crypto');
const trophees = require('./trophees');
const ID = /^[0-9a-f-]{36}$/, HEURE = /^([01]\d|2[0-3]):[0-5]\d$/, COULEURS = ['jaune', 'rose', 'bleu', 'vert', 'violet', 'gris'];
const REPETE = ['jour', 'ecole', 'semaine', 'mois'];
const texte = (t, n) => String(t ?? '').replace(/\r/g, '').slice(0, n);
const nombre = (v, min, max) => { const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
const liste = (l, fn, max) => (Array.isArray(l) ? l : []).slice(0, max).map((x) => (x && typeof x === 'object' ? fn(x) : null)).filter((x) => x && !x.error);
const id = (x) => (ID.test(x) ? x : randomUUID());

function cours(x) {
  const c = { id: id(x.id), matiere: texte(x.matiere, 40).trim(), salle: texte(x.salle, 40).trim(), jour: Number(x.jour), debut: x.debut, fin: x.fin, semaine: ['A', 'B'].includes(x.semaine) ? x.semaine : '' };
  if (!c.matiere) return { error: 'Écris la matière.' };
  if (![1, 2, 3, 4, 5, 6, 7].includes(c.jour) || !HEURE.test(c.debut) || !HEURE.test(c.fin)) return { error: 'Choisis le jour et les heures.' };
  if (c.fin <= c.debut) return { error: 'La fin doit être après le début.' };
  return c;
}
function note(x) {
  const n = { id: id(x.id), valeur: nombre(x.valeur, 0, 1000), sur: nombre(x.sur || 20, 1, 1000), coef: nombre(x.coef || 1, 0.1, 100), nom: texte(x.nom, 60).trim() };
  if (n.valeur === null) return { error: 'Écris ta note, par exemple 14,5.' };
  if (n.sur === null || n.coef === null) return { error: 'Ces chiffres ne vont pas.' };
  if (n.valeur > n.sur * 1.5) return { error: `Une note de ${String(n.valeur).replace('.', ',')} sur ${n.sur}, c'est trop.` };
  return n;
}
function matiere(x) {
  const m = { id: id(x.id), nom: texte(x.nom, 40).trim(), coef: nombre(x.coef || 1, 0.1, 100), notes: liste(x.notes, note, 300) };
  return !m.nom ? { error: 'Écris le nom de la matière.' } : m.coef === null ? { error: 'Ce coefficient ne va pas.' } : m;
}
const memo = (x) => ({ id: id(x.id), texte: texte(x.texte, 5000), couleur: COULEURS.includes(x.couleur) ? x.couleur : 'jaune', cree: Number(x.cree) || Date.now() });
function envie(x) {
  const e = { id: id(x.id), nom: texte(x.nom, 60).trim(), prix: String(x.prix ?? '').trim() ? nombre(String(x.prix).replace(/[^\d.,]/g, '') || 'non', 0, 100000) : null, lien: null, niveau: [1, 2, 3].includes(x.niveau) ? x.niveau : 2, cree: Number(x.cree) || Date.now() };
  const lien = texte(x.lien, 2000).trim();
  if (!e.nom) return { error: 'Écris le nom du jeu.' };
  if (String(x.prix ?? '').trim() && e.prix === null) return { error: 'Écris le prix en chiffres, par exemple 19,99.' };
  if (lien) {
    try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(lien) ? lien : `https://${lien}`); if (/^https?:$/.test(u.protocol) && u.hostname.includes('.')) e.lien = u.href; } catch { /* dit juste après */ }
    if (!e.lien) return { error: "Cette adresse n'est pas valable." };
  }
  return e;
}
// Un fichier abîmé ne doit pas empêcher de démarrer
const nettoyer = (q) => ({ cours: liste(q?.cours, cours, 300), matieres: liste(q?.matieres, matiere, 60), memos: liste(q?.memos, memo, 200), envies: liste(q?.envies, envie, 200), trophees: trophees.nettoyer(q?.trophees), parite: q?.parite === 1 ? 1 : 0 });

// Change une chose. Rend { error } si ça ne va pas
function changer(q, quoi, x = {}) {
  if (quoi === 'parite') { q.parite = x.parite === 1 ? 1 : 0; return {}; }
  if (quoi === 'note' || quoi === 'noteEnlever') {
    const m = q.matieres.find((y) => y.id === x.matiere);
    if (!m) return { error: 'Cette matière a disparu.' };
    if (quoi === 'noteEnlever') { m.notes = m.notes.filter((n) => n.id !== x.id); return {}; }
    const n = note({ ...x, id: null });
    if (n.error) return n;
    m.notes.push(n);
    return {};
  }
  const [cle, fn] = { cours: ['cours', cours], matiere: ['matieres', matiere], memo: ['memos', memo], envie: ['envies', envie] }[quoi] || [];
  if (!cle) return { error: 'Action inconnue.' };
  const old = q[cle].find((y) => y.id === x.id);
  if (x.enlever) { q[cle] = q[cle].filter((y) => y !== old); return {}; }
  if (x.id && !old) return {}; // déjà enlevé
  if (!old && q[cle].length >= 200) return { error: 'La liste est pleine.' };
  const neuf = fn({ ...old, ...x });
  if (neuf.error) return neuf;
  if (old) Object.assign(old, neuf); else q[cle].push(neuf);
  return { id: neuf.id };
}

// Tâches qui se répètent : quand l'une est faite, la suivante arrive
const cle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function prochaine(date, repete, jourMois, now = new Date()) { // toujours après aujourd'hui, même si on a du retard
  const auj = cle(now), [a, m, j] = (date || auj).split('-').map(Number), d = new Date(a, m - 1, j, 12), jm = jourMois || j;
  for (let n = 1; n < 5000; n++) {
    if (repete === 'mois') { d.setFullYear(a, m - 1 + n, 1); d.setDate(Math.min(jm, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    else d.setDate(d.getDate() + (repete === 'semaine' ? 7 : 1));
    if (repete === 'ecole' && [0, 6].includes(d.getDay())) continue;
    if (cle(d) > auj) return cle(d);
  }
  return null;
}
// Le même identifiant sur deux ordinateurs : pas de double si la tâche est cochée des deux côtés
const idSuite = (t, date) => createHash('sha256').update(`${t.id} ${date}`).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
function cocher(p, t, fait, now = new Date()) {
  if (fait === t.fait) return;
  t.fait = fait;
  if (fait && REPETE.includes(t.repete)) {
    const date = prochaine(t.date, t.repete, t.jourMois, now), suite = idSuite(t, date);
    if (!p.taches.some((x) => x.id === suite)) p.taches.push({ id: suite, texte: t.texte, fait: false, date, cree: now.getTime(), repete: t.repete, ...(t.repete === 'mois' && { jourMois: t.jourMois || Number((t.date || cle(now)).slice(8)) }) });
    t.suite = suite;
    // On garde seulement la dernière fois faite, sinon la liste grossit pour toujours
    const vieilles = new Set(p.taches.filter((x) => x.fait && x.suite === t.id).map((x) => x.id));
    p.taches = p.taches.filter((x) => !vieilles.has(x.id));
  } else if (!fait && t.suite) { // décochée : on enlève la suivante si on n'y a pas touché
    p.taches = p.taches.filter((x) => x.id !== t.suite || x.fait);
    delete t.suite;
  }
}
module.exports = { REPETE, COULEURS, nettoyer, changer, prochaine, cocher };
