// Applis livrées avec le launcher. Leurs documents sont liés à leur id : ne jamais le changer.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

const INCLUS = [
  { key: 'office', id: 'a11c0000-0000-4000-8000-000000000001', name: 'Mon Office', texte: 'Textes, tableaux et diaporamas.' },
  { key: 'studio', id: 'a11c0000-0000-4000-8000-000000000002', name: 'Mon Studio Pixel', texte: 'Dessine et anime des personnages en pixels.' },
  { key: 'createur', id: 'a11c0000-0000-4000-8000-000000000003', name: 'Mon Créateur de jeux', texte: 'Pose les blocs, teste, et ton jeu arrive dans le launcher.' },
  { key: 'cartes', id: 'a11c0000-0000-4000-8000-000000000004', name: 'Cartes de révision', texte: 'Apprends tes leçons, un peu chaque jour.' },
  { key: 'pdf', id: 'a11c0000-0000-4000-8000-000000000005', name: 'Mon PDF', texte: 'Réunis des PDF, enlève des pages, transforme tes photos en PDF.' },
  { key: 'tableau', id: 'a11c0000-0000-4000-8000-000000000006', name: 'Mon Tableau', texte: 'Un grand tableau blanc pour tes idées, tes schémas et tes croquis.' },
  { key: 'minijeux', id: 'a11c0000-0000-4000-8000-000000000007', name: 'Mini-jeux', category: 'jeux', texte: 'Neuf jeux : 2048, Serpent, Sudoku, Puissance 4, Blocs...' },
  { key: 'montage', id: 'a11c0000-0000-4000-8000-000000000008', name: 'Mon Montage', texte: 'Retouche tes photos et tes captures : recadre, écris dessus, cache un nom.' },
].map((a) => ({ ...a, fichier: `${a.name}.html`, path: path.join(__dirname, 'inclus', `${a.key}.html`), icone: `icones/${a.key}.png` }));
const byKey = (key) => INCLUS.find((a) => a.key === key);

// Versions de Mon Office données avant qu'il soit inclus
const OFFICE = ['e89df9cabb2aad895a95fdcc81f932650167225c94690475d2a61e8d379c853a', '5f4ebce07d875b08ac972be414d339e3e0cec81f73d6878bb7d4b08b33ddee19'];
const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const isOffice = (g) => g.type === 'web' && !g.inclus && !g.origine && /^Mon Office/i.test(path.basename(g.path));

// Ajoute les applis manquantes. Un Mon Office déjà importé devient celui du launcher et garde son id, donc ses documents.
function integrer(games, masques) {
  const added = [];
  for (const app of INCLUS) {
    let game = games.find((g) => g.inclus === app.key);
    if (!game && games.some((g) => g.origine === app.key)) continue; // version modifiée avec l'IA
    if (!game && app.key === 'office') {
      const mine = games.filter(isOffice);
      game = mine.find((g) => !fs.existsSync(g.path) || OFFICE.includes(sha(g.path)));
      if (!game && mine.length) continue; // Mon Office modifié par l'utilisateur : on n'y touche pas
      if (game) { delete game.versions; game.category = 'applis'; }
    }
    if (!game && masques[app.key]) continue;
    if (!game) { game = { id: app.id, name: app.name, type: 'web', category: app.category || 'applis', seconds: 0, last: null }; added.push(game); }
    Object.assign(game, { inclus: app.key, path: app.path }); // le dossier du launcher peut changer
  }
  return [...games, ...added];
}
module.exports = { INCLUS, byKey, integrer };
