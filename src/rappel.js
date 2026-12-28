// Rappels des tâches : le matin celles du jour, à partir de 17 h celles du lendemain. Une fois chacun, pas plus.
const cle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function rappel(games, now, vu) {
  const jour = cle(now), demain = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12), soir = now.getHours() >= 17;
  const fait = vu?.jour === jour ? vu : { jour }, quand = soir ? 'soir' : 'matin';
  if (fait[quand]) return null;
  const date = soir ? cle(demain) : jour, list = games.filter((g) => g.type === 'projet').flatMap((p) => p.taches.filter((t) => !t.fait && t.date === date));
  if (!list.length) return null;
  const reste = list.length - 3;
  return { titre: soir ? 'À rendre demain' : "À faire aujourd'hui", texte: list.slice(0, 3).map((t) => t.texte).join(', ') + (reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : ''), vu: { ...fait, [quand]: true } };
}
module.exports = { rappel };
