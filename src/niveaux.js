// Dessiner les niveaux d'un jeu à la souris. Un niveau est un plan : un signe par case, et une ligne vide entre deux niveaux
let editeur = null; // { r, niveaux, courant, outil, passe, garder, dessinDe }
const CARREAU = 28;
function lirePlans(r, texte) { // chaque niveau devient une grille complète : ce qui manque est vide, en haut et à droite
  return texte.split(/\n\s*\n/).map((n) => n.split('\n').map((l) => l.trimEnd()).filter(Boolean)).filter((n) => n.length).map((n) => {
    const large = Math.max(r.colonnes, ...n.map((l) => [...l].length)), lignes = n.map((l) => { const c = [...l].map((s) => (s === ' ' ? '.' : s)); return c.concat(Array(large - c.length).fill('.')); });
    while (lignes.length < r.lignes) lignes.unshift(Array(large).fill('.'));
    return lignes;
  });
}
const ecrirePlans = (niveaux) => niveaux.map((n) => n.map((l) => l.join('')).join('\n')).join('\n\n');
// Ce qui empêcherait de finir le niveau
function problemeNiveau(r, n) {
  const ou = (s) => { for (const [y, l] of n.entries()) { const x = l.indexOf(s); if (x >= 0) return [x, y]; } return null; }, nom = (s) => r.cases.find((c) => c[0] === s)?.[1].toLowerCase();
  for (const s of ['J', 'D']) if (nom(s) && !ou(s)) return `il manque ${nom(s)}`;
  if (!r.passe || !nom('J') || !nom('D')) return '';
  const but = String(ou('D')), vu = new Set([String(ou('J'))]), file = [ou('J')];
  while (file.length) { const [x, y] = file.pop(); if (`${x},${y}` === but) return ''; for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (r.passe.includes(n[b]?.[a] || '\n') && !vu.has(`${a},${b}`)) { vu.add(`${a},${b}`); file.push([a, b]); } }
  return "aucun chemin ne va du départ à l'arrivée";
}
function ouvrirNiveaux(r, dessinDe, garder) {
  const niveaux = lirePlans(r, r.val);
  editeur = { r, niveaux: niveaux.length ? niveaux : lirePlans(r, r.neuf || '.'), courant: 0, outil: r.cases[0][0], passe: [], garder, dessinDe, change: false };
  const inconnus = [...new Set(r.val.replace(/[\s.]/g, ''))].filter((s) => !r.cases.some((c) => c[0] === s)); // ajoutés par Claude : on les garde
  const outils = [...r.cases, ...inconnus.slice(0, 8).map((s) => [s, `Signe ${s}`, s]), ['.', 'Gomme', '']];
  $('n-outils').replaceChildren(...outils.map(([s, nom, dessin], i) => {
    const vue = dessinDe(dessin), rond = noeud('i', { textContent: s === '.' ? '⌫' : /^#[0-9a-f]{6}$/i.test(vue) ? '' : vue });
    if (/^#[0-9a-f]{6}$/i.test(vue)) rond.style.background = vue;
    const b = noeud('button', { type: 'button', title: i < 9 ? `${nom} (${i + 1})` : nom, onclick: () => { editeur.outil = s; drawNiveaux(); } }, rond, noeud('span', { textContent: nom }));
    b.dataset.signe = s;
    return b;
  }));
  $('n-erreur').textContent = '';
  $('niveaux').showModal();
  drawNiveaux();
  $('n-cadre').scrollLeft = 0;
}
const niveauVu = () => editeur.niveaux[editeur.courant];
function etapeNiveaux() { // à appeler avant un changement
  editeur.passe.push(JSON.stringify([editeur.niveaux, editeur.courant]));
  if (editeur.passe.length > 100) editeur.passe.shift();
  editeur.change = true;
  $('n-erreur').textContent = '';
}
function drawNiveaux() {
  const { r, niveaux, courant, outil, passe } = editeur, n = niveauVu();
  $('n-liste').replaceChildren(...niveaux.map((_, i) => { const b = noeud('button', { type: 'button', textContent: `Niveau ${i + 1}`, onclick: () => { editeur.courant = i; drawNiveaux(); $('n-cadre').scrollLeft = 0; } }); b.setAttribute('aria-pressed', i === courant); return b; }));
  for (const b of $('n-outils').children) b.setAttribute('aria-pressed', b.dataset.signe === outil);
  $('n-annuler').disabled = !passe.length;
  $('n-enlever').disabled = niveaux.length < 2;
  $('n-neuf').disabled = $('n-copier').disabled = niveaux.length >= 30;
  $('n-large').hidden = $('n-etroit').hidden = r.colonnes === r.colonnesMax;
  $('n-large').disabled = n[0].length >= r.colonnesMax;
  $('n-etroit').disabled = n[0].length <= r.colonnes;
  peindreNiveau();
}
function peindreNiveau() {
  const n = niveauVu(), c = $('n-plan'), net = Math.min(2, devicePixelRatio || 1), k = CARREAU, x = c.getContext('2d'), signes = new Map(editeur.r.cases.map(([s, , dessin]) => [s, editeur.dessinDe(dessin)]));
  const W = n[0].length * k, H = n.length * k;
  if (c.width !== W * net || c.height !== H * net) { c.width = W * net; c.height = H * net; c.style.width = `${W}px`; c.style.height = `${H}px`; }
  x.setTransform(net, 0, 0, net, 0, 0);
  x.fillStyle = editeur.dessinDe(editeur.r.fond || '') || '#20262e';
  x.fillRect(0, 0, W, H);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  n.forEach((l, cy) => l.forEach((s, cx) => {
    if (s === '.') return;
    const vue = signes.get(s) ?? s;
    if (/^#[0-9a-f]{6}$/i.test(vue)) { x.fillStyle = vue; x.fillRect(cx * k, cy * k, k, k); return; }
    x.fillStyle = '#fff';
    x.font = `${k * 0.72}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    x.fillText(vue, cx * k + k / 2, cy * k + k / 2 + 1, k);
  }));
  x.strokeStyle = '#8883';
  x.lineWidth = 1;
  x.beginPath();
  for (let i = 1; i < n[0].length; i++) { x.moveTo(i * k + 0.5, 0); x.lineTo(i * k + 0.5, H); }
  for (let i = 1; i < n.length; i++) { x.moveTo(0, i * k + 0.5); x.lineTo(W, i * k + 0.5); }
  x.stroke();
}
function mettreCase(cx, cy, s) {
  const n = niveauVu();
  if (n[cy]?.[cx] === undefined || n[cy][cx] === s) return;
  if (s === 'J' || s === 'D') for (const l of n) for (const [i, v] of l.entries()) if (v === s) l[i] = '.'; // un seul départ, une seule arrivée
  n[cy][cx] = s;
}
let traitNiveau = null; // { x, y, s } : la dernière case peinte
const caseSous = (e) => { const r = $('n-plan').getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / CARREAU), Math.floor((e.clientY - r.top) / CARREAU)]; };
$('n-plan').onpointerdown = (e) => {
  if (e.button !== 0 && e.button !== 2) return;
  e.preventDefault();
  const [x, y] = caseSous(e), s = e.button === 2 ? '.' : editeur.outil;
  etapeNiveaux();
  traitNiveau = { x, y, s };
  $('n-plan').setPointerCapture(e.pointerId);
  mettreCase(x, y, s);
  peindreNiveau();
};
$('n-plan').onpointermove = (e) => {
  if (!traitNiveau) return;
  const [x, y] = caseSous(e), t = traitNiveau, n = Math.max(Math.abs(x - t.x), Math.abs(y - t.y));
  for (let i = 1; i <= n; i++) mettreCase(Math.round(t.x + (x - t.x) * i / n), Math.round(t.y + (y - t.y) * i / n), t.s);
  if (n) { t.x = x; t.y = y; peindreNiveau(); }
};
$('n-plan').onpointerup = $('n-plan').onpointercancel = () => { if (traitNiveau) { traitNiveau = null; drawNiveaux(); } };
$('n-plan').oncontextmenu = (e) => e.preventDefault();
function annulerNiveau() {
  if (!editeur.passe.length) return;
  [editeur.niveaux, editeur.courant] = JSON.parse(editeur.passe.pop());
  drawNiveaux();
}
const ajouterNiveau = (n) => { etapeNiveaux(); editeur.niveaux.splice(editeur.courant + 1, 0, n); editeur.courant++; drawNiveaux(); $('n-cadre').scrollLeft = 0; };
$('n-annuler').onclick = annulerNiveau;
$('n-neuf').onclick = () => ajouterNiveau(lirePlans(editeur.r, editeur.r.neuf || '.')[0]);
$('n-copier').onclick = () => ajouterNiveau(niveauVu().map((l) => [...l]));
$('n-enlever').onclick = () => { etapeNiveaux(); editeur.niveaux.splice(editeur.courant, 1); editeur.courant = Math.max(0, editeur.courant - 1); drawNiveaux(); };
$('n-large').onclick = () => { // la dernière colonne continue : le sol ne s'arrête pas d'un coup
  etapeNiveaux();
  const n = niveauVu(), plus = Math.min(10, editeur.r.colonnesMax - n[0].length);
  for (const l of n) { const s = l.at(-1) === '#' ? '#' : '.'; l.push(...Array(plus).fill(s)); }
  drawNiveaux();
  $('n-cadre').scrollLeft = 1e6;
};
$('n-etroit').onclick = () => { etapeNiveaux(); for (const l of niveauVu()) l.length = Math.max(editeur.r.colonnes, l.length - 10); drawNiveaux(); };
$('n-garder').onclick = () => {
  const { r, niveaux, garder } = editeur, i = niveaux.findIndex((n) => problemeNiveau(r, n));
  if (i >= 0) { editeur.courant = i; drawNiveaux(); $('n-erreur').textContent = `Niveau ${i + 1} : ${problemeNiveau(r, niveaux[i])}.`; return; }
  const texte = ecrirePlans(niveaux);
  if (texte.length > (r.max || 20000)) { $('n-erreur').textContent = 'Il y a trop de niveaux. Enlèves-en un, ou rends-les moins larges.'; return; }
  editeur.change = false;
  $('niveaux').close();
  garder(texte);
};
function quitterNiveaux() { // un dessin en cours n'est pas perdu par un clic de trop
  if (editeur.change && $('n-fermer').textContent !== 'Fermer sans garder ?') { $('n-fermer').textContent = 'Fermer sans garder ?'; setTimeout(() => { $('n-fermer').textContent = 'Fermer'; }, 4000); return; }
  $('n-fermer').textContent = 'Fermer';
  $('niveaux').close();
}
$('n-fermer').onclick = quitterNiveaux;
$('niveaux').oncancel = (e) => { e.preventDefault(); quitterNiveaux(); };
$('niveaux').onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return annulerNiveau(); }
  const b = !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key) && $('n-outils').children[e.key - 1];
  if (b) b.click();
};
