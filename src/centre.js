// Centre IA : créer, modifier ses jeux et ses applis, et changer le launcher lui-même
let centre = null; // page affichée : creer, modifier ou launcher
let retourCentre = false; // l'atelier a été ouvert depuis le centre
let genreIa = 'jeu';
let chantier = null; // dossier du launcher et suivi GitHub
let suiviMinuteur = null;
const IDEES = {
  jeu: [['Course', "Un jeu de course vu du dessus : j'évite les autres voitures avec les flèches, et ça va de plus en plus vite."], ['Plateforme', 'Un jeu de plateforme avec trois niveaux, des pièces à ramasser et des ennemis à éviter.'],
    ['Casse-briques', 'Un casse-briques avec des bonus qui tombent et dix niveaux différents.'], ['Quiz', 'Un quiz de culture générale avec 30 questions, quatre réponses possibles et un score à la fin.'],
    ['Labyrinthe', 'Un labyrinthe différent à chaque partie, avec une clé à trouver avant de sortir.'], ['Tour de garde', 'Un jeu de défense : je place des tours pour arrêter des vagues d\'ennemis.'],
    ['Mots cachés', 'Un jeu où je devine un mot de cinq lettres en six essais, en français.'], ['Memory', 'Un memory avec trois tailles de grille et un chronomètre.']],
  appli: [['Minuteur de révision', 'Un minuteur pour réviser : 25 minutes de travail, 5 minutes de pause, et le nombre de séances du jour.'], ['Calcul de moyenne', 'Une appli pour calculer ma moyenne : mes matières, mes notes et leurs coefficients.'],
    ['Mon budget', 'Une appli pour suivre mon argent : ce qui entre, ce qui sort, et combien il me reste ce mois-ci.'], ['Carnet', 'Un carnet avec plusieurs pages, une recherche et des étiquettes de couleur.'],
    ['Suivi des habitudes', 'Une appli où je coche mes habitudes chaque jour et où je vois ma série en cours.'], ['Conjugaison', "Une appli pour m'entraîner à la conjugaison : elle me donne un verbe et un temps, puis corrige ma réponse."]],
};
const OPTIONS = {
  jeu: [['Sons', 'des sons'], ['Meilleur score', 'le meilleur score gardé même quand je ferme'], ['Difficulté', 'un choix entre facile, normal et difficile'], ['Manette', 'jouable à la manette aussi'], ['Deux joueurs', 'jouable à deux sur le même clavier']],
  appli: [['Clair et sombre', 'un thème clair et un thème sombre'], ['Imprimer', 'un bouton pour imprimer'], ['Exporter', 'un bouton pour tout enregistrer dans un fichier et le rouvrir'], ['Raccourcis clavier', 'des raccourcis clavier']],
};
const IDEES_LAUNCHER = [['style', 'Zoom sur les jeux', "Quand je passe la souris sur un jeu, son image grossit un peu, avec une ombre."], ['accueil', "L'heure sur l'accueil", "Sur la page d'accueil, affiche l'heure en grand à côté de « Bonjour »."],
  ['perso', 'Un nouveau thème', 'Ajoute un thème prêt « Galaxie » : fond violet très sombre et boutons roses.'], ['studio', 'Plus de couleurs', 'Ajoute 8 couleurs à la palette de Mon Studio Pixel, sans enlever les autres.']];

const PAGES = { fiche: () => drawFiche(), stats: () => drawLudique(), envies: () => drawEnvies(), agenda: () => drawAgenda(), concentration: () => drawConcentration(), cours: () => drawCours(), memos: () => drawMemos(), fabrique: () => drawFabrique(), reparer: () => drawReparer() }; // les autres pages du menu
function ouvrirCentre(page) {
  garderNotes();
  ouvert = labo = null;
  retourCentre = false;
  centre = page;
  $('i-info').textContent = '';
  if ($('dialog').open) $('dialog').close();
  render();
  $('centre').scrollTop = 0;
  if (page === 'launcher') voirChantier();
}
// Créer
function choisirGenre(genre) {
  genreIa = genre;
  for (const b of document.querySelectorAll('[data-genre]')) b.setAttribute('aria-pressed', b.dataset.genre === genre);
  $('ai-request').placeholder = genre === 'jeu' ? "Un jeu de course où j'évite des obstacles avec les flèches" : 'Une appli pour noter mes devoirs, avec la date et la matière';
  $('i-idees').replaceChildren(...IDEES[genre].map(([nom, texte]) => puce(nom, () => { $('ai-request').value = texte; $('ai-request').focus(); })));
  $('i-options').replaceChildren(...OPTIONS[genre].map(([nom, texte]) => {
    const b = puce(nom, () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    b.dataset.option = texte;
    b.setAttribute('aria-pressed', false);
    return b;
  }));
}
for (const b of document.querySelectorAll('[data-genre]')) b.onclick = () => choisirGenre(b.dataset.genre);
choisirGenre('jeu');
$('i-creer').onsubmit = async (e) => {
  e.preventDefault();
  await preparerIa('new');
  const texte = $('ai-request').value.trim(), options = [...document.querySelectorAll('#i-options [aria-pressed=true]')].map((b) => b.dataset.option);
  const r = await launcher.aiAsk('new', texte && options.length ? `${texte}\n\nAjoute aussi : ${options.join(', ')}.` : texte, genreIa);
  $('i-info').textContent = r.error || '';
  if (!r.error) show('paste', 'Demande copiée');
};
$('ai-skip').onclick = async () => { await preparerIa('new'); show('paste', "Donner la réponse de l'IA"); };
$('ai-chat').onclick = async () => { $('i-info').textContent = (await launcher.openClaude()).error || ''; };

// Modifier
function etatIa(g) {
  if (!g.code) return ['Programme fermé', ''];
  if (g.erreur) return ['Erreur à corriger', 'mal'];
  if (essaiDe(g)) return ["Nouvelle version à l'essai", 'bien'];
  const n = g.versions?.length || 0;
  return [n ? `${n + 1} versions` : g.label, ''];
}
function ligneIa(g) {
  const li = document.createElement('li'), b = document.createElement('button'), text = document.createElement('span'), nom = document.createElement('b'), small = document.createElement('small'), [etat, classe] = etatIa(g);
  b.className = 'membre';
  nom.textContent = g.name;
  small.textContent = etat;
  small.className = classe;
  text.append(nom, small);
  b.append(tileArt(g), text);
  b.onclick = async () => { await askAi(g.id); if (labo === g.id) retourCentre = true; };
  li.append(b);
  return li;
}
function changementsRecents() {
  return current.games.flatMap((g) => (g.versions || []).filter((v) => v.date).map((v) => ({ g, v }))).sort((a, b) => b.v.date - a.v.date).slice(0, 6).map(({ g, v }) => {
    const li = document.createElement('li'), b = document.createElement('button'), quoi = document.createElement('span'), small = document.createElement('small');
    quoi.textContent = Number.isInteger(v.retour) ? 'Retour à une ancienne version' : v.demande || 'Changement sans demande écrite';
    small.textContent = `${g.name}, ${dateCourte(v.date)}`;
    b.append(quoi, small);
    b.onclick = () => { ouvrirLabo(g.id); retourCentre = true; };
    li.append(b);
    return li;
  });
}
const rangIa = (g) => (!g.code ? 3 : g.erreur ? 0 : essaiDe(g) ? 1 : 2);

function drawCentre() {
  document.body.classList.toggle('en-centre', !!centre);
  $('centre').hidden = !centre || !!PAGES[centre];
  for (const k of Object.keys(PAGES)) $(k).hidden = centre !== k;
  if (centre !== 'fabrique') fermerFabrique();
  if (!centre) { clearTimeout(suiviMinuteur); return; }
  if (PAGES[centre]) { clearTimeout(suiviMinuteur); return PAGES[centre](); }
  for (const b of document.querySelectorAll('[data-centre]')) b.setAttribute('aria-pressed', b.dataset.centre === centre);
  for (const p of ['creer', 'modifier', 'launcher']) $(`i-${p}`).hidden = p !== centre;
  const a = current.attente;
  $('i-attente').hidden = !a;
  if (a) {
    const pour = a.id === 'new' ? 'ta création' : a.id === 'launcher' ? 'le launcher' : nameOf(a.id);
    $('i-attente-texte').textContent = a.trouve ? `Le fichier de Claude pour ${pour} est arrivé : ${a.trouve.join(', ')}`
      : a.refus ? "Le launcher n'a pas le droit de regarder dans tes téléchargements. Dépose le fichier de Claude toi-même." : `J'attends le fichier de Claude pour ${pour}. Télécharge-le : je le trouverai tout seul.`;
    $('i-regarder').textContent = a.trouve ? 'Regarder le fichier' : 'Revoir les étapes';
  }
  if (centre === 'modifier') {
    const list = current.games.filter((g) => aModifier(g) && g.found && !g.running).sort((x, y) => rangIa(x) - rangIa(y) || (y.last || 0) - (x.last || 0)), recents = changementsRecents();
    const vu = document.activeElement?.closest?.('#i-jeux') && [...$('i-jeux').querySelectorAll('button')].indexOf(document.activeElement);
    $('i-jeux').replaceChildren(...(list.length ? list.map(ligneIa) : [note("Rien à modifier pour l'instant. Ajoute un jeu, ou demande à Claude d'en créer un.")]));
    if (vu >= 0 && vu !== null) $('i-jeux').querySelectorAll('button')[vu]?.focus();
    $('i-recents').replaceChildren(...(recents.length ? recents : [note('Tes changements apparaîtront ici.')]));
  }
  if (centre === 'launcher') drawChantier();
}
$('c-modele').onclick = () => ouvrirFabrique();
$('c-blocs').onclick = async () => {
  const appli = current.games.find((g) => g.inclus === 'createur');
  if (!appli) return void ($('i-info').textContent = 'Remets « Mon Créateur de jeux » avec Ajouter, puis Les applis incluses.');
  const r = await launcher.play(appli.id);
  if (r?.error) $('i-info').textContent = r.error;
};
$('ai-home').onclick = () => ouvrirCentre(centre && !PAGES[centre] ? centre : 'creer');
for (const b of document.querySelectorAll('[data-centre]')) b.onclick = () => ouvrirCentre(b.dataset.centre);
$('i-arreter').onclick = () => launcher.aiStop();
$('i-regarder').onclick = async () => {
  if (current.attente?.trouve) return montrerTrouve();
  const id = current.attente?.id;
  if (id && await preparerIa(id)) show('paste', 'Demande copiée');
};

// Changer le launcher
async function voirChantier() {
  clearTimeout(suiviMinuteur);
  chantier = await launcher.chantierEtat(false);
  drawCentre();
  chantier = await launcher.chantierEtat(true);
  drawCentre();
  // Pendant une fabrication ou un envoi, on regarde de temps en temps
  if (centre === 'launcher' && (chantier.etape === 'pousser' || chantier.etape === 'valider' || chantier.suivi?.etat === 'encours')) suiviMinuteur = setTimeout(voirChantier, 90000);
}
const SUIVI = {
  encours: ['GitHub fabrique ta version', 'Compte environ 15 minutes. Tu peux fermer cette page.', ''],
  ok: ['Tout est publié', 'Quand tu rouvres le launcher, il te propose la nouvelle version.', 'bien'],
  arrete: ['La fabrication a été arrêtée', 'Un autre envoi est arrivé juste après, ou quelqu\'un a cliqué sur Cancel.', ''],
};
function drawChantier() {
  const c = chantier;
  if (!c) return;
  $('i-sans').hidden = !!c.dossier;
  $('i-avec').hidden = !c.dossier;
  if (!c.dossier) return;
  if (!$('i-sujet').options.length) $('i-sujet').append(...c.sujets.map(([k, titre]) => new Option(titre, k)));
  $('i-dossier').textContent = c.dossier;
  $('i-decale').hidden = !c.decale;
  const d = c.dernier, etapes = !!d && c.etape !== 'envoye';
  $('i-envoi').hidden = !etapes;
  if (etapes) {
    $('i-envoi-titre').textContent = c.etape === 'pousser' ? "Il reste à l'envoyer" : 'C\'est rangé dans ton dossier';
    $('i-envoi-quoi').textContent = `${d.version ? `Version ${d.version}. ` : ''}${d.noms.join(', ')}`;
    $('i-e1').hidden = c.etape === 'pousser';
  }
  const s = c.suivi;
  $('i-suivi').hidden = !s?.etat;
  if (s?.etat) {
    const tests = s.rates.filter((n) => n.startsWith('Tests')).map((n) => n.slice(7, -1));
    const [titre, texte, classe] = s.etat === 'rate' ? ['La fabrication a raté', `Rien n'est cassé : l'ancienne version reste en ligne. ${tests.length ? `Ce qui a raté : ${tests.join(', ')}.` : `Étape : ${s.rates.join(', ') || 'inconnue'}.`}`, 'mal'] : SUIVI[s.etat];
    $('i-suivi-titre').textContent = titre;
    $('i-suivi-titre').className = classe;
    $('i-suivi-texte').textContent = texte;
    $('i-suivi-quand').textContent = `${s.titre}, ${dateCourte(s.date)}`;
    $('i-reparer').hidden = s.etat !== 'rate';
  }
}
async function chantierFait(promesse) {
  const r = await promesse;
  $('i-info').textContent = r?.error || '';
  await voirChantier();
  return r;
}
$('i-idees-launcher').append(...IDEES_LAUNCHER.map(([sujet, nom, texte]) => puce(nom, () => { $('i-sujet').value = sujet; $('i-demande').value = texte; $('i-demande').focus(); })));
$('i-choisir').onclick = $('i-changer').onclick = () => chantierFait(launcher.chantierDossier());
$('i-cloner').onclick = $('i-pull').onclick = $('i-bureau').onclick = () => chantierFait(launcher.chantierOuvrir('bureau'));
$('i-voir').onclick = () => launcher.chantierOuvrir('dossier');
$('i-github').onclick = () => launcher.chantierOuvrir('github');
$('i-fait').onclick = () => voirChantier();
$('i-annuler').onclick = () => chantierFait(launcher.chantierAnnuler());
$('i-form').onsubmit = async (e) => {
  e.preventDefault();
  const r = await launcher.chantierDemande($('i-demande').value, $('i-sujet').value);
  $('i-info').textContent = r.error || '';
  if (r.error) return;
  current = await launcher.state();
  if (await preparerIa('launcher')) show('paste', 'Demande copiée');
};
$('i-reponse').onclick = async () => { if (await preparerIa('launcher')) show('paste', "Donner la réponse de l'IA"); };
$('i-reparer').onclick = () => {
  const { rates } = chantier.suivi;
  $('i-sujet').value = 'autre';
  $('i-demande').value = `La fabrication a raté sur GitHub (${rates.join(', ')}). Trouve pourquoi et corrige, sans enlever de test.\n\nVoici l'erreur, copiée sur GitHub :\n`;
  $('i-demande').focus();
  $('i-demande').setSelectionRange($('i-demande').value.length, $('i-demande').value.length);
  launcher.chantierOuvrir('github');
};
addEventListener('focus', () => { if (centre === 'launcher' && chantier?.dossier && ['valider', 'pousser'].includes(chantier.etape)) voirChantier(); }); // de retour de GitHub Desktop
