// Modèles de jeux déjà jouables, et leurs réglages : un bloc JSON dans la page du jeu, que le launcher sait changer sans Claude
const fs = require('fs'), path = require('path');
const MODELES = [
  { id: 'plateforme', nom: 'Plateforme', dessin: '🐱', texte: 'Saute, ramasse, évite les pièges' },
  { id: 'survie', nom: 'Survie', dessin: '🧙', texte: 'Des monstres partout, tu deviens plus fort' },
  { id: 'course', nom: 'Course', dessin: '🏎️', texte: 'Double les voitures sans les toucher' },
  { id: 'espace', nom: 'Espace', dessin: '🚀', texte: 'Des vagues d\'ennemis et des boss' },
  { id: 'combat', nom: 'Combat', dessin: '🥷', texte: 'Un tournoi, seul ou à deux' },
  { id: 'defense', nom: 'Tower defense', dessin: '🏰', texte: 'Place tes tours, arrête les vagues' },
  { id: 'labyrinthe', nom: 'Labyrinthe', dessin: '🗝️', texte: 'Des clés, des portes et des fantômes' },
  { id: 'histoire', nom: 'Histoire', dessin: '📖', texte: 'Tes choix changent la fin' },
  { id: 'quiz', nom: 'Quiz', dessin: '❓', texte: 'Tes questions, pour jouer ou réviser' },
  { id: 'clicker', nom: 'Clicker', dessin: '🍪', texte: 'Clique, achète, grandis' },
];
const BLOC = /(<script type="application\/json" id="reglages">)([\s\S]*?)(<\/script>)/;
const modele = (id) => { const m = MODELES.find((x) => x.id === id); return m && { ...m, html: fs.readFileSync(path.join(__dirname, 'modeles', `${m.id}.html`), 'utf8') }; };

// Un plan : des niveaux dessinés, un signe par case, une ligne vide entre deux niveaux
const planBon = (r) => typeof r.val === 'string' && Array.isArray(r.cases) && r.cases.length > 0 && r.cases.length <= 16 && r.cases.every((c) => Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === 'string') && [...c[0]].length === 1)
  && [r.lignes, r.colonnes, r.colonnesMax].every((n) => Number.isInteger(n) && n > 0 && n <= 200) && r.lignes <= 60 && r.colonnes <= r.colonnesMax;
// Les jeux de plateforme créés avant l'éditeur : leurs niveaux étaient seulement en texte
const PLATEFORME = lireBloc(modele('plateforme').html).find((r) => r.cle === 'niveaux');
const moderne = (r) => (r.cle === 'niveaux' && r.type === 'long' && /^[.#^oeJD\n\r ]*$/.test(r.val) ? { ...PLATEFORME, val: r.val } : r);
function lireBloc(code) { return JSON.parse(BLOC.exec(code)[2]); }
const bon = (r) => r && typeof r.cle === 'string' && typeof r.nom === 'string' && ({
  texte: typeof r.val === 'string', long: typeof r.val === 'string', image: typeof r.val === 'string', oui: typeof r.val === 'boolean', plan: planBon(r),
  couleur: /^#[0-9a-f]{6}$/i.test(r.val), nombre: [r.val, r.min, r.max].every(Number.isFinite) && r.min < r.max }[r.type]);
// Les réglages d'un jeu, ou null s'il n'en a pas (ou si Claude a changé le bloc)
function lire(code) {
  try { const l = lireBloc(code); return Array.isArray(l) && l.length && l.length <= 60 && l.every(bon) ? l.map(moderne) : null; } catch { return null; }
}
// Une valeur qui ne va pas est refusée, et le réglage garde l'ancienne
function valeur(r, v) {
  if (r.type === 'oui') return typeof v === 'boolean' ? v : r.val;
  if (r.type === 'nombre') return Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : r.val;
  if (typeof v !== 'string') return r.val;
  if (r.type === 'couleur') return /^#[0-9a-f]{6}$/i.test(v) ? v : r.val;
  const t = (['long', 'plan'].includes(r.type) ? v.replace(/\r/g, '') : v.replace(/\s+/g, ' ')).slice(0, Math.min(r.max || 200, 20000));
  return t.trim() ? t : r.val;
}
function regler(code, valeurs) {
  const l = lire(code);
  if (!l) return null;
  const neufs = l.map((r) => (Object.hasOwn(valeurs, r.cle) ? { ...r, val: valeur(r, valeurs[r.cle]) } : r)), json = neufs.map((r) => `  ${JSON.stringify(r).replace(/</g, '\\u003c')}`).join(',\n');
  let page = code.replace(BLOC, (_t, a, _b, c) => `${a}[\n${json}\n]${c}`);
  const titre = neufs.find((r) => r.cle === 'titre')?.val;
  if (titre) page = page.replace(/<title>[^<]*<\/title>/, () => `<title>${titre.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>`);
  return page;
}
module.exports = { MODELES: MODELES.map(({ id, nom, dessin, texte }) => ({ id, nom, dessin, texte })), modele, lire, regler };
