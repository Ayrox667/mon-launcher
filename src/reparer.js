// Réparer : revenir à la version d'avant, et préparer un message clair pour Claude
let repVue = 'jeu', repJeu = null, repEtat = null, repAvant = null, repOccupe = false;
const SOUCIS = {
  jeu: ["L'écran reste noir", 'Il se bloque', 'Il se ferme tout seul', 'Les touches ne marchent pas', "Il n'y a plus de son", 'Il est trop lent', 'Mon score ne se garde pas'],
  launcher: ['Il est lent', 'Un bouton ne fait rien', "Une page s'affiche mal", "Un jeu ne se lance pas", "La mise à jour ne s'installe pas"],
};
const reparables = (s) => s.games.filter((g) => !['site', 'boutique', 'group', 'projet', 'fichier', 'dossier', 'audio', 'video'].includes(g.type) && !g.inclus);
function ouvrirReparer(vue, id) {
  repVue = vue;
  if (id) repJeu = id;
  repAvant = null;
  $('r-info').textContent = '';
  ouvrirCentre('reparer');
  if (vue === 'launcher') chargerReparer();
}
async function chargerReparer() {
  repEtat = await launcher.reparerEtat();
  if (centre !== 'reparer') return;
  drawReparer();
  const r = await launcher.retourChercher();
  repAvant = r;
  if (centre === 'reparer') drawReparer();
}
// La version où il faut revenir : la dernière qui marchait, sinon celle d'avant le dernier changement
function versionAvant(g) {
  const v = g.versions || [], base = (n) => (n > 0 && Number.isInteger(v[n - 1].retour) ? base(v[n - 1].retour) : n), ici = base(v.length); // un retour a le contenu d'une version plus ancienne
  if (Number.isInteger(g.marche) && g.marche <= v.length) { const m = base(g.marche); if (m < ici) return { n: m, sure: true }; if (m === ici) return { n: ici - 1, marche: true }; }
  return { n: ici - 1 };
}
function drawReparer() {
  for (const b of document.querySelectorAll('[data-rvue]')) b.setAttribute('aria-pressed', b.dataset.rvue === repVue);
  $('r-jeu').hidden = repVue !== 'jeu';
  $('r-launcher').hidden = repVue !== 'launcher';
  return repVue === 'jeu' ? drawReparerJeu() : drawReparerLauncher();
}
function drawReparerJeu() {
  const list = reparables(current), g = list.find((x) => x.id === repJeu) || list.find((x) => x.erreur) || [...list].sort((a, b) => (b.last || 0) - (a.last || 0))[0];
  $('r-vide').hidden = !!g;
  $('r-un').hidden = !g;
  if (!g) return;
  repJeu = g.id;
  const cles = JSON.stringify(list.map((x) => [x.id, x.name]));
  if ($('r-choix').dataset.cles !== cles) { $('r-choix').dataset.cles = cles; $('r-choix').replaceChildren(...list.map((x) => new Option(x.name, x.id))); }
  $('r-choix').value = g.id;
  $('r-erreur').hidden = !g.erreur;
  $('r-erreur-texte').textContent = g.erreur?.texte.split('\n').slice(0, 4).join('\n') || '';
  const v = versionAvant(g), dernier = g.versions?.[v.n];
  $('r-retour').hidden = v.n < 0;
  $('r-retour').disabled = !!g.running;
  $('r-retour').textContent = v.sure ? 'Remettre la version qui marchait' : "Revenir à la version d'avant";
  $('r-avant-texte').textContent = !g.found ? 'Son fichier a disparu. Remets-le à sa place, ou ajoute le jeu à nouveau.'
    : v.n < 0 ? "Ce jeu n'a pas de version plus ancienne : il n'a pas été changé depuis le launcher."
      : `${v.sure ? "Le launcher sait quelle version marchait la dernière fois." : v.marche ? 'La version que tu as marchait la dernière fois.' : 'Tu enlèves le dernier changement.'}${dernier?.demande ? ` Le changement enlevé : « ${dernier.demande.slice(0, 120)} », ${dateCourte(dernier.date)}.` : ''} Rien n'est perdu : tu peux revenir en avant dans Versions.`;
  $('r-form').hidden = !g.code || !g.found;
  $('r-ferme').hidden = !!g.code || !g.found;
}
function drawReparerLauncher() {
  const e = repEtat, a = repAvant;
  $('r-l-avant').textContent = repOccupe ? $('r-l-avant').textContent : !a ? 'Je cherche la version d\'avant...' : a.error ? a.error
    : `Tu as la version ${current.version}. La version ${a.version}${a.date ? `, du ${new Date(a.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })},` : ''} ${a.marchait ? 'marchait sur cet ordinateur' : 'est celle juste avant'}. Le launcher se ferme, puis se rouvre tout seul. Tes jeux, tes documents et tes réglages sont gardés.`;
  $('r-l-retour').hidden = !a?.version;
  $('r-l-retour').disabled = repOccupe;
  $('r-l-retour').textContent = `Revenir à la version ${a?.version}`;
  $('r-l-evite').hidden = !e?.evite;
  $('r-l-evite-texte').textContent = `La version ${e?.evite} est mise de côté. Elle ne sera plus proposée, mais les suivantes oui.`;
  $('r-l-erreurs').hidden = !e?.erreurs.length;
  $('r-l-nombre').textContent = e?.erreurs.length > 1 ? `Les ${e.erreurs.length} dernières erreurs notées` : 'La dernière erreur notée';
  $('r-l-liste').textContent = (e?.erreurs || []).map((x) => `${new Date(x.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}, version ${x.version}${x.fois > 1 ? `, ${x.fois} fois` : ''}\n${x.texte}`).join('\n\n');
  $('r-l-code').hidden = !e?.lie;
}
for (const b of document.querySelectorAll('[data-rvue]')) b.onclick = () => ouvrirReparer(b.dataset.rvue);
for (const k of ['jeu', 'launcher']) $(`r-soucis-${k}`).append(...SOUCIS[k].map((t) => { const b = puce(t, () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true')); b.setAttribute('aria-pressed', false); return b; }));
const soucisDits = (k, zone) => [...[...$(`r-soucis-${k}`).querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent), zone.value.trim()].filter(Boolean).join('. ');
function viderSoucis(k, zone) { zone.value = ''; for (const b of $(`r-soucis-${k}`).children) b.setAttribute('aria-pressed', false); }
$('r-choix').onchange = () => { repJeu = $('r-choix').value; $('r-info').textContent = ''; drawReparer(); };
$('r-retour').onclick = async () => {
  const g = current.games.find((x) => x.id === repJeu), r = await launcher.aiRetour(repJeu, versionAvant(g).n);
  $('r-info').textContent = r.error || 'La version d\'avant est remise. Lance le jeu pour vérifier.';
};
$('r-essayer').onclick = async () => { const r = await launcher.play(repJeu); $('r-info').textContent = r.error || ''; };
$('r-form').onsubmit = async (e) => {
  e.preventDefault();
  const id = repJeu, g = current.games.find((x) => x.id === id), souci = soucisDits('jeu', $('r-texte'));
  if (!souci && !g.erreur) { $('r-info').textContent = 'Choisis ce qui ne va pas, ou écris-le.'; return; }
  const r = await launcher.aiAsk(id, `trouve pourquoi ça ne marche plus et répare-le, sans changer le reste.${souci ? `\n\nCe qui se passe : ${souci}.` : ''}${g.erreur ? `\n\nMessage d'erreur :\n${g.erreur.texte}` : ''}\n\nDis-moi aussi en une phrase simple d'où venait le problème.`);
  $('r-info').textContent = r.error || '';
  if (r.error) return;
  viderSoucis('jeu', $('r-texte'));
  current = await launcher.state();
  etapes(id);
};
$('r-l-retour').onclick = async () => {
  repOccupe = true;
  $('r-info').textContent = '';
  $('r-l-avant').textContent = 'Téléchargement...';
  drawReparer();
  let r = await launcher.retourPreparer();
  if (!r.error) { $('r-l-avant').textContent = 'Installation...'; r = await launcher.majInstall(); }
  if (r.ok) return;
  repOccupe = false;
  $('r-info').textContent = r.error;
  drawReparer();
};
launcher.onAvance((p) => { if (repOccupe) $('r-l-avant').textContent = `Téléchargement... ${p} %`; });
$('r-l-reprendre').onclick = async () => { const r = await launcher.retourReprendre(); $('r-info').textContent = r.version ? `La version ${r.version} est de nouveau proposée, en bas de l'écran.` : "Rien de plus récent pour l'instant."; repEtat = await launcher.reparerEtat(); drawReparer(); };
$('r-l-form').onsubmit = async (e) => {
  e.preventDefault();
  const souci = soucisDits('launcher', $('r-l-texte'));
  if (!souci && !repEtat?.erreurs.length) { $('r-info').textContent = 'Choisis ce qui ne va pas, ou écris-le.'; return; }
  const r = await launcher.reparerMessage(souci);
  $('r-info').textContent = r.error || 'Le message est copié. Claude s\'ouvre dans ton navigateur : colle le message, puis envoie.';
};
$('r-l-code').onclick = () => { // le dossier du launcher est relié : Claude reçoit les fichiers et le launcher vérifie sa réponse
  const souci = soucisDits('launcher', $('r-l-texte')), erreurs = (repEtat?.erreurs || []).slice(0, 3).map((x) => x.texte).join('\n\n');
  ouvrirCentre('launcher');
  $('i-sujet').value = 'autre';
  $('i-demande').value = `Trouve pourquoi le launcher a ce problème et répare-le, sans changer le reste.\n\nCe qui se passe : ${souci}${erreurs ? `\n\nLes erreurs notées :\n${erreurs}` : ''}`;
  $('i-demande').focus();
};
$('r-l-vider').onclick = async () => { await launcher.erreursVider(); repEtat = await launcher.reparerEtat(); drawReparer(); };
$('reparer-ouvrir').onclick = () => { $('perso').close(); ouvrirReparer('launcher'); };
$('reparer-jeu').onclick = () => { $('menu').hidePopover(); ouvrirReparer('jeu', selected); };
