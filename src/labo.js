// Atelier IA : demander un changement, essayer la nouvelle version, corriger une erreur, retrouver une ancienne version
let labo = null; // id du jeu affiché
let trouveVu = ''; // réponse de Claude déjà montrée
const dateCourte = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const essaiDe = (g) => !!g?.versions?.at(-1)?.essai;

function puce(texte, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'puce';
  b.textContent = texte;
  b.onclick = () => action(b);
  return b;
}
const IDEES_LABO = {
  jeu: [['Plus difficile', 'Rends-le plus difficile petit à petit.'], ['Des sons', 'Ajoute des sons.'], ['Un niveau de plus', 'Ajoute un niveau de plus.'], ['Plus beau', 'Rends-le plus beau, avec des couleurs qui vont ensemble et des animations.'], ['Meilleur score', 'Garde le meilleur score, même quand je ferme.']],
  appli: [['Plus beau', 'Rends-la plus belle et plus claire, avec des couleurs qui vont ensemble.'], ['Mode sombre', 'Ajoute un thème sombre.'], ['Recherche', 'Ajoute une recherche.'], ['Raccourcis clavier', 'Ajoute des raccourcis clavier et montre-les dans une aide.']],
};
function ideesLabo(g) { // chaque idée s'ajoute à la demande
  $('l-idees').replaceChildren(...IDEES_LABO[g?.category === 'jeux' ? 'jeu' : 'appli'].map(([nom, texte]) => puce(nom, () => { $('l-demande').value = [$('l-demande').value.trim(), texte].filter(Boolean).join('\n'); $('l-demande').focus(); })));
}
function ouvrirLabo(id) {
  garderNotes();
  ouvert = centre = null;
  retourCentre = false;
  if (labo !== id) $('l-demande').value = '';
  selected = labo = id;
  $('l-info').textContent = '';
  ideesLabo(current.games.find((g) => g.id === id));
  if ($('dialog').open) $('dialog').close();
  render();
  $('labo').scrollTop = 0;
  $('l-demande').focus();
}
function ligneVersion(g, v, i, derniere) { // v : le changement qui a donné cette version ; rien pour la première
  const li = document.createElement('li'), text = document.createElement('div'), nom = document.createElement('b'), quoi = document.createElement('p'), date = document.createElement('small');
  nom.textContent = i ? `Version ${i + 1}` : "Version d'origine";
  quoi.textContent = !v ? g.creation || '' : Number.isInteger(v.retour) ? (v.retour ? `Retour à la version ${v.retour + 1}` : "Retour à la version d'origine") : v.demande || 'Changement sans demande écrite';
  date.textContent = v?.date ? dateCourte(v.date) : '';
  text.append(nom, quoi, date);
  li.append(text);
  if (derniere) {
    const ici = document.createElement('span');
    ici.className = 'actuelle';
    ici.textContent = v?.essai ? "À l'essai" : 'Actuelle';
    li.append(ici);
  } else {
    const b = document.createElement('button');
    b.className = 'bouton';
    b.textContent = 'Y revenir';
    b.setAttribute('aria-label', `Revenir à : ${nom.textContent}`);
    b.disabled = g.running;
    b.onclick = () => laboFait(launcher.aiRetour(g.id, i));
    li.append(b);
  }
  return li;
}
async function laboFait(promesse) {
  const r = await promesse;
  $('l-info').textContent = r?.error || '';
  return r;
}
function drawLabo() {
  const g = labo && current.games.find((x) => x.id === labo);
  if (labo && !g) labo = null;
  document.body.classList.toggle('en-labo', !!g);
  $('labo').hidden = !g;
  if (!g) return;
  const essai = essaiDe(g), versions = g.versions || [], attente = current.attente?.id === g.id ? current.attente : null;
  $('l-nom').textContent = g.name;
  $('l-resume').textContent = g.running ? 'En cours' : essai ? '' : 'Écris ce que tu veux changer : Claude modifie le jeu, tu essaies, puis tu décides.';
  $('l-lancer').textContent = g.running ? (g.category === 'jeux' ? 'En jeu' : 'Ouvert') : essai ? 'Essayer' : g.category === 'jeux' ? 'Jouer' : 'Ouvrir';
  $('l-lancer').classList.toggle('fort', essai);
  $('l-lancer').disabled = g.running || !g.found;
  $('l-essai').hidden = !essai;
  $('l-fabrique').hidden = g.type !== 'web' || g.inclus || g.category !== 'jeux';
  $('l-garder').disabled = $('l-jeter').disabled = g.running;
  $('l-erreur').hidden = !g.erreur || g.running;
  $('l-erreur-texte').textContent = g.erreur?.texte || '';
  $('l-envoyer').disabled = $('l-reponse').disabled = $('l-corriger').disabled = g.running;
  $('l-attente').hidden = !attente;
  if (attente) {
    $('l-attente-texte').textContent = attente.trouve ? `Trouvé dans tes téléchargements : ${attente.trouve.join(', ')}`
      : attente.refus ? "Le launcher n'a pas le droit de regarder dans tes téléchargements. Dépose le fichier de Claude toi-même." : "J'attends le fichier de Claude. Télécharge-le : je le trouverai tout seul.";
    $('l-regarder').textContent = attente.trouve ? 'Regarder le fichier' : 'Revoir les étapes';
  }
  $('l-versions').replaceChildren(...[null, ...versions].map((v, i) => ligneVersion(g, v, i, i === versions.length)).reverse());
}
$('l-retour').onclick = () => fermerProjet();
$('l-lancer').onclick = async () => {
  const id = labo, r = await laboFait(launcher.play(id));
  if (r?.error) { problem = { id, ...r }; render(); }
};
$('l-garder').onclick = () => laboFait(launcher.aiGarder(labo));
$('l-jeter').onclick = () => laboFait(launcher.aiUndo(labo));
async function etapes(id) { // la fenêtre qui explique comment envoyer les fichiers et rendre la réponse
  if (await preparerIa(id)) show('paste', current.attente?.id === id ? 'Demande copiée' : "Donner la réponse de l'IA");
}
$('l-form').onsubmit = async (e) => {
  e.preventDefault();
  const id = labo, r = await laboFait(launcher.aiAsk(id, $('l-demande').value));
  if (r.error) return;
  $('l-demande').value = '';
  current = await launcher.state();
  etapes(id);
};
$('l-corriger').onclick = async () => {
  const id = labo, r = await laboFait(launcher.aiCorriger(id));
  if (r.error) return;
  current = await launcher.state();
  etapes(id);
};
$('l-reponse').onclick = () => etapes(labo);
$('l-arreter').onclick = () => launcher.aiStop();
$('l-regarder').onclick = () => (current.attente?.trouve ? montrerTrouve() : etapes(labo));
// Le fichier de Claude vient d'arriver dans les téléchargements
async function montrerTrouve() {
  const { id } = current.attente;
  if (!(await preparerIa(id))) return;
  show('paste', "Donner la réponse de l'IA");
  review(await launcher.aiRecu(id));
}
function voirTrouve() {
  const a = current.attente, cle = a?.trouve ? `${a.id} ${a.numero}` : '';
  if (!cle || cle === trouveVu || enConsole) return;
  const libre = !document.querySelector('dialog[open]') || ($('dialog').open && !$('step-paste').hidden && aiTarget === a.id);
  if (!libre) return; // une autre fenêtre est ouverte : on attend qu'elle se ferme
  trouveVu = cle;
  if (enFabrique() && a.id === fabId) return launcher.fabriqueRecu(a.id).then(recuFabrique);
  montrerTrouve();
}
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => setTimeout(voirTrouve, 0));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (labo || centre) && !document.querySelector('dialog[open]') && !enConsole) fermerProjet(); });
