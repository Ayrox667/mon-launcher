// Trophées : calculés avec ce que le launcher sait déjà. La date est gardée, un trophée gagné reste gagné.
const cle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const JOUR = /^\d{4}-\d\d-\d\d$/;
function serie(jours) { // la plus longue suite de jours joués
  let max = 0, n = 0, avant = null;
  for (const j of [...jours].sort()) {
    const [a, m, d] = j.split('-').map(Number);
    n = avant && cle(new Date(a, m - 1, d - 1, 12)) === avant ? n + 1 : 1;
    avant = j;
    max = Math.max(max, n);
  }
  return max;
}
const LISTE = [
  ['debut', 'Premiers pas', 'Lancer un jeu', 'joues', 1],
  ['curieux', 'Curieux', 'Jouer à 5 jeux différents', 'joues', 5],
  ['explorateur', 'Explorateur', 'Jouer à 15 jeux différents', 'joues', 15],
  ['collection', 'Belle collection', 'Avoir 10 jeux', 'jeux', 10],
  ['etagere', 'Étagère pleine', 'Avoir 30 jeux', 'jeux', 30],
  ['heure', 'Échauffement', 'Jouer 1 heure en tout', 'heures', 1],
  ['dix', 'Habitué', 'Jouer 10 heures en tout', 'heures', 10],
  ['cinquante', 'Passionné', 'Jouer 50 heures en tout', 'heures', 50],
  ['cent', 'Légende', 'Jouer 100 heures en tout', 'heures', 100],
  ['fidele', 'Fidèle', 'Jouer 10 heures au même jeu', 'fidele', 10],
  ['trois', 'Sur ma lancée', 'Jouer 3 jours de suite', 'serie', 3],
  ['sept', 'Toute la semaine', 'Jouer 7 jours de suite', 'serie', 7],
  ['fini', 'Générique de fin', 'Terminer un jeu', 'finis', 1],
  ['cinqfinis', 'Finisseur', 'Terminer 5 jeux', 'finis', 5],
  ['photo', 'Photographe', 'Prendre 10 captures', 'captures', 10],
  ['amis', 'Coup de cœur', 'Mettre 3 jeux en favoris', 'favoris', 3],
];
function calculer(games, dates = {}, captures = () => 0) {
  const jeux = games.filter((g) => g.category === 'jeux'), jours = new Set();
  for (const g of jeux) for (const [j, s] of Object.entries(g.jours || {})) if (s > 0 && JOUR.test(j)) jours.add(j);
  const v = {
    joues: jeux.filter((g) => g.last).length, jeux: jeux.length, heures: jeux.reduce((n, g) => n + (g.seconds || 0), 0) / 3600, fidele: Math.max(0, ...jeux.map((g) => (g.seconds || 0) / 3600)),
    serie: serie(jours), finis: jeux.filter((g) => g.statut === 'termine').length, captures: jeux.reduce((n, g) => n + captures(g), 0), favoris: jeux.filter((g) => g.favori).length,
  };
  return LISTE.map(([id, nom, texte, quoi, but]) => ({ id, nom, texte, but, valeur: Math.min(but, Math.floor(v[quoi])), date: dates[id] || null, gagne: !!dates[id] || v[quoi] >= but }));
}
const nettoyer = (d) => Object.fromEntries(LISTE.filter(([id]) => Number(d?.[id]) > 0).map(([id]) => [id, Number(d[id])]));
module.exports = { calculer, nettoyer, serie };
