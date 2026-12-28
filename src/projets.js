// Page d'un projet : ses tâches, ses notes, et tout ce qu'il faut pour s'y mettre
let ouvert = null; // id du projet affiché
let notesVues = '', notesTimer = null;
const projetDe = (id) => current.games.find((g) => g.id === id && g.type === 'projet');
const pourLe = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const aFaireDe = (p) => p.taches.filter((t) => !t.fait).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.cree - b.cree);
const faire = (n) => (n ? `${n} tâche${n > 1 ? 's' : ''} à faire` : 'Rien à faire');
const auJour = () => cleJour(new Date());
function quandTache(d) {
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  return d === auJour() ? "aujourd'hui" : d === cleJour(demain) ? 'demain' : pourLe(d);
}
function resumeProjet(p) {
  const [t] = aFaireDe(p);
  return !t ? 'Rien à faire pour le moment.' : `${faire(aFaireDe(p).length)}. ${t.date ? `Pour ${/^\d/.test(quandTache(t.date)) ? 'le ' : ''}${quandTache(t.date)}` : 'Prochaine'} : ${t.texte}`;
}
function ouvrirProjet(id) {
  const p = projetDe(id);
  if (!p) return;
  selected = ouvert = id;
  labo = centre = null;
  notesVues = $('p-notes').value = p.notes;
  render();
  $('projet').scrollTop = 0;
  $('p-tache').focus();
}
async function garderNotes() {
  clearTimeout(notesTimer);
  notesTimer = null;
  const id = ouvert, texte = $('p-notes').value;
  if (!id || texte === notesVues) return;
  const avant = notesVues;
  notesVues = texte;
  const r = await launcher.projetNotes(id, texte, avant);
  if (r?.notes !== undefined && ouvert === id) { // l'autre ordinateur a écrit en même temps : les deux textes sont gardés
    if ($('p-notes').value === texte) $('p-notes').value = r.notes;
    notesVues = r.notes;
  }
}
function fermerProjet() {
  if (!ouvert && !labo && !centre) return;
  if (labo && retourCentre) return ouvrirCentre('modifier');
  garderNotes();
  ouvert = labo = centre = null;
  render();
}
function ligneTache(t) {
  const li = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input'), texte = document.createElement('span'), date = document.createElement('time'), x = document.createElement('button');
  box.type = 'checkbox';
  box.checked = t.fait;
  box.dataset.tache = t.id;
  box.onchange = () => launcher.projetTache(ouvert, { id: t.id, fait: box.checked });
  texte.textContent = t.texte;
  if (REPETITIONS[t.repete]) { const s = document.createElement('small'); s.textContent = ` ${REPETITIONS[t.repete]}`; texte.append(s); }
  label.append(box, texte);
  if (t.date) { date.textContent = quandTache(t.date); if (!t.fait && t.date <= auJour()) date.className = 'presse'; }
  x.textContent = 'Enlever';
  x.className = 'link';
  x.setAttribute('aria-label', `Enlever la tâche : ${t.texte}`);
  x.onclick = () => launcher.projetTache(ouvert, { id: t.id, enlever: true });
  li.className = t.fait ? 'fait' : '';
  li.append(label, date, x);
  return li;
}
function ligneMembre(g) {
  const li = document.createElement('li'), b = document.createElement('button'), text = document.createElement('span'), name = document.createElement('b'), label = document.createElement('small'), x = document.createElement('button');
  name.textContent = g.name;
  label.textContent = g.running ? 'En cours' : g.found ? g.label : 'Fichier introuvable';
  text.append(name, label);
  b.className = 'membre';
  b.dataset.membre = g.id;
  b.append(tileArt(g), text);
  b.onclick = async () => { const r = await launcher.play(g.id); if (r.media) playMedia(r.media); $('p-info').textContent = r.error || ''; };
  x.textContent = 'Enlever';
  x.className = 'link';
  x.title = 'Il reste dans ta bibliothèque';
  x.setAttribute('aria-label', `Enlever du projet : ${g.name}`);
  x.onclick = () => launcher.projetEnlever(ouvert, g.id);
  li.append(b, x);
  return li;
}
function drawProjet() {
  const p = ouvert && projetDe(ouvert);
  if (ouvert && !p) ouvert = null; // retiré, ici ou sur l'autre ordinateur
  document.body.classList.toggle('en-projet', !!p);
  $('projet').hidden = !p;
  if (!p) return;
  if (document.activeElement !== $('p-nom')) $('p-nom').value = p.name;
  $('p-resume').textContent = resumeProjet(p);
  const actif = document.activeElement?.dataset, faites = p.taches.filter((t) => t.fait).sort((a, b) => b.cree - a.cree);
  const garde = actif?.tache ? `[data-tache="${actif.tache}"]` : actif?.membre ? `[data-membre="${actif.membre}"]` : null;
  $('p-taches').replaceChildren(...aFaireDe(p).map(ligneTache), ...faites.map(ligneTache));
  const membres = p.members.map((id) => current.games.find((g) => g.id === id)).filter(Boolean);
  $('p-membres').replaceChildren(...membres.map(ligneMembre));
  if (garde) document.querySelector(garde)?.focus();
  $('p-vide').hidden = membres.length > 0;
  $('p-tout').disabled = !membres.length;
  if ($('p-notes').value === notesVues && p.notes !== notesVues) notesVues = $('p-notes').value = p.notes; // reçu de l'autre ordinateur
}
$('p-retour').onclick = fermerProjet;
$('p-nom').onkeydown = (e) => { if (e.key === 'Enter') $('p-nom').blur(); };
$('p-nom').onblur = () => { if (ouvert) launcher.rename(ouvert, $('p-nom').value); };
$('p-tout').onclick = $('tout').onclick = async () => {
  const id = selected, r = await launcher.play(id);
  if (r.media) playMedia(r.media);
  if (r.error) problem = { id, ...r };
  $('p-info').textContent = r.error || '';
  render(await launcher.state());
};
$('p-form').onsubmit = (e) => {
  e.preventDefault();
  if (!$('p-tache').value.trim()) return;
  const t = lireRepete($('p-tache').value);
  launcher.projetTache(ouvert, { texte: t.texte || $('p-tache').value, date: $('p-date').value || t.date, repete: t.repete });
  $('p-tache').value = $('p-date').value = '';
  $('p-tache').focus();
};
$('p-notes').oninput = () => { clearTimeout(notesTimer); notesTimer = setTimeout(garderNotes, 300); };
$('p-notes').onblur = garderNotes;
addEventListener('pagehide', garderNotes);
$('p-ajouter').onclick = () => add(ouvert);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ouvert && !document.querySelector('dialog[open]') && !enConsole) fermerProjet(); });

// Créer un projet
const nouveauProjet = () => { $('step-projet').reset(); show('projet', 'Nouveau projet'); $('projet-nom').focus(); };
$('nouveau-projet').onclick = $('add-projet').onclick = nouveauProjet;
$('step-projet').onsubmit = async (e) => {
  e.preventDefault();
  const r = await launcher.projetCreer($('projet-nom').value);
  await finish(r);
  if (r.id) ouvrirProjet(r.id);
};

// Espaces Jeux et Travail
for (const b of document.querySelectorAll('[data-espace]')) b.onclick = async () => {
  if (b.dataset.espace === current.config.espace) return fermerProjet();
  await garderNotes();
  ouvert = labo = centre = null;
  if (tab !== 'accueil') tab = 'tout';
  selected = null;
  problem = null;
  $('search').value = '';
  await launcher.espace(b.dataset.espace);
};
$('ou').onchange = () => launcher.ranger(selected, $('ou').value);
