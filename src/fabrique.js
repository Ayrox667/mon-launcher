// Créer un jeu : le jeu à gauche, l'assistante à droite. Claude s'ouvre dans le launcher et ses fichiers arrivent tout seuls dans le jeu.
const STYLES = [['Pixel', 'en pixels, comme les vieux jeux'], ['Dessin animé', 'dessin animé, avec des formes rondes et des couleurs vives'], ['Néon', 'néon : fond sombre et lignes qui brillent'], ['Papier', 'papier découpé, avec des ombres douces'], ['3D simple', 'en 3D simple, écrite sans bibliothèque externe']];
const PLUS = [['Un menu', 'Ajoute un menu au début, avec Jouer et les commandes.'], ['Plus difficile', 'Rends-le plus difficile petit à petit.'], ['Des sons', 'Ajoute des sons.'], ['Un niveau de plus', 'Ajoute un niveau de plus.'], ['Un boss', 'Ajoute un boss à la fin.'], ['Des bonus', 'Ajoute des bonus à ramasser, avec des effets différents.'], ['Plus beau', 'Rends-le plus beau, avec des animations et des particules.'], ['Meilleur score', 'Garde le meilleur score, même quand je ferme.']];
let fabId = localStorage.getItem('fabrique') || 'new', fabVue = 'demande', fabStyle = '', fabMontre = '', fabInfo = '', fabRecu = 0;
let vueClaude = null, aColler = false, urlClaude = '';
const dehors = () => localStorage.getItem('claudeDehors') === '1';
const fabJeux = () => current.games.filter((g) => g.type === 'web' && !g.inclus && g.category === 'jeux' && g.code && g.found).sort((a, b) => (b.last || 0) - (a.last || 0) || a.name.localeCompare(b.name, 'fr'));
const fabJeu = () => fabJeux().find((g) => g.id === fabId);
const enFabrique = () => centre === 'fabrique';
function dire(texte = '', bien) { fabInfo = texte; $('f-info').textContent = texte; $('f-info').classList.toggle('error', !bien); }
function ouvrirFabrique(id) {
  if (id) choisirJeu(id);
  ouvrirCentre('fabrique');
}
function choisirJeu(id) {
  if (id !== fabId) { quitterClaude(); fabVue = 'demande'; fabReg = null; $('f-texte').value = ''; }
  fabId = id;
  fabMontre = '';
  fabRecu = 0;
  localStorage.setItem('fabrique', id);
  dire();
}

// Le jeu
async function montrerVue(g) {
  const cle = g && !g.running ? `${g.id} ${g.versions?.length || 0} ${g.versions?.at(-1)?.date || 0}` : `vide ${g?.id || ''}`;
  if (cle === fabMontre) return;
  fabMontre = cle;
  $('f-ecran').replaceChildren();
  const r = g && !g.running ? await launcher.fabriqueVoir(g.id) : await launcher.fabriqueVoir(g?.id || 'new');
  if (fabMontre !== cle || !enFabrique()) return;
  if (g) lireReglages(g.id);
  if (r.error) return dire(r.error);
  if (!r.url) return;
  const vue = document.createElement('webview');
  vue.partition = `persist:${g.id}`;
  vue.setAttribute('allowpopups', '');
  vue.src = r.url;
  $('f-ecran').replaceChildren(vue);
  tailleVue();
}
// Le jeu garde une vraie taille d'écran, puis il est réduit pour tenir dans la page
function tailleVue() {
  const vue = $('f-ecran').firstElementChild, { clientWidth: w, clientHeight: h } = $('f-ecran');
  if (!vue || !w || !h) return;
  const k = Math.min(1, w / 1024, h / 640);
  vue.style.cssText = `width:${w / k}px;height:${h / k}px;transform:scale(${k})`;
}
new ResizeObserver(tailleVue).observe($('f-ecran'));

// Claude, dans le launcher
function quitterClaude() { vueClaude?.remove(); vueClaude = null; aColler = false; }
const prete = () => /^https:\/\/claude\.ai\/(new|chat\/)/.test(urlClaude);
function ouvrirClaude(url) {
  if (vueClaude && (!url || (urlClaude === url && url.includes('/chat/')))) return coller();
  if (vueClaude) { vueClaude.loadURL(url).catch(() => {}); return; }
  const vue = document.createElement('webview');
  vueClaude = vue;
  urlClaude = '';
  vue.partition = 'persist:claude';
  vue.setAttribute('allowpopups', '');
  vue.src = url || 'https://claude.ai/new';
  const suivre = (e) => { if (e.isMainFrame !== false) urlClaude = e.url; };
  vue.addEventListener('did-navigate', suivre);
  vue.addEventListener('did-navigate-in-page', (e) => { suivre(e); if (aColler) coller(); });
  vue.addEventListener('did-stop-loading', () => { if (aColler) coller(); });
  vue.addEventListener('did-fail-load', (e) => { if (e.isMainFrame && e.errorCode !== -3) dire("Claude ne s'ouvre pas. Vérifie ta connexion, ou utilise ton navigateur."); });
  $('f-claude').replaceChildren(vue);
}
// Met la demande dans la case de Claude. C'est toi qui l'envoies
let collage = null;
function coller() {
  clearTimeout(collage);
  collage = setTimeout(() => {
    if (!vueClaude || !aColler || !enFabrique() || document.querySelector('dialog[open]')) return;
    if (!prete()) return drawConsigne();
    aColler = false;
    vueClaude.focus();
    vueClaude.paste();
    drawConsigne();
  }, 1200);
}
function drawConsigne() {
  const mac = navigator.platform.startsWith('Mac'), a = current.attente, ici = a?.id === fabId;
  $('f-consigne').textContent = fabRecu ? (fabJeu() ? 'Ton jeu est prêt, à gauche. Tu peux demander autre chose à Claude.' : '') : aColler && vueClaude && urlClaude && !prete() ? 'Connecte-toi à Claude avec ton e-mail. Ta demande arrivera ensuite toute seule.'
    : aColler ? 'Claude s\'ouvre…'
      : ici ? `Ta demande est dans la case de Claude : appuie sur Entrée. Si la case est vide, clique dedans et fais ${mac ? '⌘V' : 'Ctrl+V'}. Quand il a fini, clique sur Télécharger ou sur Copier dans sa réponse : ton jeu arrive ici tout seul.`
        : 'Quand Claude a fini, clique sur Télécharger ou sur Copier dans sa réponse : le jeu arrive ici tout seul.';
  $('f-consigne').hidden = !$('f-consigne').textContent;
}

function drawFabrique() {
  const list = fabJeux(), g = fabJeu(), a = current.attente?.id === fabId ? current.attente : null;
  if (!g && fabId !== 'new') { choisirJeu('new'); }
  $('f-jeu').replaceChildren(new Option('Nouveau jeu', 'new'), ...list.map((x) => new Option(x.name, x.id)));
  $('f-jeu').value = fabId;
  const essai = essaiDe(g), n = g?.versions?.length || 0;
  for (const k of ['jouer', 'relancer', 'versions']) $(`f-${k}`).hidden = !g;
  $('f-jouer').disabled = $('f-relancer').disabled = !!g?.running;
  $('f-versions').textContent = n ? `${n + 1} versions` : 'Versions';
  $('f-vide').hidden = !!g && !g.running;
  $('f-vide-titre').textContent = g ? 'Ton jeu est ouvert en grand' : 'Ton jeu apparaîtra ici';
  $('f-vide-texte').textContent = g ? 'Ferme sa fenêtre pour continuer.' : 'Écris ton idée à droite. Claude crée le jeu, et tu y joues ici tout de suite.';
  $('f-erreur').hidden = !g?.erreur || g.running;
  $('f-erreur-texte').textContent = g?.erreur?.texte.split('\n')[0] || '';
  $('f-essai').hidden = !essai || !!g?.erreur || g.running;
  $('f-essai-texte').textContent = `Version ${n + 1} : ${g?.versions?.at(-1)?.demande || 'nouveau changement'}`;
  // L'assistante
  for (const b of document.querySelectorAll('[data-fvue]')) b.setAttribute('aria-pressed', b.dataset.fvue === fabVue);
  const regle = !!g && fabReg?.id === fabId && !!fabReg.list;
  if (fabVue === 'reglages' && !regle && fabReg) fabVue = 'demande';
  $('f-onglets').hidden = dehors() && !regle;
  document.querySelector('[data-fvue=reglages]').hidden = !regle;
  document.querySelector('[data-fvue=claude]').hidden = dehors();
  $('f-reglages').hidden = fabVue !== 'reglages' || !regle;
  $('f-modeles').hidden = !!g;
  $('f-demande').hidden = fabVue !== 'demande';
  $('f-chat').hidden = fabVue !== 'claude';
  $('f-question').textContent = g ? 'Que veux-tu changer ?' : 'Ou crée le tien avec Claude';
  $('f-texte').placeholder = g ? 'Les ennemis vont trop vite. Ajoute aussi trois vies.' : 'Un chat qui saute de toit en toit et attrape des poissons';
  $('f-neuf').hidden = !!g;
  $('f-plus').hidden = !g;
  $('f-envoyer').textContent = g ? 'Demander à Claude' : 'Créer avec Claude';
  $('f-dehors').textContent = dehors() ? 'Ouvrir Claude dans le launcher' : 'Utiliser mon navigateur à la place';
  $('f-attente').hidden = !a || fabVue !== 'demande' || !dehors();
  $('f-attente-texte').textContent = a?.refus ? "Le launcher n'a pas le droit de regarder dans tes téléchargements. Copie le code de Claude, puis clique sur « Prendre le code copié »."
    : `Dans la page de Claude, colle ta demande (${navigator.platform.startsWith('Mac') ? '⌘V' : 'Ctrl+V'}) et envoie-la. Télécharge ensuite son fichier : je le mettrai dans ton jeu.`;
  $('f-info').textContent = fabInfo;
  drawConsigne();
  montrerVue(g);
}
function fermerFabrique() { // en quittant la page : plus de son, et plus de mémoire prise pour rien
  if (!fabMontre && !vueClaude) return;
  fabMontre = '';
  $('f-ecran').replaceChildren();
  if (!current.attente) quitterClaude();
}

async function demander(options = {}) {
  await envoyerReglages();
  dire();
  const r = await launcher.fabriqueDemande(fabId, options.corriger ? '' : idee(), { ...options, dehors: dehors() });
  if (r.error) return dire(r.error);
  fabRecu = 0;
  $('f-texte').value = '';
  if (r.joint) { dire('Ton jeu est long : donne aussi son fichier à Claude, avec le bouton + dans sa page.'); launcher.aiShow(fabId); }
  if (dehors()) return render(await launcher.state());
  fabVue = 'claude';
  aColler = true;
  render(await launcher.state());
  ouvrirClaude(r.suite || 'https://claude.ai/new');
}
function idee() { // le texte, avec le style et les options choisis
  const texte = $('f-texte').value.trim();
  if (fabId !== 'new' || !texte) return texte;
  const plus = [...document.querySelectorAll('#f-options [aria-pressed=true]')].map((b) => b.dataset.option), style = STYLES.find(([n]) => n === fabStyle)?.[1];
  return [texte, style && `Style du dessin : ${style}.`, plus.length && `Ajoute aussi : ${plus.join(', ')}.`].filter(Boolean).join('\n\n');
}
const ecrire = (texte) => { $('f-texte').value = texte; $('f-texte').focus(); };
$('f-idees').replaceChildren(...IDEES.jeu.map(([nom, texte]) => puce(nom, () => ecrire(texte))));
$('f-styles').replaceChildren(...STYLES.map(([nom]) => { const b = puce(nom, () => { fabStyle = fabStyle === nom ? '' : nom; for (const x of $('f-styles').children) x.setAttribute('aria-pressed', x.textContent === fabStyle); }); b.setAttribute('aria-pressed', false); return b; }));
$('f-options').replaceChildren(...OPTIONS.jeu.map(([nom, texte]) => { const b = puce(nom, () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true')); b.dataset.option = texte; b.setAttribute('aria-pressed', false); return b; }));
$('f-changements').replaceChildren(...PLUS.map(([nom, texte]) => puce(nom, () => ecrire([$('f-texte').value.trim(), texte].filter(Boolean).join('\n')))));
$('fabrique-ouvrir').onclick = () => ouvrirFabrique();
$('l-fabrique').onclick = () => ouvrirFabrique(labo);
$('f-jeu').onchange = () => { choisirJeu($('f-jeu').value); render(); };
$('f-form').onsubmit = (e) => { e.preventDefault(); demander(); };
$('f-questions').onclick = () => demander({ questions: true });
$('f-reparer').onclick = () => demander({ corriger: true });
$('f-relancer').onclick = () => { fabMontre = ''; render(); };
$('f-jouer').onclick = async () => { await envoyerReglages(); $('f-ecran').replaceChildren(); const r = await launcher.play(fabId); if (r?.error) { dire(r.error); fabMontre = ''; render(); } };
$('f-versions').onclick = () => ouvrirLabo(fabId);
$('f-garder').onclick = () => launcher.aiGarder(fabId);
$('f-annuler').onclick = () => launcher.aiUndo(fabId);
$('f-copie').onclick = $('f-copie2').onclick = async () => recuFabrique(await launcher.fabriqueCopie(fabId));
$('f-choisir').onclick = async () => { const r = await launcher.fabriqueChoisir(fabId); if (r.error || r.id) recuFabrique(r); };
$('f-dehors').onclick = () => { localStorage.setItem('claudeDehors', dehors() ? '0' : '1'); fabVue = 'demande'; quitterClaude(); dire(); render(); };
for (const b of document.querySelectorAll('[data-fvue]')) b.onclick = () => { fabVue = b.dataset.fvue; render(); if (fabVue === 'claude' && !vueClaude) ouvrirClaude(fabJeu()?.discussion?.url); };

// Les modèles déjà prêts, et les réglages d'un jeu
let fabReg = null, envoi = null; // fabReg : { id, list }, list vaut null si le jeu n'a pas de réglages
const EMOJIS = { heros: '🐱 🐶 🦊 🐸 🐵 🦖 🤖 👻 🧙 🥷 🦸 🧑‍🚀', ennemi: '🦔 🐍 🦀 👾 🧟 🐝 🦂 🐲', piece: '⭐ 🪙 💎 🍓 🍕 🐟 🍀 🎵', voiture: '🏎️ 🚗 🚙 🛻 🚓 🚑 🏍️', vaisseau: '🚀 🛸 ✈️ 🦅 🐝 🐉', boss: '🐙 🐲 👹 🤖 🦈 🎃', arme: '🔥 ❄️ ⚡ 🗡️ 🍌 💣 🎵', objet: '🍪 🍕 💎 🐮 🎮 🧁 ⚽', chateau: '🏰 🏠 🏕️ 🎂 👑 🥚', sortie: '🏆 🚪 🌈 🏠 ⭐', cle_: '🗝️ 🔑 💳 🧲', tour1: '🏹 🔫 🐝 🧙', tour2: '❄️ 🧊 ⛄ 🕸️', tour3: '💣 ☄️ 🌋 🧨' };
addEventListener('load', async () => { const list = await launcher.fabriqueModeles(); $('f-choix').replaceChildren(...list.map((m) => {
  const b = noeud('button', { type: 'button', onclick: async () => {
    b.disabled = true;
    const r = await launcher.fabriqueModele(m.id);
    b.disabled = false;
    if (r.error) return dire(r.error);
    choisirJeu(r.id);
    fabVue = 'reglages';
    render(await launcher.state());
  } }, noeud('i', { textContent: m.dessin }), noeud('b', { textContent: m.nom }), noeud('span', { textContent: m.texte }));
  b.dataset.modele = m.id;
  return b;
})); });
async function lireReglages(id) {
  const r = await launcher.fabriqueReglages(id);
  if (id !== fabId) return;
  const list = r.list || null, pareil = fabReg?.id === id && JSON.stringify(fabReg.list) === JSON.stringify(list);
  fabReg = { id, list };
  if (!pareil && list) $('f-champs').replaceChildren(...[...list].sort((a, b) => (b.type === 'plan') - (a.type === 'plan')).map((x) => champReglage(id, x)));
  if (!pareil) drawFabrique();
}
function champReglage(id, r) {
  const regler = (val, attente = 500) => { // un petit délai : le jeu ne recommence pas à chaque lettre
    if (envoi && envoi.id !== id) envoyerReglages();
    envoi ??= { id, valeurs: {} };
    envoi.valeurs[r.cle] = val;
    clearTimeout(envoi.t);
    envoi.t = setTimeout(envoyerReglages, attente);
  };
  if (r.type === 'oui') { const i = noeud('input', { type: 'checkbox', checked: r.val, onchange: () => regler(i.checked, 0) }); return noeud('label', { className: 'f-champ f-oui' }, i, r.nom); }
  if (r.type === 'couleur') { const i = noeud('input', { type: 'color', value: r.val, oninput: () => regler(i.value) }); return noeud('label', { className: 'f-champ f-oui' }, i, r.nom); }
  if (r.type === 'nombre') { const n = noeud('output', { textContent: r.val }), i = noeud('input', { type: 'range', min: r.min, max: r.max, value: r.val, oninput: () => { n.textContent = i.value; regler(Number(i.value)); } }); return noeud('label', { className: 'f-champ f-nombre' }, r.nom, n, i); }
  if (r.type === 'plan') { // les niveaux se dessinent ; le texte reste là pour ceux qui préfèrent
    const zone = noeud('textarea', { value: r.val, maxLength: r.max || 20000, spellcheck: false, rows: 9, wrap: 'off', oninput: () => { if (zone.value.trim()) regler(zone.value, 900); } });
    zone.setAttribute('aria-label', `${r.nom}, en texte`);
    const dessinDe = (d) => { const v = envoi?.id === id && Object.hasOwn(envoi.valeurs, d) ? envoi.valeurs[d] : fabReg?.list?.find((x) => x.cle === d)?.val; return typeof v === 'string' ? v : d; };
    return noeud('div', { className: 'f-champ' }, noeud('span', { textContent: r.nom }), noeud('button', { type: 'button', className: 'bouton f-plan', textContent: 'Dessiner les niveaux', onclick: () => ouvrirNiveaux({ ...r, val: zone.value }, dessinDe, (texte) => { zone.value = texte; regler(texte, 0); }) }),
      noeud('details', {}, noeud('summary', { textContent: 'Les changer en texte' }), noeud('small', { textContent: `Un signe par case, une ligne vide entre deux niveaux. ${r.cases.map(([s, nom]) => `${s} ${nom.toLowerCase()}`).join(', ')}, . rien.` }), zone));
  }
  const i = noeud(r.type === 'long' ? 'textarea' : 'input', { value: r.val, maxLength: r.max || 200, spellcheck: false, oninput: () => { if (i.value.trim()) regler(i.value, 900); } });
  if (r.type === 'long') { i.rows = 9; i.wrap = 'off'; }
  const label = noeud('label', { className: 'f-champ' }, r.nom, ...(r.aide ? [noeud('small', { textContent: r.aide })] : []), i);
  if (!EMOJIS[r.cle]) return label;
  return noeud('div', { className: 'f-champ' }, label, noeud('div', { className: 'f-dessins' }, ...EMOJIS[r.cle].split(' ').map((x) => noeud('button', { type: 'button', textContent: x, onclick: () => { i.value = x; regler(x, 0); } }))));
}
async function envoyerReglages() {
  if (!envoi) return;
  const { id, valeurs, t } = envoi;
  clearTimeout(t);
  envoi = null;
  const r = await launcher.fabriqueRegler(id, valeurs);
  if (id !== fabId) return;
  if (r.error) return dire(r.error);
  dire();
  fabReg = { id, list: r.list };
  $('f-ecran').firstElementChild?.reload();
}
addEventListener('beforeunload', envoyerReglages);

// Un fichier de Claude vient d'arriver
async function recuFabrique(r) {
  if (r.refus) return dire('Google et Apple refusent d\'ouvrir leur connexion ici. Connecte-toi avec ton e-mail, ou utilise ton navigateur.');
  if (r.info) return dire(r.info, true);
  if (r.error) {
    dire(r.error);
    if (r.encore && vueClaude) { fabVue = 'claude'; aColler = true; render(); coller(); }
    return;
  }
  if (r.id !== fabId) { fabId = r.id; localStorage.setItem('fabrique', r.id); }
  dire();
  fabRecu = Date.now();
  aColler = false;
  if (urlClaude.includes('/chat/')) await launcher.fabriqueDiscussion(r.id, urlClaude.split(/[?#]/)[0]);
  render(await launcher.state());
}
