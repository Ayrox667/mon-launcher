// Réglages de personnalisation : valeur de départ, puis valeurs permises.
const REGLAGES = {
  theme: ['dark', ['system', 'dark', 'light']],
  palette: ['aucune', ['aucune', 'nuit', 'foret', 'ocean', 'soleil', 'bonbon', 'retro', 'contraste']], // thème prêt à l'emploi, posé sur sombre ou clair
  ambiance: ['auto', ['auto', 'image', 'uni']],
  voile: [55, [0, 90]], // en %, seulement avec sa propre image
  flou: [0, [0, 30]],
  zoom: [1, [0.9, 1, 1.15], 'liste'],
  tuiles: ['moyennes', ['petites', 'moyennes', 'grandes']],
  forme: ['large', ['large', 'carree', 'affiche']],
  tri: ['ajout', ['ajout', 'nom', 'recent', 'joue', 'note']],
  accueil: ['accueil', ['accueil', 'tout', 'favoris', 'recents']],
  aTaches: [true], aJeux: [true], aSemaine: [true], aCours: [true], aMemos: [true], aCaptures: [true], aMusique: [true], // ce que montre l'accueil ; bandeau = le dernier jeu en grand
  favorisHaut: [true], noms: [true], genres: [true], bandeau: [true],
  animations: [true], reduire: [true], rappels: [true], annonces: [true],
  limite: [0, [0, 30, 60, 90, 120, 180, 240], 'liste'], // minutes de jeu par jour ; 0 = pas de limite
  hasard: [false], boucle: [false], // lecteur de musique
  manette: [true], // un bouton de la manette ouvre le mode console
  photo: [0, [-1, 0, 1, 2], 'liste'], // touche des captures ; -1 = désactivée
  sauveAuto: [true],
  touche: [0, [-1, 0, 1, 2], 'liste'], // recherche rapide ; -1 = désactivée
};
// L'espace Travail a sa couleur et son fond : mêmes réglages, avec un T à la fin
REGLAGES.espace = ['jeux', ['jeux', 'travail']];
const PAR_ESPACE = ['couleur', 'fond', 'ambiance', 'voile', 'flou'];
for (const k of ['ambiance', 'voile', 'flou']) REGLAGES[`${k}T`] = REGLAGES[k];
const DEFAUTS = Object.fromEntries(Object.entries(REGLAGES).map(([k, [v]]) => [k, v]));

function valide(key, value) {
  const [defaut, permis, liste] = REGLAGES[key] || [];
  if (defaut === undefined || typeof value !== typeof defaut) return false;
  if (typeof defaut === 'boolean') return true;
  if (typeof defaut === 'number' && !liste) return value >= permis[0] && value <= permis[1];
  return permis.includes(value);
}
// Ne garde que ce qui est correct
function nettoyer(patch) {
  const ok = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (k === 'nom') ok.nom = String(v).trim().slice(0, 30);
    else if (k === 'couleur' || k === 'couleurT') { if (/^#[0-9a-f]{6}$/i.test(v)) ok[k] = v; } else if (valide(k, v)) ok[k] = v;
  }
  return ok;
}
module.exports = { PAR_ESPACE, DEFAUTS, nettoyer };
