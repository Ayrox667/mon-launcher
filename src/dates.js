// Lire une date écrite en français : « Exercices de maths pour vendredi ». Sert au launcher et à la recherche rapide
const cleJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
