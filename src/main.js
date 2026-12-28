const { app, BrowserWindow, Notification, ipcMain, dialog, shell, protocol, clipboard, ClipboardItem, nativeImage, nativeTheme, net, screen } = require('electron');
const { spawn } = require('child_process');
const { randomUUID, createHash } = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../launcher.config.json');
const { TYPES, extensions, detect, findCommand, guessName } = require('./types');
const webgame = require('./webgame'), vues = require('./vues');
const { page, openWebGame, senderOf, vider, fenetre, devant } = webgame;
const { byKey, integrer } = require('./inclus');
const { atelier } = require('./atelier');
const modeles = require('./modeles');
const { sources, scan } = require('./apps');
const ai = require('./ai');
const { rappel } = require('./rappel');
const quotidien = require('./quotidien');
const boutiques = require('./boutiques');
const trophees = require('./trophees');
const chantier = require('./chantier');
const { mediaExtensions, mediaType, saveImage, serve } = require('./media');
const { checkUpdate, telecharger, newer } = require('./update');
const journal = require('./journal'), retour = require('./retour');
const maj = require('./maj');
const shortcut = require('./shortcut');
const reglages = require('./reglages');
const sauvegarde = require('./sauvegarde');
const rapide = require('./rapide');
const capture = require('./capture');
const { synchro, services, chercherDisque } = require('./synchro');

const privileges = { standard: true, secure: true, supportFetchAPI: true, stream: true };
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges }, { scheme: 'media', privileges }]);

let win;
let games = []; // tous les éléments : jeux, applis, sites et groupes
let installed = [];
let perso = {}; // nom, couleur, logo et fond choisis par l'utilisateur
let masques = {}; // applis incluses retirées : clé -> id, pour retrouver leurs documents
let update = null;
let miseAJour = null; // fichier vérifié, prêt à être installé
let sauvee = null; // date de la dernière sauvegarde
let restauree = false; // on vient de remettre une sauvegarde
let occupe = false; // sauvegarde en cours : rien ne doit s'ouvrir
let verrou = false; // la synchro lit ou écrit des documents
let finSansSynchro = false; // le launcher redémarre ou se met à jour
let toucheOk = true;
let photoOk = true;
let consoleMode = false; // affichage en grand, à la manette
let autoDate = null; // dernière sauvegarde automatique
let dossierSauvegardes = null; // choisi par l'utilisateur
let atelierLauncher = {}; // dossier du launcher et dernier changement, pour le modifier avec l'IA
let monQuotidien = quotidien.nettoyer(); // cours, moyennes et pense-bêtes
let rappelVu = null; // rappels déjà montrés aujourd'hui
let avant = null; // version utilisée la dernière fois
let ready = false; // interface affichée
let asked = shortcut.fromArgs(process.argv); // élément demandé par un raccourci du bureau
const running = new Map(); // id du jeu -> heure jusqu'où son temps est compté
const imagesDir = () => path.join(app.getPath('userData'), 'images');
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function load() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { /* premier lancement */ }
  games = (saved.games || []).map((g) => ({ category: 'jeux', ...g }));
  perso = saved.perso || {};
  const bons = reglages.nettoyer(perso); // un réglage abîmé ne doit pas empêcher de démarrer
  for (const k of ['couleur', 'couleurT', ...Object.keys(reglages.DEFAUTS)]) if (!(k in bons)) delete perso[k];
  masques = saved.masques || {};
  avant = saved.version;
  sauvee = saved.sauvegarde || null;
  restauree = !!saved.restauree;
  autoDate = saved.sauvegardeAuto || null;
  dossierSauvegardes = saved.dossierSauvegardes || null;
  atelierLauncher = saved.atelierLauncher || {};
  rappelVu = saved.rappelVu || null;
  monQuotidien = quotidien.nettoyer(saved.quotidien);
  if (!saved.games && saved.gamePath) add(saved.gamePath); // réglages de la première version
}
function save() {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  const tmp = `${settingsFile()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ games, perso, masques, version: app.getVersion(), sauvegarde: sauvee, sauvegardeAuto: autoDate, dossierSauvegardes, atelierLauncher, rappelVu, quotidien: monQuotidien }, null, 2));
  fs.renameSync(tmp, settingsFile());
  partage.bouge();
}
// Même launcher sur plusieurs ordinateurs
const partage = synchro({
  userData: () => app.getPath('userData'), documents: () => app.getPath('documents'), images: () => imagesDir(), versions: (id) => versionsDir(id),
  version: app.getVersion(), plateforme: { win32: 'Windows', darwin: 'Mac' }[process.platform] || 'Linux', ai,
  games: () => games, masques: () => masques, running: (id) => running.has(id), joue: () => running.size > 0,
  save, push: () => push(), page, inserer: (item) => insert(item, true), retirer, dossierNeuf: newFolder, enleverImage: (item) => dropImages(item),
  verrou: async (fn) => {
    while (occupe || verrou) await new Promise((r) => setTimeout(r, 100));
    verrou = true;
    try { return await fn(); } finally { verrou = false; }
  },
  mettreImage: (item, target, data, ext) => {
    const own = item === perso, name = `${target}-${Date.now()}`;
    fs.mkdirSync(imagesDir(), { recursive: true });
    const file = path.join(imagesDir(), `${name}.${ext}`);
    fs.writeFileSync(file, data);
    const thumb = own ? null : saveImage(file, imagesDir(), `${name}-m`, THUMB);
    if (!own && !thumb) { fs.rmSync(file, { force: true }); return false; }
    dropImages(item, own ? [target] : undefined);
    item[own ? target : 'image'] = path.basename(file);
    if (thumb) item.thumb = thumb;
    return true;
  },
  remettre: (key) => {
    const id = masques[key];
    delete masques[key];
    games = integrer(games, masques);
    const game = games.find((g) => g.inclus === key);
    if (game && id) game.id = id;
    return game;
  },
  redevenir: (game) => { Object.assign(game, { inclus: game.origine, path: byKey(game.origine).path }); delete game.origine; delete game.versions; delete game.marche; },
});
ipcMain.handle('synchroServices', async () => { await chercherDisque(); return services(); });
ipcMain.handle('synchroInstaller', () => shell.openExternal('https://www.google.com/drive/download/').then(() => {}, () => {}));
ipcMain.handle('synchroMaintenant', () => partage.lancer());
ipcMain.handle('synchroArreter', () => partage.arreter());
ipcMain.handle('synchroOuvrir', () => { const { dossier } = partage.etat(); if (dossier) return shell.openPath(dossier).then(() => {}); });
ipcMain.handle('synchroActiver', async (_e, service) => {
  await chercherDisque();
  let dir = services().find((s) => s.nom === service)?.dir;
  if (service && !dir) return { error: 'Google Drive est introuvable. Ouvre-le, connecte-toi, puis réessaie.' };
  if (!dir) {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis ton dossier partagé', properties: ['openDirectory', 'createDirectory'] });
    if (canceled) return {};
    dir = filePaths[0];
  }
  try { fs.accessSync(dir, fs.constants.W_OK); } catch { return { error: "Le launcher n'a pas le droit d'écrire dans ce dossier." }; }
  const r = await seul(async () => { // d'abord une copie de tout, au cas où
    fs.mkdirSync(sauveDir(), { recursive: true });
    await copie(path.join(sauveDir(), nomSauvegarde(`avant synchro ${Date.now() % 1e6}`)));
    return {};
  });
  return r.error ? r : { ...await partage.activer(dir), ok: true };
});

function insert(item, recu) {
  const entry = { id: randomUUID(), seconds: 0, last: null, ...item };
  if (!recu && perso.espace !== 'travail' && ['applis', 'sites', 'groupes'].includes(entry.category) && ouDe(entry) !== 'jeux') entry.espace = 'jeux'; // ajouté depuis l'espace Jeux : il y reste
  games.push(entry);
  save();
  return entry;
}
function add(file, category = 'jeux') {
  const existing = games.find((g) => g.path === file);
  if (existing) return existing;
  return insert({ name: guessName(file), path: file, type: category === 'medias' ? mediaType(file) : detect(file), category });
}
function addSite(address, name) {
  let url;
  const text = String(address).trim();
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { /* vérifié ci-dessous */ }
  if (!url || !/^https?:$/.test(url.protocol) || !/\.|^localhost$/.test(url.hostname)) {
    return { error: "Cette adresse n'est pas valable. Exemple : youtube.com" };
  }
  const existing = games.find((g) => g.path === url.href);
  if (existing) return { id: existing.id };
  const { id } = insert({ name: String(name).trim().slice(0, 60) || url.hostname.replace(/^www\./, ''),
    path: url.href, type: 'site', category: 'sites' });
  push();
  return { id };
}
function saveGroup({ id, name, members }) {
  members = games.filter((g) => !['group', 'projet'].includes(g.type) && members.includes(g.id)).map((g) => g.id);
  if (!members.length) return { error: 'Coche au moins un élément.' };
  name = String(name).trim().slice(0, 60) || 'Mon groupe';
  let group = games.find((g) => g.id === id && g.type === 'group');
  if (group) { Object.assign(group, { name, members }); save(); }
  else group = insert({ name, members, type: 'group', category: 'groupes' });
  push();
  return { id: group.id };
}

// Projets : des éléments à ouvrir ensemble, des tâches et des notes
const projet = (id) => games.find((g) => g.id === id && g.type === 'projet');
const change = () => { save(); push(); return {}; };
ipcMain.handle('projetCreer', (_e, name) => {
  if (!String(name).trim()) return { error: 'Donne un nom à ton projet.' };
  const { id } = insert({ name: String(name).trim().slice(0, 60), type: 'projet', category: 'projets', members: [], taches: [], notes: '' });
  push();
  return { id };
});
ipcMain.handle('projetAjouter', (_e, id, ids) => {
  const p = projet(id);
  if (!p) return {};
  p.members = [...new Set([...p.members, ...games.filter((g) => g.type !== 'projet' && [ids].flat().includes(g.id)).map((g) => g.id)])];
  return change();
});
ipcMain.handle('projetEnlever', (_e, id, membre) => {
  const p = projet(id);
  if (p) p.members = p.members.filter((m) => m !== membre);
  return change();
});
const dateOk = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? d : null);
function ajouterTache(p, t) {
  if (String(t.texte).trim()) p.taches.push({ id: randomUUID(), texte: String(t.texte).trim().slice(0, 200), fait: false, date: dateOk(t.date) || (quotidien.REPETE.includes(t.repete) ? jour() : null), cree: Date.now(), ...(quotidien.REPETE.includes(t.repete) && { repete: t.repete }) });
}
ipcMain.handle('projetTache', (_e, id, t) => {
  const p = projet(id), old = p?.taches.find((x) => x.id === t.id);
  if (!p) return {};
  if (t.enlever) p.taches = p.taches.filter((x) => x !== old);
  else if (old) {
    if ('fait' in t) quotidien.cocher(p, old, !!t.fait);
    if ('date' in t) { old.date = dateOk(t.date); delete old.jourMois; }
    if ('repete' in t) {
      delete old.jourMois;
      if (quotidien.REPETE.includes(t.repete)) { old.repete = t.repete; old.date ||= jour(); } else delete old.repete;
    }
  }
  else ajouterTache(p, t);
  return change();
});
ipcMain.handle('quotidien', (_e, quoi, x) => { const r = quotidien.changer(monQuotidien, quoi, x || {}); if (!r.error) change(); return r; });
// Sans projet choisi, la tâche va dans « Mes tâches »
ipcMain.handle('tacheRapide', (_e, id, t) => {
  if (!String(t?.texte || '').trim()) return { error: 'Écris ta tâche.' };
  const p = projet(id) || games.find((g) => g.type === 'projet' && g.name === 'Mes tâches') || projet(insert({ name: 'Mes tâches', type: 'projet', category: 'projets', members: [], taches: [], notes: '' }).id);
  ajouterTache(p, t);
  return change();
});
const montrerPage = (ouvrir) => { win?.restore(); win?.show(); win?.focus(); push({ ouvrir }); }; // un clic sur une notification
// Concentration : les jeux sont bloqués jusqu'à la pause, et le temps passé va au projet
let concentration = null;
function compterSeance() {
  const c = concentration, p = c?.etape === 'travail' && projet(c.projet), s = c && Math.round((Math.min(Date.now(), c.fin) - c.debut) / 1000);
  if (!p || s < 30) return;
  p.seconds = (p.seconds || 0) + s;
  p.jours = { ...p.jours, [jour()]: (p.jours?.[jour()] || 0) + s };
  p.last = Date.now();
}
ipcMain.handle('concentrer', (_e, id, minutes) => {
  if (![15, 25, 45, 60].includes(minutes)) return { error: 'Choisis une durée.' };
  compterSeance();
  concentration = { projet: projet(id)?.id || null, minutes, etape: 'travail', debut: Date.now(), fin: Date.now() + minutes * 60000 };
  perso.espace = 'travail';
  return change();
});
ipcMain.handle('concentrerStop', () => { compterSeance(); concentration = null; return change(); });
setInterval(() => {
  const c = concentration;
  if (!c || Date.now() < c.fin) return;
  if (c.etape === 'travail') {
    compterSeance();
    const pause = c.minutes > 30 ? 10 : 5;
    concentration = { ...c, etape: 'pause', debut: Date.now(), fin: Date.now() + pause * 60000 };
    prevenir('Séance terminée', `Bien joué. Prends ${pause} minutes de pause.`, () => montrerPage('concentration'));
  } else {
    concentration = null;
    prevenir('La pause est finie', 'Tu peux commencer une autre séance.', () => montrerPage('concentration'));
  }
  change();
}, 1000);
app.on('before-quit', () => { if (concentration?.etape === 'travail') { compterSeance(); concentration = null; save(); } });
function rappeler() {
  const r = perso.rappels !== false && rappel(games, new Date(), rappelVu);
  if (!r) return;
  rappelVu = r.vu;
  save();
  prevenir(r.titre, r.texte, () => montrerPage('agenda'));
}
ipcMain.handle('projetNotes', (_e, id, texte, avant) => {
  const p = projet(id);
  if (!p) return {};
  texte = String(texte).slice(0, 100000);
  const croise = p.notes !== avant && p.notes !== texte; // l'autre ordinateur a changé les notes pendant qu'on écrivait
  p.notes = croise ? `${texte}\n\n--- Écrit sur l'autre ordinateur ---\n${p.notes}` : texte;
  save();
  return croise ? { notes: p.notes } : {};
});

// Magasins de jeux et applis de joueurs : ils vont avec les jeux
const POUR_JOUER = /\b(steam|epic games|gog|battle\.?net|ubisoft|ea app|riot|minecraft|roblox|xbox|discord|prism|curseforge|geforce|playstation|twitch)\b/i;
// Espaces : chaque élément est dans un seul. Où se montre chaque élément, si l'utilisateur n'a rien choisi
const ESPACES = ['jeux', 'travail', 'deux'];
function ouDe(g) {
  if (ESPACES.includes(g.espace)) return g.espace;
  if (['jeux', 'medias'].includes(g.category)) return 'jeux';
  if (['studio', 'createur'].includes(g.inclus || g.origine)) return 'jeux'; // ils servent à faire des jeux
  if (['applis', 'sites'].includes(g.category)) return POUR_JOUER.test(g.name) ? 'jeux' : 'travail';
  if (g.type === 'group' && g.members.some((id) => { const x = games.find((y) => y.id === id); return x && x.type !== 'group' && ouDe(x) === 'jeux'; })) return 'jeux';
  return 'travail';
}
ipcMain.handle('espace', (_e, espace) => { if (espace === 'jeux' && concentration?.etape === 'travail') return; Object.assign(perso, reglages.nettoyer({ espace })); save(); push(); });
ipcMain.handle('ranger', (_e, id, ou) => {
  const g = games.find((x) => x.id === id);
  if (g && ESPACES.includes(ou)) { delete g.espace; if (ouDe(g) !== ou) g.espace = ou; save(); }
  push();
});
// Où on en est dans un jeu
const STATUTS = ['afaire', 'encours', 'termine'];
ipcMain.handle('statut', (_e, id, statut) => {
  const g = games.find((x) => x.id === id && x.category === 'jeux');
  if (g) { if (STATUTS.includes(statut)) g.statut = statut; else delete g.statut; verifierTrophees(); save(); }
  push();
});
// La page d'un jeu : étoiles, astuces et objectifs
ipcMain.handle('fiche', (_e, id, patch) => {
  const g = games.find((x) => x.id === id && x.category === 'jeux'), { etoiles, astuces, but } = patch || {};
  if (!g) return;
  if (Number.isInteger(etoiles)) { if (etoiles >= 1 && etoiles <= 5) g.etoiles = etoiles; else delete g.etoiles; }
  if (typeof astuces === 'string') { if (astuces.trim()) g.astuces = astuces.slice(0, 20000); else delete g.astuces; }
  if (but) {
    g.buts = Array.isArray(g.buts) ? g.buts : [];
    const old = g.buts.find((b) => b.id === but.id), texte = String(but.texte ?? '').trim().slice(0, 200);
    if (!old && texte && g.buts.length < 200) g.buts.push({ id: randomUUID(), texte, fait: false });
    else if (old && but.enlever) g.buts = g.buts.filter((b) => b !== old);
    else if (old && 'fait' in but) old.fait = !!but.fait;
  }
  save();
  push();
});
// La couleur et le fond viennent de l'espace affiché
const cleEspace = (k, espace = perso.espace) => (espace === 'travail' && reglages.PAR_ESPACE.includes(k) ? `${k}T` : k);
function configVue() {
  const tout = { ...reglages.DEFAUTS, ...perso, couleur: perso.couleur || config.couleur, couleurT: perso.couleurT || '#4c8df6' };
  return { ...tout, nom: perso.nom || config.nom, logo: perso.logo, ...Object.fromEntries(reglages.PAR_ESPACE.map((k) => [k, tout[cleEspace(k)]])) };
}

const LABELS = { site: 'Site web', group: 'Groupe', projet: 'Projet', audio: 'Musique', video: 'Vidéo', dossier: 'Dossier' };
const GENRES = { PDF: ['pdf'], Word: ['doc', 'docx', 'odt', 'rtf', 'pages'], Excel: ['xls', 'xlsx', 'ods', 'csv', 'numbers'], PowerPoint: ['ppt', 'pptx', 'odp', 'key'], Image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg'], Texte: ['txt', 'md'], Archive: ['zip', 'rar', '7z'] };
const extDe = (g) => path.extname(g.path || '').slice(1).toLowerCase();
const labelDe = (g) => (g.type === 'fichier' ? Object.keys(GENRES).find((k) => GENRES[k].includes(extDe(g))) || 'Document' : LABELS[g.type]);
const estDocument = (g) => g?.type === 'fichier' || g?.type === 'dossier';
const ownIcon = (g) => byKey(g.inclus || g.origine)?.icone;
const exists = (g) => g.type === 'site' || g.type === 'boutique' || g.type === 'projet' || (g.type === 'group' ? g.members.length > 0 : fs.existsSync(g.path));

const state = () => ({
  config: configVue(),
  touches: rapide.TOUCHES, toucheOk, touchesPhoto: capture.TOUCHES, photoOk, sauvee, autoDate, dossierSauvegardes: sauveDir(),
  version: app.getVersion(), mac: process.platform === 'darwin',
  concentration, quotidien: monQuotidien, trophees: lesTrophees(), masques: Object.keys(masques).length, synchro: partage.etat(),
  attente: attente && { id: attente.id, refus: attente.refus, numero: attente.numero, trouve: attente.fichiers?.map((f) => path.basename(f)) },
  games: games.map((g) => ({ ...g, icone: ownIcon(g), texte: byKey(g.inclus || g.origine)?.texte, ou: ouDe(g), ...(g.type === 'fichier' && { sigle: extDe(g).slice(0, 4).toUpperCase() }), code: !['site', 'boutique'].includes(g.type) && !estDocument(g) && ai.modifiable(g.path), label: g.inclus ? 'Incluse' : g.type === 'boutique' ? `Jeu ${g.boutique}` : labelDe(g) || TYPES[g.type]?.label || '?', found: exists(g), running: running.has(g.id), captures: g.captures ? capture.lister(captureDir(g)).length : 0 })),
});
function push(extra) {
  if (win && !win.isDestroyed()) win.webContents.send('state', { ...state(), ...extra });
}

// Temps de jeu : compté chaque minute et rangé par jour, pour ne rien perdre si l'ordinateur s'éteint
const jour = (d = new Date()) => { const n = (v) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}`; };
const debuts = new Map(); // id du jeu -> heure de son ouverture
function compter(game) {
  const now = Date.now(), passe = now - running.get(game.id);
  const s = Math.round((passe > 150000 ? 60000 : passe) / 1000); // ordinateur en veille : ça ne compte pas
  running.set(game.id, now);
  if (s <= 0) return;
  game.seconds += s;
  game.jours = { ...game.jours, [jour()]: (game.jours?.[jour()] || 0) + s };
}
const compterTout = () => { for (const g of games) if (running.has(g.id)) compter(g); };
setInterval(() => { if (running.size) { compterTout(); verifierTrophees(); verifierLimite(); save(); } }, 60000);
// Trophées : ce qui vient d'être gagné est daté et annoncé
const lesTrophees = () => trophees.calculer(games, monQuotidien.trophees, (g) => (g.captures ? capture.lister(captureDir(g)).length : 0));
function verifierTrophees(discret) {
  const neufs = lesTrophees().filter((t) => t.gagne && !t.date);
  for (const t of neufs) monQuotidien.trophees[t.id] = discret ? 1 : Date.now(); // 1 : gagné avant, on ne sait pas quand
  if (neufs.length) save();
  if (neufs.length && !discret && perso.annonces !== false) prevenir(neufs.length > 1 ? `${neufs.length} trophées gagnés` : `Trophée : ${neufs[0].nom}`, neufs.length > 1 ? neufs.map((t) => t.nom).join(', ') : neufs[0].texte, () => montrerPage('stats'));
}
// Limite de temps par jour : un message 10 minutes avant, un autre à la fin. Le jeu n'est jamais fermé.
let limiteDite = {};
function verifierLimite() {
  const max = (perso.limite || 0) * 60, joue = games.reduce((n, g) => n + (g.category === 'jeux' ? g.jours?.[jour()] || 0 : 0), 0);
  if (!max || !games.some((g) => g.category === 'jeux' && running.has(g.id))) return;
  if (limiteDite.jour !== jour() || limiteDite.max !== max) limiteDite = { jour: jour(), max };
  if (joue >= max && !limiteDite.fin) { limiteDite.fin = limiteDite.bientot = true; prevenir('Limite de jeu atteinte', "Tu as joué autant que prévu aujourd'hui. Pense à enregistrer ta partie.", () => montrerPage('stats')); }
  else if (joue >= max - 600 && !limiteDite.bientot) { limiteDite.bientot = true; prevenir('Bientôt la fin', `Encore ${Math.max(1, Math.round((max - joue) / 60))} min avant ta limite de jeu.`); }
}
app.on('before-quit', () => { if (running.size) { compterTout(); save(); } });
// La touche des captures n'est prise que pendant une partie
const reglerPhoto = () => { photoOk = capture.regler(perso.photo ?? reglages.DEFAUTS.photo, running.size > 0, photo); };

function started(game) {
  running.set(game.id, Date.now());
  debuts.set(game.id, Date.now());
  delete game.erreur;
  reglerPhoto();
  game.last = Date.now();
  save();
  push();
  if (!game.inclus && !game.origine && perso.reduire !== false && !(consoleMode && process.platform === 'darwin')) win?.minimize(); // une appli incluse s'ouvre par-dessus
}
function stopped(game, error) {
  if (!running.has(game.id)) return;
  compter(game);
  verifierTrophees();
  verifierLimite();
  running.delete(game.id);
  if (error || game.erreur) { if (game.marche === (game.versions?.length || 0)) delete game.marche; } else if (Date.now() - debuts.get(game.id) > 30000) game.marche = game.versions?.length || 0; // cette version marche
  reglerPhoto();
  save();
  setTimeout(() => partage.lancer(), 1500); // ce qui vient d'être fait part tout de suite
  push(error && { error, errorId: game.id });
  // Fermer Discord ne doit pas ramener le launcher : seulement la fin du dernier jeu.
  const playing = games.some((g) => g.category === 'jeux' && running.has(g.id));
  if (!win || win.isDestroyed() || playing) return;
  if (consoleMode) { win.restore(); win.setFullScreen(true); win.show(); win.focus(); } // la manette reprend la main
  else if (game.category === 'jeux') win.restore();
}

async function openWithSystem(game) {
  const error = await shell.openPath(game.path);
  if (error) return { error };
  game.last = Date.now();
  save();
  return {};
}

function lastLine(file) {
  try { return fs.readFileSync(file, 'utf8').trim().split('\n').pop().slice(0, 200); } catch { return ''; }
}

const erreurDe = (log, game) => { try { return ai.nettoyerErreur(fs.readFileSync(log, 'utf8').slice(-20000), path.dirname(game.path)); } catch { return ''; } };
async function openGroup(group) {
  const errors = [];
  let media;
  for (const id of group.members) {
    const { error, media: m } = await play(id);
    media ??= m;
    if (error) errors.push(`${games.find((g) => g.id === id)?.name} : ${error}`);
  }
  group.last = Date.now();
  save();
  if (errors.length) win?.restore();
  return { media, ...(errors.length && { error: errors.join(' ') }) };
}

async function play(id) {
  const game = games.find((g) => g.id === id);
  if (!game || running.has(id)) return {};
  if (game.category === 'jeux' && concentration?.etape === 'travail') return { error: 'Concentration en cours : tes jeux reviennent à la pause.' };
  while (occupe || verrou) await new Promise((r) => setTimeout(r, 100)); // une sauvegarde ou la synchro se termine
  if (running.has(id)) return {};
  if (game.type === 'group' || game.type === 'projet') return openGroup(game);
  if (game.type === 'site') {
    try { await shell.openExternal(game.path); } catch { return { error: "Le navigateur n'a pas pu s'ouvrir." }; }
    game.last = Date.now();
    save();
    return {};
  }
  if (game.type === 'boutique') {
    if (!boutiques.ADRESSE.test(game.path)) return { error: 'Ce jeu est abîmé. Retire-le, puis ajoute-le à nouveau.' };
    try { await shell.openExternal(game.path); } catch { return { error: `${game.boutique} n'a pas pu s'ouvrir. Il est bien installé ?` }; }
    game.last = Date.now();
    verifierTrophees();
    save();
    push();
    return {};
  }
  if (!fs.existsSync(game.path)) return { error: game.type === 'dossier' ? 'Le dossier a disparu.' : 'Le fichier a disparu.' };
  if (estDocument(game)) return openWithSystem(game);
  if (LABELS[game.type]) { game.last = Date.now(); save(); return { media: id }; } // lu par l'interface
  if (game.type === 'web') {
    started(game);
    const icone = ownIcon(game);
    openWebGame(game, () => stopped(game), { inclus: game.inclus || game.origine, icon: icone && path.join(__dirname, icone), plein: consoleMode,
      erreur: game.inclus ? null : (texte) => { game.erreur = { texte, date: Date.now() }; push(); } });
    return {};
  }

  let command = game.path;
  let args = [];
  const type = TYPES[game.type];
  if (type?.commands) {
    command = findCommand(game.type);
    if (!command) return { error: `Il faut installer ${type.label} pour lancer ce jeu.`, install: game.type };
    args = type.args(game.path);
  } else if (process.platform === 'win32' && !/\.exe$/i.test(game.path)) {
    return openWithSystem(game);
  } else if (/\.app$/i.test(game.path)) {
    command = '/usr/bin/open'; // -W attend la fermeture du jeu
    args = ['-W', game.path];
  }

  return new Promise((resolve) => {
    const log = path.join(app.getPath('userData'), `${id}.log`);
    const fd = fs.openSync(log, 'w');
    // Certains .exe demandent les droits admin : Windows doit alors les ouvrir lui-même.
    const failed = (e) => resolve(type?.commands ? { error: e.message } : openWithSystem(game));
    try {
      const child = spawn(command, args, { cwd: path.dirname(game.path), detached: true, stdio: ['ignore', 'ignore', fd] });
      child.once('error', failed);
      child.once('spawn', () => { child.unref(); started(game); resolve({}); });
      child.once('exit', (code) => {
        if (code && type?.commands && ai.modifiable(game.path)) game.erreur = { texte: erreurDe(log, game) || `Le jeu s'est arrêté avec l'erreur ${code}.`, date: Date.now() };
        stopped(game, code && (type?.commands || command === '/usr/bin/open')
        ? `Le jeu s'est arrêté : ${lastLine(log) || `erreur ${code}`}` : null);
      });
    } catch (e) { failed(e); } finally { fs.closeSync(fd); }
  });
}

async function choose(category) {
  if (['fichier', 'dossier'].includes(category)) {
    const dossier = category === 'dossier';
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: dossier ? 'Choisis le dossier' : 'Choisis tes documents', properties: dossier ? ['openDirectory'] : ['openFile', 'multiSelections'] });
    if (canceled) return {};
    if (!dossier && filePaths.some((f) => /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|lnk|app|command|sh)$/i.test(f))) return { error: "C'est un programme, pas un document. Ajoute-le avec « Une appli »." };
    const ids = filePaths.map((f) => (games.find((g) => g.path === f) || insert({ name: path.basename(f, dossier ? '' : path.extname(f)).slice(0, 60), path: f, type: category, category: 'documents' })).id);
    push();
    return { id: ids[0], ids };
  }
  if (category === 'medias') {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis ta musique ou tes vidéos',
      properties: ['openFile', 'multiSelections'], filters: [{ name: 'Musique et vidéos', extensions: mediaExtensions }] });
    if (canceled) return {};
    const files = filePaths.filter(mediaType);
    if (!files.length) return { error: "Ce format n'est pas reconnu. Formats possibles : MP3, M4A, WAV, FLAC, MP4, MOV, WEBM." };
    const [first] = files.map((f) => add(f, 'medias'));
    push();
    return { id: first.id };
  }
  const result = await dialog.showOpenDialog(win, {
    title: category === 'applis' ? "Choisis l'appli" : 'Choisis le fichier du jeu', properties: ['openFile'],
    filters: [{ name: 'Jeux et applis', extensions }, { name: 'Tous les fichiers', extensions: ['*'] }],
  });
  if (result.canceled) return {};
  const file = result.filePaths[0];
  if (!detect(file)) return { error: `Ce type de fichier n'est pas reconnu : ${path.basename(file)}` };
  const { id } = add(file, category);
  push();
  return { id };
}

// Vraie icône des applis installées, pour les tuiles et les raccourcis
async function appIcon(game) {
  if ((game?.type !== 'native' && !estDocument(game)) || !fs.existsSync(game.path)) return null;
  const tries = [() => nativeImage.createThumbnailFromPath(game.path, { width: 256, height: 256 }), () => app.getFileIcon(game.path, { size: 'large' })];
  for (const get of tries) {
    try { const icon = await get(); if (!icon.isEmpty()) return icon; } catch { /* essai suivant */ }
  }
  return null;
}
ipcMain.handle('icon', async (_e, id) => (await appIcon(games.find((g) => g.id === id)))?.toDataURL() || null);

// Raccourcis sur le bureau
const square = (image) => { // carré de 256 px, pris au centre
  const { width, height } = image.getSize(), side = Math.min(width, height);
  return image.crop({ x: (width - side) >> 1, y: (height - side) >> 1, width: side, height: side }).resize({ width: 256, height: 256, quality: 'best' }).toPNG();
};
async function makeShortcut(id, art) {
  const game = id && games.find((g) => g.id === id);
  if (id && !game) return { error: 'Élément introuvable.' };
  const file = id ? game.image : perso.logo;
  let icon = file && nativeImage.createFromPath(path.join(imagesDir(), file));
  if ((!icon || icon.isEmpty()) && game && ownIcon(game)) icon = nativeImage.createFromPath(path.join(__dirname, ownIcon(game)));
  if (!icon || icon.isEmpty()) icon = id ? await appIcon(game) || nativeImage.createFromDataURL(String(art)) : nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  const options = { desktop: app.getPath('desktop'), name: id ? game.name : perso.nom || config.nom, id: id || null, png: icon.isEmpty() ? null : square(icon) };
  if (process.platform === 'win32') {
    // Le .exe portable s'extrait dans un dossier provisoire : le raccourci doit viser le vrai fichier.
    shortcut.windows({ ...options, icons: path.join(app.getPath('userData'), 'raccourcis'), target: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, shell });
  } else if (process.platform === 'darwin') {
    shortcut.mac({ ...options, appPath: /^.*?\.app(?=\/)/.exec(process.execPath)?.[0] });
  } else return { error: 'Les raccourcis marchent sur Windows et sur Mac.' };
  return { ok: true };
}
ipcMain.handle('shortcut', async (_e, id, art) => {
  try { return await makeShortcut(id, art); } catch (e) {
    return { error: /EPERM|EACCES/.test(e.code) ? "Ton ordinateur bloque l'accès au bureau. Autorise Launcher dans les réglages de confidentialité." : `Le raccourci n'a pas pu être créé : ${e.message}` };
  }
});
async function openAsked() {
  if (!ready || !asked) return;
  const id = asked;
  asked = null;
  if (!games.some((g) => g.id === id)) { win?.restore(); return push({ error: "Ce raccourci ne correspond plus à rien dans ta bibliothèque." }); }
  push({ select: id });
  const { error, media, install } = await play(id);
  if (error) win?.restore();
  if (error || media) push({ select: id, media, ...(error && { error, errorId: id, install }) });
}

// Images et apparence
const THUMB = 480;
function upgradeThumbs() { // les tuiles sont plus grandes qu'avant la version 0.8
  for (const g of games) {
    if (!g.image || /-m\.jpg$/.test(g.thumb || '')) continue;
    const thumb = saveImage(path.join(imagesDir(), g.image), imagesDir(), `${g.id}-${Date.now()}-m`, THUMB);
    if (!thumb) continue;
    if (g.thumb) fs.rmSync(path.join(imagesDir(), g.thumb), { force: true });
    g.thumb = thumb;
    save();
  }
}
function dropImages(item, keys = ['image', 'thumb']) {
  for (const key of keys) {
    if (item?.[key]) fs.rmSync(path.join(imagesDir(), item[key]), { force: true });
    if (item) delete item[key];
  }
}
ipcMain.handle('setImage', async (_e, target) => {
  const own = ['logo', 'fond'].includes(target);
  if (own) target = cleEspace(target);
  const item = own ? perso : games.find((g) => g.id === target);
  if (!item) return {};
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis une image', properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] });
  if (canceled) return {};
  return poserImage(item, target, filePaths[0]);
});
function poserImage(item, target, source) {
  const own = item === perso, name = `${target}-${Date.now()}`;
  const image = saveImage(source, imagesDir(), name, target === 'logo' ? 128 : 1920, target === 'logo');
  if (!image) return { error: "Cette image ne peut pas être lue. Essaie avec un PNG ou un JPG." };
  dropImages(item, own ? [target] : undefined);
  item[own ? target : 'image'] = image;
  if (!own) item.thumb = saveImage(source, imagesDir(), `${name}-m`, THUMB);
  save();
  push();
  return {};
}
ipcMain.handle('clearImage', (_e, target) => {
  if (['logo', 'fond'].includes(target)) dropImages(perso, [cleEspace(target)]);
  else dropImages(games.find((g) => g.id === target));
  save();
  push();
});
// Personnalisation : chaque réglage est appliqué et enregistré tout de suite
const couleurFond = () => (nativeTheme.shouldUseDarkColors ? '#0f1215' : '#f3f5f7');
function applique(keys) {
  if (keys.includes('theme')) { nativeTheme.themeSource = perso.theme || reglages.DEFAUTS.theme; win?.setBackgroundColor(couleurFond()); }
  if (keys.includes('zoom')) win?.webContents.setZoomFactor(perso.zoom || 1);
  if (keys.includes('photo')) reglerPhoto();
  if (keys.includes('touche')) toucheOk = rapide.regler(perso.touche ?? reglages.DEFAUTS.touche, state);
}
ipcMain.handle('setPerso', (_e, patch, espace) => {
  const ok = reglages.nettoyer(Object.fromEntries(Object.entries(patch).map(([k, v]) => [cleEspace(k, espace), v])));
  Object.assign(perso, ok);
  save();
  applique(Object.keys(ok));
  return { toucheOk, photoOk };
});
ipcMain.handle('resetPerso', () => {
  dropImages(perso, ['fond', 'fondT']);
  for (const k of ['couleur', 'couleurT', ...Object.keys(reglages.DEFAUTS)]) if (k !== 'espace') delete perso[k];
  save();
  applique(['theme', 'zoom', 'touche', 'photo']);
  push();
});
// S'ouvrir avec l'ordinateur : c'est le système qui le retient, pas le launcher
const demarrageOptions = () => (process.platform === 'win32' ? { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath } : {});
function demarrageActif() {
  const s = app.getLoginItemSettings(demarrageOptions());
  return s.openAtLogin && (process.platform !== 'win32' || s.executableWillLaunchAtLogin !== false); // coupé dans le Gestionnaire des tâches
}
ipcMain.handle('demarrage', (_e, on) => {
  if (!app.isPackaged || !['win32', 'darwin'].includes(process.platform)) return { actif: false, ...(on !== undefined && { error: 'Ce réglage marche seulement dans le launcher installé, sur Windows et sur Mac.' }) };
  try {
    if (on !== undefined) app.setLoginItemSettings({ ...demarrageOptions(), openAtLogin: !!on });
    const actif = demarrageActif();
    if (on === undefined || actif === !!on) return { actif };
    return { actif, error: process.platform === 'darwin' ? "Ton Mac attend ton accord : ouvre Réglages Système, Général, Ouverture, et autorise Launcher." : "Windows n'a pas accepté ce changement. Regarde dans Paramètres, Applications, Démarrage." };
  } catch (e) { return { actif: false, error: `Ça n'a pas marché : ${e.message}` }; }
});
ipcMain.handle('favori', (_e, id) => {
  const game = games.find((g) => g.id === id);
  if (game) { game.favori = !game.favori; verifierTrophees(); save(); }
  push();
});

// Captures d'écran
const captureDir = (g) => path.join(app.getPath('pictures'), 'Launcher', g.captures);
const miniDir = (id) => path.join(app.getPath('userData'), 'vignettes', id);
const prevenir = (title, body, clic) => { try { if (Notification.isSupported()) { const n = new Notification({ title, body, silent: true }); if (clic) n.on('click', clic); n.show(); } } catch { /* pas grave */ } };
function photographie() { // le jeu devant, sinon le dernier lancé
  const ids = [...running.keys()], id = devant() || ids.filter((x) => games.some((g) => g.id === x && g.category === 'jeux')).at(-1) || ids.at(-1);
  return games.find((g) => g.id === id);
}
async function photo() {
  const game = photographie();
  if (!game) return;
  try {
    if (!game.captures) { // chaque jeu garde le même dossier, même s'il change de nom
      const base = game.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[. ]+|[. ]+$/g, '') || 'Jeu';
      let nom = base;
      for (let n = 2; games.some((g) => g.captures === nom); n++) nom = `${base} ${n}`;
      game.captures = nom;
    }
    await capture.prendre(fenetre(game.id), captureDir(game));
    save();
    push();
    prevenir('Capture enregistrée', game.name);
  } catch (e) { prevenir("La capture n'a pas marché", e.message); push({ error: `La capture n'a pas marché : ${e.message}`, errorId: game.id }); }
}
const captureFile = (id, nom) => { const g = games.find((x) => x.id === id); return g?.captures && capture.IMAGE.test(nom) ? path.join(captureDir(g), nom) : null; };
ipcMain.handle('captures', (_e, id) => { const g = games.find((x) => x.id === id); return g?.captures ? capture.lister(captureDir(g)) : []; });
ipcMain.handle('capturesRecentes', () => games.filter((g) => g.captures).flatMap((g) => capture.lister(captureDir(g)).map((nom) => ({ id: g.id, nom }))).sort((a, b) => b.nom.localeCompare(a.nom)).slice(0, 3)); // le nom commence par la date
ipcMain.handle('captureMontrer', (_e, id, nom) => { const f = captureFile(id, nom); if (f) shell.showItemInFolder(f); });
ipcMain.handle('captureJeter', async (_e, id, nom) => {
  const f = captureFile(id, nom);
  try { if (f) await shell.trashItem(f); } catch { return { error: "La capture n'a pas pu être mise à la corbeille." }; }
  fs.rmSync(path.join(miniDir(id), `${nom}.jpg`), { force: true });
  push();
  return {};
});
ipcMain.handle('captureImage', (_e, id, nom) => {
  const f = captureFile(id, nom);
  return f ? poserImage(games.find((g) => g.id === id), id, f) : {};
});
ipcMain.handle('console', (_e, on) => { consoleMode = !!on; win?.setFullScreen(consoleMode); });

// Recherche rapide
ipcMain.on('rapide', () => rapide.ouvrir(state));
ipcMain.on('rapideClose', () => rapide.fermer());
ipcMain.on('rapidePlay', (_e, id) => { rapide.fermer(); asked = String(id); openAsked(); });

const PAGES_RAPIDES = ['accueil', 'tout', 'projets', 'agenda', 'cours', 'memos', 'concentration', 'fabrique', 'creer', 'envies', 'stats', 'reparer', 'reglages'];
ipcMain.handle('rapideFaire', async (_e, quoi, x) => {
  const t = String(x ?? '').slice(0, 2000);
  if (quoi === 'copier') { await clipboard.writeText(t); return {}; }
  rapide.fermer();
  if (quoi === 'page' && (PAGES_RAPIDES.includes(t) || (t.startsWith('projet:') && projet(t.slice(7))))) montrerPage(t);
  if (quoi === 'web' && t.trim()) try { await shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(t.trim())}`); } catch { return { error: "Le navigateur n'a pas pu s'ouvrir." }; }
  return {};
});

// Sauvegarde complète
let aRestaurer = null; // fichier vérifié
const copie = (dest) => sauvegarde.creer(dest, { userData: app.getPath('userData'), documents: app.getPath('documents'), version: app.getVersion(), games, perso, masques, quotidien: monQuotidien, ai });
// Tout est rangé au même endroit, avec un nom qui dit la date, la version et l'ordinateur
const PLATEFORME = { win32: 'Windows', darwin: 'Mac' }[process.platform] || 'Linux';
const AUTO = /^Sauvegarde auto \d{4}-\d\d-\d\d - Launcher [\d.]+ (Windows|Mac|Linux)\.zip$/;
const nomSauvegarde = (genre = '') => `Sauvegarde ${genre && `${genre} `}${jour()} - Launcher ${app.getVersion()} ${PLATEFORME}.zip`;
function sauveDir() { return dossierSauvegardes || path.join(app.getPath('documents'), 'Sauvegardes du launcher'); }
async function sauverAuto() {
  if (perso.sauveAuto === false || running.size || occupe || verrou || Date.now() - (autoDate || 0) < 7 * 864e5) return;
  occupe = true;
  try {
    vider();
    const dir = sauveDir();
    fs.mkdirSync(dir, { recursive: true });
    await copie(path.join(dir, nomSauvegarde('auto')));
    autoDate = sauvee = Date.now();
    save();
    // On garde les quatre dernières ; les sauvegardes faites à la main ne sont jamais effacées
    for (const f of fs.readdirSync(dir).filter((n) => AUTO.test(n)).sort().slice(0, -4)) fs.rmSync(path.join(dir, f), { force: true });
    push();
  } catch (e) { push({ error: `La sauvegarde automatique n'a pas marché : ${e.message}` }); autoDate = Date.now() - 6 * 864e5; } finally { occupe = false; } // nouvel essai demain
}
ipcMain.handle('sauveListe', () => {
  try {
    const dir = sauveDir();
    return fs.readdirSync(dir).filter((f) => /^Sauvegarde .*\.zip$/.test(f)).map((nom) => { const s = fs.statSync(path.join(dir, nom)); return { nom, date: s.mtimeMs, taille: s.size }; }).sort((a, b) => b.date - a.date);
  } catch { return []; }
});
ipcMain.handle('sauveOuvrir', async () => { fs.mkdirSync(sauveDir(), { recursive: true }); await shell.openPath(sauveDir()); });
ipcMain.handle('sauveDossier', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Où ranger les sauvegardes ?', defaultPath: sauveDir(), properties: ['openDirectory', 'createDirectory'] });
  if (canceled) return {};
  try { fs.accessSync(filePaths[0], fs.constants.W_OK); } catch { return { error: "Le launcher n'a pas le droit d'écrire dans ce dossier." }; }
  dossierSauvegardes = filePaths[0];
  save();
  push();
  return {};
});
async function seul(fn) { // rien d'ouvert pendant qu'on copie les documents
  if (running.size) return { error: "Ferme d'abord les jeux et les applis ouverts." };
  if (occupe) return { error: 'La sauvegarde est déjà en cours.' };
  occupe = true;
  while (verrou) await new Promise((r) => setTimeout(r, 100));
  try { vider(); return await fn(); } catch (e) { return expliquer(e); } finally { occupe = false; }
}
ipcMain.handle('sauver', async () => {
  try { fs.mkdirSync(sauveDir(), { recursive: true }); } catch { /* clé USB retirée : on choisit ailleurs */ }
  const { canceled, filePath } = await dialog.showSaveDialog(win, { title: 'Où ranger la sauvegarde ?', defaultPath: path.join(sauveDir(), nomSauvegarde()),
    filters: [{ name: 'Sauvegarde', extensions: ['zip'] }] });
  if (canceled || !filePath) return {};
  return seul(async () => {
    const taille = await copie(/\.zip$/i.test(filePath) ? filePath : `${filePath}.zip`);
    sauvee = Date.now();
    save();
    push();
    return { taille, ou: path.dirname(filePath) };
  });
});
ipcMain.handle('sauveLire', async (_e, nom) => {
  aRestaurer = null;
  try {
    if (nom) { // une de la liste
      const file = path.join(sauveDir(), path.basename(String(nom)));
      const infos = sauvegarde.lire(file);
      aRestaurer = file;
      return infos;
    }
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis ta sauvegarde', defaultPath: sauveDir(), properties: ['openFile'], filters: [{ name: 'Sauvegarde', extensions: ['zip'] }] });
    if (canceled) return {};
    const infos = sauvegarde.lire(filePaths[0]);
    aRestaurer = filePaths[0];
    return infos;
  } catch (e) { return expliquer(e); }
});
ipcMain.handle('restaurer', () => seul(async () => {
  if (!aRestaurer) return { error: "Choisis d'abord ta sauvegarde." };
  // L'état actuel est d'abord mis à l'abri
  const dir = sauveDir();
  fs.mkdirSync(dir, { recursive: true });
  await copie(path.join(dir, nomSauvegarde(`avant restauration ${Date.now() % 1e6}`)));
  sauvegarde.preparer(aRestaurer, { userData: app.getPath('userData'), documents: app.getPath('documents'), garder: { sauvegardeAuto: autoDate, dossierSauvegardes, atelierLauncher } });
  app.relaunch();
  finSansSynchro = true;
  setTimeout(() => app.quit(), 300);
  return { ok: true };
}));
// Mettre à jour le launcher avec un fichier
const majDir = () => path.join(app.getPath('userData'), 'maj');
const expliquer = (e) => ({ error: e.clair ? e.message : `Ça n'a pas marché : ${e.message}` });
ipcMain.handle('majFile', async (_e, file) => {
  miseAJour = null;
  try {
    if (!file) {
      const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis le fichier de mise à jour', defaultPath: app.getPath('downloads'),
        properties: ['openFile'], filters: [{ name: 'Mise à jour du launcher', extensions: process.platform === 'darwin' ? ['zip', 'app'] : ['zip', 'exe'] }] });
      if (canceled) return {};
      file = filePaths[0];
    }
    const found = maj.verifier(file, { platform: process.platform, arch: process.arch, version: app.getVersion() });
    miseAJour = { file, found };
    return { version: found.version };
  } catch (e) { return expliquer(e); }
});
ipcMain.handle('majInstall', async () => {
  if (!miseAJour) return { error: "Choisis d'abord le fichier." };
  if (running.size || occupe) return { error: 'Ferme d\'abord les jeux et les applis ouverts.' };
  if (!app.isPackaged) return { error: 'La mise à jour marche seulement dans le launcher installé.' };
  try {
    await maj.installer({ ...miseAJour, dir: majDir(), platform: process.platform, exe: process.execPath, montrer: (f) => shell.showItemInFolder(f) });
    if (miseAJour.retour) retour.noter({ evite: app.getVersion(), rates: 0 }); // on ne la repropose pas tout seul
    finSansSynchro = true;
    setTimeout(() => app.quit(), 300);
    return { ok: true };
  } catch (e) { return expliquer(e); }
});
// Prend la nouvelle version sur GitHub, puis la vérifie comme un fichier choisi à la main
ipcMain.handle('download', async () => {
  if (!update) return {};
  if (!update.nom) { shell.openExternal(update.url); return {}; }
  miseAJour = null;
  let file;
  try {
    file = await telecharger({ ...update, dir: path.join(app.getPath('userData'), 'maj-recue'), fetch: (u) => net.fetch(u), avance: (p) => win?.webContents.send('majAvance', p) });
  } catch (e) { return { error: `Le téléchargement n'a pas marché (${e.message}). Vérifie ta connexion et réessaie.` }; }
  try {
    const found = maj.verifier(file, { platform: process.platform, arch: process.arch, version: app.getVersion() });
    miseAJour = { file, found };
    return { version: found.version };
  } catch (e) { return expliquer(e); }
});

// Modifier un jeu avec l'IA
let pending = null; // réponse lue mais pas encore appliquée
const guard = (fn) => async (_e, ...args) => {
  try { return await fn(...args); } catch (e) { return { error: `Ça n'a pas marché : ${e.message}` }; }
};
ipcMain.handle('aiFiles', guard((id) => { const noms = gameFiles(id).map((f) => f.nom); return { noms: noms.slice(0, ai.ENVOI), reste: noms.slice(ai.ENVOI) }; }));
ipcMain.handle('openClaude', guard(async () => { await shell.openExternal('https://claude.ai/new'); return {}; }));
// Une appli incluse est rangée dans le launcher : l'IA travaille sur une copie.
const iaDir = (cle) => path.join(app.getPath('userData'), 'ia', cle);
function workFile(game) {
  if (game && !game.inclus && ai.isLove(game.path)) { // son code est rangé dedans : on le sort une fois
    const dir = iaDir(game.id), s = fs.statSync(game.path), marque = path.join(dir, 'pret'), cle = `${game.path} ${s.size} ${s.mtimeMs}`;
    let pret = '';
    try { pret = fs.readFileSync(marque, 'utf8'); } catch { /* pas encore sorti */ }
    if (pret !== cle) {
      fs.rmSync(dir, { recursive: true, force: true });
      ai.deballer(game.path, path.join(dir, 'jeu'));
      fs.writeFileSync(marque, cle);
    }
    return path.join(dir, 'jeu', 'main.lua');
  }
  if (!game?.inclus) return game?.path;
  const file = path.join(iaDir(game.inclus), byKey(game.inclus).fichier);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, fs.readFileSync(game.path));
  return file;
}
function newFolder(parent, title) {
  const name = String(title).replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60) || 'Nouveau jeu';
  const base = path.join(app.getPath('documents'), parent);
  let dir = path.join(base, name);
  for (let n = 2; fs.existsSync(dir); n++) dir = path.join(base, `${name} ${n}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const gameFiles = (id) => {
  if (id === 'launcher') return envoyes.map((nom) => ({ nom, file: path.join(atelierLauncher.dossier, nom) }));
  const main = workFile(games.find((g) => g.id === id));
  return main ? ai.codeFiles(main).map((f) => ({ nom: f, file: path.join(path.dirname(main), f) })) : [];
};
ipcMain.handle('aiShow', guard((id) => { const [f] = gameFiles(id); if (f) shell.showItemInFolder(f.file); return {}; }));
// Attend le fichier de Claude dans les téléchargements, seulement après une demande et pendant trois heures au plus
let attente = null, veille = null;
function finAttente() { clearInterval(veille); veille = attente = null; }
function demander(id, demande, noms, genre) {
  finAttente();
  attente = { id, genre, demande: demande.slice(0, 2000), noms: id === 'new' ? null : noms, depuis: Date.now(), vu: '', donne: '', numero: 0 };
  const game = games.find((g) => g.id === id);
  if (game) { game.demande = attente.demande; save(); }
  veille = setInterval(surveiller, 1500);
  push();
}
function surveiller() {
  if (Date.now() - attente.depuis > 3 * 36e5 || (!['new', 'launcher'].includes(attente.id) && !games.some((g) => g.id === attente.id))) { finAttente(); return push(); }
  let list;
  try { list = ai.chercher(app.getPath('downloads'), attente.depuis, attente.noms); } catch {
    if (!attente.refus) { attente.refus = true; push(); }
    return;
  }
  if (attente.refus) { attente.refus = false; push(); }
  const cle = list.map((f) => `${f.file} ${f.taille} ${f.date}`).join('|');
  if (cle && cle === attente.vu && cle !== attente.donne) { // deux fois pareil : le téléchargement est fini
    Object.assign(attente, { donne: cle, fichiers: list.map((f) => f.file), numero: Date.now() });
    push();
    if (win && !win.isFocused()) prevenir('Le fichier de Claude est là', 'Reviens dans le launcher pour l\'essayer.', () => { win?.restore(); win?.show(); win?.focus(); });
  }
  attente.vu = cle;
}
ipcMain.handle('aiStop', () => { finAttente(); push(); });
ipcMain.handle('aiRecu', guard((id) => {
  if (attente?.id !== id || !attente.fichiers) return { error: "Ce fichier n'est plus là." };
  return recevoir(id, attente.fichiers);
}));
ipcMain.handle('aiCorriger', guard(async (id) => {
  const game = games.find((g) => g.id === id), files = gameFiles(id).map((f) => f.nom);
  if (!game?.erreur || !files.length) return { error: "Il n'y a pas d'erreur à corriger." };
  demander(id, `Corriger l'erreur : ${game.erreur.texte.split('\n').at(-1).slice(0, 200)}`, files);
  await clipboard.writeText(ai.prompt(files.slice(0, ai.ENVOI), `trouve pourquoi le jeu a cette erreur et corrige-la, sans changer le reste.\n\nMessage d'erreur :\n${game.erreur.texte}`, files.slice(ai.ENVOI)));
  await shell.openExternal('https://claude.ai/new');
  return {};
}));
ipcMain.handle('aiAsk', guard(async (id, request, genre) => {
  const text = String(request).trim();
  const files = gameFiles(id).map((f) => f.nom);
  if (!text) return { error: id === 'new' ? 'Écris ce que tu veux créer.' : 'Écris ce que tu veux changer.' };
  if (id !== 'new' && !files.length) return { error: 'Fichier introuvable.' };
  demander(id, text, files, genre);
  await clipboard.writeText(id === 'new' ? ai.newPrompt(text, genre) : ai.prompt(files.slice(0, ai.ENVOI), text, files.slice(ai.ENVOI)));
  await shell.openExternal('https://claude.ai/new');
  return {};
}));
// Glisser les fichiers du jeu depuis le launcher jusque dans la page de Claude
ipcMain.on('aiDrag', (e, id) => {
  let files = [];
  try { files = gameFiles(id).slice(0, ai.ENVOI).map((f) => f.file); } catch { /* jeu illisible : déjà dit à l'ouverture */ }
  if (files.length) e.sender.startDrag({ file: files[0], files, icon: nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 48 }) });
});

function review(id, changes) {
  if (id === 'launcher') {
    const dir = atelierLauncher.dossier, list = ai.compare(changes, dir);
    if (!list.length) return { error: "C'est le même fichier qu'avant, rien n'a changé." };
    const error = chantier.verifier(dir, list), manque = error ? [] : chantier.manques(dir, list);
    if (error) return { error };
    pending = { id, changes: list };
    return { files: list.map(({ name, replaces, before, after }) => ({ name, replaces, before, after })), code: '', prochaine: versionSuivante(),
      alerte: manque.length ? `Il manque quelque chose : ${manque.join(', ')}. Demande à Claude s'il a oublié un fichier.` : '' };
  }
  const game = games.find((g) => g.id === id);
  const list = ai.compare(changes, game && path.dirname(workFile(game)));
  if (!list.length) return { error: "C'est le même fichier qu'avant, rien n'a changé." };
  pending = { id, changes: list };
  const code = list.find((c) => c.after !== null);
  return { files: list.map(({ name, replaces, before, after }) => ({ name, replaces, before, after })), code: code ? code.data.toString().slice(0, 200000) : '' };
}
function recevoir(id, sources) {
  pending = null;
  const { changes, error } = id === 'launcher' ? ai.receive(sources, null, { dir: atelierLauncher.dossier, connus: chantier.liste(atelierLauncher.dossier).filter((f) => !f.startsWith('src/inclus/')), envoyes }) : ai.receive(sources, workFile(games.find((g) => g.id === id)));
  return error ? { error } : review(id, changes);
}
ipcMain.handle('aiFilesIn', guard(async (id, dropped) => {
  pending = null;
  const game = games.find((g) => g.id === id);
  if (!['new', 'launcher'].includes(id) && !game) return { error: 'Jeu introuvable.' };
  let sources = dropped;
  if (!sources) {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis le fichier donné par Claude',
      defaultPath: app.getPath('downloads'), properties: ['openFile', 'multiSelections'] });
    if (canceled) return {};
    sources = filePaths;
  }
  if (!sources.length) return { error: 'Dépose un fichier.' };
  return recevoir(id, sources);
}));
ipcMain.handle('aiRead', guard(async (id, name) => {
  pending = null;
  const { code, error } = ai.extract(await clipboard.readText());
  if (error) return { error };
  if (id === 'new') {
    if (!/<(!doctype|html|script|canvas|body)/i.test(code)) return { error: "Ce qui est copié n'est pas un jeu HTML. Copie le bloc de code de la réponse." };
    name = 'index.html';
  } else if (!gameFiles(id).some((f) => f.nom === name)) return { error: 'Fichier introuvable.' };
  return review(id, [{ name, data: Buffer.from(code) }]);
}));
const appliquer = (id, title, choix) => {
  if (!pending || pending.id !== id) return { error: "Donne d'abord la réponse de l'IA." };
  if (id === 'launcher') return rangerChantier(!!choix);
  if (id === 'new') {
    const dir = newFolder(choix === 'appli' ? 'Mes applis' : 'Mes jeux', title);
    for (const c of pending.changes) ecrire(path.join(dir, c.name), c.data);
    const created = add(path.join(dir, pending.changes.find((c) => /\.html?$/i.test(c.name)).name), choix === 'appli' ? 'applis' : 'jeux');
    created.name = path.basename(dir);
    if (attente?.id === 'new') created.creation = attente.demande;
    finAttente();
    save();
    pending = null;
    push();
    return { id: created.id };
  }
  const game = games.find((g) => g.id === id);
  if (!game) return { error: 'Jeu introuvable.' };
  if (running.has(id)) return { error: 'Ferme le jeu avant de le mettre à jour.' };
  if (game.inclus) { // elle devient une copie personnelle, avec les mêmes documents
    const file = path.join(newFolder('Mes applis', game.name), byKey(game.inclus).fichier);
    fs.writeFileSync(file, fs.readFileSync(game.path));
    game.path = file;
    game.origine = game.inclus;
    delete game.inclus;
  }
  if (ai.isLove(game.path)) { // il devient un dossier dans « Mes jeux » ; le .love d'origine n'est pas touché
    const dir = newFolder('Mes jeux', path.basename(game.path, path.extname(game.path))); // même nom : LÖVE y lie souvent les parties enregistrées
    game.path = ai.deballer(game.path, dir);
    fs.rmSync(iaDir(game.id), { recursive: true, force: true });
  }
  const files = pending.changes.map((c) => ({ file: path.join(path.dirname(game.path), c.name), data: c.data }));
  // copy: null = fichier ajouté par la mise à jour, à enlever si on revient en arrière
  const changes = files.map(({ file }) => ({ file, copy: fs.existsSync(file) ? ai.backup(versionsDir(id), file) : null }));
  game.versions = [...(game.versions || []), { changes, date: Date.now(), ...(game.demande && { demande: game.demande }), essai: true }];
  delete game.demande;
  delete game.erreur;
  if (attente?.id === id) finAttente();
  save();
  for (const { file, data } of files) ecrire(file, data);
  pending = null;
  push();
  return { id };
};
ipcMain.handle('aiApply', guard(appliquer));

// Créer un jeu : le jeu et Claude côte à côte
let atelierVu = 'new'; // jeu affiché dans l'atelier
const empreinte = (files) => createHash('sha256').update(files.map((f) => `${f.nom}\n${f.code}`).join('\n')).digest('hex');
const codeDe = (id) => gameFiles(id).map((f) => ({ nom: f.nom, code: fs.readFileSync(f.file, 'utf8') }));
const jeuHtml = (id) => games.find((g) => g.id === id && g.type === 'web' && !g.inclus);
ipcMain.handle('fabriqueVoir', guard((id) => {
  atelierVu = 'new';
  if (id === 'new') return {};
  const game = jeuHtml(id);
  if (!game || !fs.existsSync(game.path)) return { error: 'Le fichier de ce jeu a disparu.' };
  atelierVu = id;
  if (running.has(id)) return {};
  if (concentration?.etape === 'travail') return { error: 'Concentration en cours : tes jeux reviennent à la pause.' };
  delete game.erreur;
  return { url: webgame.preparer(game) };
}));
// Partir d'un modèle, puis changer ses réglages : pas besoin de Claude
ipcMain.handle('fabriqueModeles', () => modeles.MODELES);
ipcMain.handle('fabriqueModele', guard((id) => {
  const m = modeles.modele(id);
  if (!m) return { error: 'Modèle introuvable.' };
  const file = path.join(newFolder('Mes jeux', modeles.lire(m.html)[0].val), 'index.html');
  fs.writeFileSync(file, m.html);
  const g = insert({ name: path.basename(path.dirname(file)), path: file, type: 'web', category: 'jeux' });
  save();
  push();
  return { id: g.id };
}));
ipcMain.handle('fabriqueReglages', guard((id) => { const g = jeuHtml(id); return { list: g && fs.existsSync(g.path) ? modeles.lire(fs.readFileSync(g.path, 'utf8')) : null }; }));
ipcMain.handle('fabriqueRegler', guard((id, valeurs) => {
  const g = jeuHtml(id);
  if (!g || !fs.existsSync(g.path)) return { error: 'Le fichier de ce jeu a disparu.' };
  if (running.has(id)) return { error: 'Ferme le jeu avant de changer ses réglages.' };
  const page = modeles.regler(fs.readFileSync(g.path, 'utf8'), Object(valeurs));
  if (!page) return { error: "Les réglages de ce jeu ne peuvent plus être lus. Demande le changement à Claude." };
  fs.writeFileSync(g.path, page);
  return { list: modeles.lire(page) };
}));
ipcMain.handle('fabriqueDemande', guard(async (id, request, { questions, corriger, dehors } = {}) => {
  const game = jeuHtml(id), files = id === 'new' ? [] : codeDe(id);
  let text = String(request || '').trim(), titre = text;
  if (id !== 'new' && !files.length) return { error: 'Fichier introuvable.' };
  if (corriger) {
    if (!game?.erreur) return { error: "Il n'y a pas d'erreur à corriger." };
    text = `trouve pourquoi le jeu a cette erreur et corrige-la, sans changer le reste.\n\nMessage d'erreur :\n${game.erreur.texte}`;
    titre = `Corriger l'erreur : ${game.erreur.texte.split('\n').at(-1).slice(0, 200)}`;
  }
  if (!text && !questions) return { error: id === 'new' ? 'Écris ton idée, ou choisis-en une.' : 'Écris ce que tu veux changer.' };
  const suite = !dehors && game?.discussion?.empreinte === empreinte(files) ? game.discussion.url : null;
  const joint = !suite && files.reduce((n, f) => n + f.code.length, 0) > 150000;
  demander(id, titre || 'Une idée trouvée avec Claude', files.map((f) => f.nom), 'jeu');
  await clipboard.writeText(ai.promptJeu({ request: text, files, suite, joint, questions }));
  if (dehors) await shell.openExternal('https://claude.ai/new');
  return { suite, joint };
}));
function fabriqueRecevoir(id, fichiers) {
  const r = recevoir(id, fichiers);
  if (r.error) return r;
  if (id !== 'new') return appliquer(id);
  const page = pending.changes.find((c) => /\.html?$/i.test(c.name)).data.toString(), titre = /<title[^>]*>([^<]{1,80})<\/title>/i.exec(page)?.[1].replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
  return appliquer('new', titre || 'Nouveau jeu', 'jeu');
}
ipcMain.handle('fabriqueRecu', guard((id) => (attente?.id === id && attente.fichiers ? fabriqueRecevoir(id, attente.fichiers) : { error: "Ce fichier n'est plus là." })));
// La réponse n'est pas un jeu complet : une nouvelle demande est prête à être collée
async function redemander(error) { await clipboard.writeText(ai.ENCORE); return { error: `${error} J'ai préparé un message pour Claude : envoie-le.`, encore: true }; }
async function prendreCopie(id, auto) { // le code copié dans la réponse de Claude. auto : on vient de cliquer sur Copier, on ne dit rien si ce n'est pas du code
  const { code = '', error } = ai.extract(await clipboard.readText()), files = id === 'new' ? [] : gameFiles(id);
  if (error) return auto ? null : { error: "Je ne trouve pas de code copié. Dans la réponse de Claude, clique sur Copier, puis reviens ici." };
  if (ai.estReact(code)) return redemander("Claude a fait un jeu en React, et ça ne marche pas ici.");
  if (/<!doctype html|<html[\s>]/i.test(code) && !ai.jeuEntier(code)) return redemander('Le code de Claude est coupé avant la fin.');
  if (!ai.jeuEntier(code)) return auto ? null : { error: "Ce qui est copié n'est pas un jeu entier. Demande à Claude le fichier complet." };
  if (running.has(id)) return { error: 'Ferme le jeu, puis copie encore une fois le code.' };
  const r = review(id, [{ name: files[0]?.nom || 'index.html', data: Buffer.from(code) }]);
  if (r.error || id !== 'new') return r.error ? r : appliquer(id);
  return appliquer('new', /<title[^>]*>([^<]{1,80})<\/title>/i.exec(code)?.[1].trim() || 'Nouveau jeu', 'jeu');
}
ipcMain.handle('fabriqueCopie', guard((id) => prendreCopie(id)));
ipcMain.handle('fabriqueChoisir', guard(async (id) => { // le fichier est déjà sur l'ordinateur
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choisis le fichier donné par Claude', defaultPath: app.getPath('downloads'), properties: ['openFile', 'multiSelections'] });
  return canceled || !filePaths.length ? {} : fabriqueRecevoir(id, filePaths);
}));
// Garde la discussion du jeu : la prochaine demande n'a pas besoin de redonner tout le code
ipcMain.handle('fabriqueDiscussion', guard((id, url) => {
  const game = jeuHtml(id);
  if (!game || !/^https:\/\/claude\.ai\/chat\/[\w-]{8,80}$/.test(url)) return {};
  game.discussion = { url, empreinte: empreinte(codeDe(id)) };
  save();
  return {};
}));
function brancherVues() {
  vues.brancher(win, {
    recu(fichiers) {
      const id = jeuHtml(atelierVu) ? atelierVu : 'new', dire = (info) => push({ fabrique: { info } });
      if (id === 'new' && !fichiers.some((f) => /\.(html?|zip)$/i.test(f))) { dire(`J'ai bien reçu ${fichiers.map((f) => path.basename(f)).join(', ')}. Télécharge aussi le fichier .html du jeu.`); return 'attendre'; }
      if (running.has(id)) { dire('Le fichier de Claude est là. Ferme le jeu, et la nouvelle version arrive.'); return 'bientot'; }
      let r;
      try { r = fabriqueRecevoir(id, fichiers); } catch (e) { r = { error: `Ça n'a pas marché : ${e.message}` }; }
      push({ fabrique: r });
    },
    rate: () => push({ fabrique: { error: "Le fichier n'est pas arrivé en entier. Télécharge-le encore une fois." } }),
    refus: () => push({ fabrique: { refus: true } }),
    async copie() {
      let r;
      try { r = await prendreCopie(jeuHtml(atelierVu) ? atelierVu : 'new', true); } catch (e) { r = { error: `Ça n'a pas marché : ${e.message}` }; }
      if (r && !/même fichier/.test(r.error || '')) push({ fabrique: r });
    },
    async autre(nom) {
      push({ fabrique: /\.(jsx|tsx|ts|vue|py)$/i.test(nom) ? await redemander(`Claude a donné ${nom}, et ce n'est pas un jeu HTML.`) : { info: `${nom} n'est pas un jeu : je l'ai mis dans tes téléchargements.` } });
    },
    erreur(id, texte) { const g = jeuHtml(id); if (g) { g.erreur = { texte, date: Date.now() }; push(); } },
  });
}
const ecrire = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
const versionsDir = (id) => path.join(app.getPath('userData'), 'versions', id);
ipcMain.handle('aiGarder', guard((id) => {
  for (const v of games.find((g) => g.id === id)?.versions || []) delete v.essai;
  save();
  push();
  return {};
}));
// Revenir à une version : c'est un changement de plus, donc les versions suivantes restent dans l'historique
ipcMain.handle('aiRetour', guard((id, n) => {
  const game = games.find((g) => g.id === id), versions = game?.versions || [];
  if (!Number.isInteger(n) || n < 0 || n >= versions.length) return { error: 'Version introuvable.' };
  if (running.has(id)) return { error: "Ferme le jeu avant de changer de version." };
  const cible = new Map(); // fichier -> son contenu à ce moment-là
  for (const v of versions.slice(n)) for (const { file, copy } of v.changes || [v]) if (!cible.has(file)) cible.set(file, copy ? fs.readFileSync(copy) : null);
  const change = [...cible].filter(([file, data]) => { const la = fs.existsSync(file); return data ? !la || !fs.readFileSync(file).equals(data) : la; });
  if (!change.length) return { error: "C'est déjà la version que tu as." };
  for (const v of versions) delete v.essai;
  game.versions = [...versions, { changes: change.map(([file]) => ({ file, copy: fs.existsSync(file) ? ai.backup(versionsDir(id), file) : null })), date: Date.now(), retour: n }];
  delete game.erreur;
  save();
  for (const [file, data] of change) { if (data) ecrire(file, data); else fs.rmSync(file, { force: true }); }
  push();
  return {};
}));
ipcMain.handle('aiUndo', guard((id) => {
  const game = games.find((g) => g.id === id);
  const version = game?.versions?.at(-1);
  if (!version || running.has(id)) return {};
  for (const { file, copy } of version.changes || [version]) {
    if (fs.existsSync(file)) ai.backup(versionsDir(id), file); // rien n'est perdu
    if (copy) fs.copyFileSync(copy, file);
    else fs.rmSync(file, { force: true });
  }
  game.versions.pop();
  if (game.marche > game.versions.length) delete game.marche;
  delete game.erreur;
  if (!game.versions.length && game.origine) { // retour à la version du launcher
    Object.assign(game, { inclus: game.origine, path: byKey(game.origine).path });
    delete game.origine;
  }
  save();
  push();
  return {};
}));

// Réparer le launcher : revenir à la version d'avant, ou préparer un message pour Claude
ipcMain.handle('reparerEtat', () => ({ erreurs: journal.lire().reverse(), evite: retour.etat().evite, lie: !!atelierLauncher.dossier }));
ipcMain.handle('erreursVider', () => journal.vider());
ipcMain.handle('reparerMessage', guard(async (souci) => {
  await clipboard.writeText(journal.message({ souci, depot: config.depot }));
  await shell.openExternal('https://claude.ai/new');
  return {};
}));
ipcMain.handle('retourChercher', async () => { try { const { version, date, marchait } = await retour.precedente(); return { version, date, marchait }; } catch (e) { return expliquer(e); } });
ipcMain.handle('retourPreparer', async () => {
  miseAJour = null;
  try {
    miseAJour = { ...await retour.preparer((p) => win?.webContents.send('majAvance', p)), retour: true };
    return { version: miseAJour.found.version };
  } catch (e) { return expliquer(e); }
});
ipcMain.handle('retourReprendre', async () => { retour.noter({ evite: null }); await chercherMaj(); return { version: update?.version }; });
async function chercherMaj() {
  update = await checkUpdate({ depot: config.depot, version: app.getVersion(), target: `${process.platform}-${process.arch}`, fetch: (u) => net.fetch(u) });
  if (update?.version === retour.etat().evite) update = null; // mise de côté : elle ne marchait pas ici
  if (update) win?.webContents.send('update', update);
}

// Changer le launcher lui-même, dans le dossier relié à GitHub
let envoyes = []; // fichiers du launcher donnés à Claude
let suiviVu = null;
const versionSuivante = () => chantier.prochaine(app.getVersion(), update?.version, chantier.versionDe(atelierLauncher.dossier));
const depotLauncher = () => (atelierLauncher.dossier && chantier.depotDe(atelierLauncher.dossier)) || config.depot;
function chantierEtat() {
  let { dossier, dernier } = atelierLauncher;
  if (!dossier || chantier.verifierDossier(dossier)) {
    dossier = chantier.trouver([app.getPath('documents'), app.getPath('home'), path.join(app.getPath('home'), 'Documents')]);
    if (dossier !== (atelierLauncher.dossier || null)) { atelierLauncher = dossier ? { dossier } : {}; dernier = null; save(); }
  }
  const sujets = Object.entries(chantier.SUJETS).map(([cle, [titre]]) => [cle, titre]);
  if (!dossier) return { sujets };
  const ici = chantier.tete(dossier), s = suiviVu;
  // Où en est le dernier changement : rangé, validé (commit), puis envoyé (push)
  const etape = !dernier ? null : ici === dernier.tete ? 'valider' : s?.github && s.github !== ici ? 'pousser' : 'envoye';
  return { sujets, dossier, suivi: s, etape, decale: !etape && !!s?.github && !!ici && s.github !== ici,
    dernier: dernier && { demande: dernier.demande, date: dernier.date, version: dernier.version, noms: dernier.changes.map((c) => c.name) } };
}
async function chantierSuivi() {
  const depot = depotLauncher();
  if (depot) try { suiviVu = await chantier.suivi(depot, (u) => net.fetch(u, { cache: 'no-store' })); } catch { suiviVu = null; }
  return chantierEtat();
}
ipcMain.handle('chantierEtat', guard((frais) => (frais ? chantierSuivi() : chantierEtat())));
ipcMain.handle('chantierDossier', guard(async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Dossier du launcher' });
  if (canceled) return {};
  const error = chantier.verifierDossier(filePaths[0]);
  if (error) return { error };
  atelierLauncher = { dossier: filePaths[0] };
  save();
  return {};
}));
ipcMain.handle('chantierDemande', guard(async (texte, sujet) => {
  texte = String(texte).trim();
  const { dossier, dernier } = atelierLauncher;
  if (!texte) return { error: 'Écris ce que tu veux changer.' };
  if (!dossier || chantier.verifierDossier(dossier)) return { error: "Choisis d'abord le dossier du launcher." };
  const rates = suiviVu?.etat === 'rate' ? suiviVu.rates.map((n) => /^Tests \((\w+)\)$/.exec(n)?.[1]).filter(Boolean).slice(0, 3) : [];
  envoyes = [...new Set([...chantier.fichiers(dossier, sujet, rates), ...(rates.length && dernier ? dernier.changes.map((c) => c.name).filter((n) => fs.existsSync(path.join(dossier, n))) : [])])].slice(0, ai.ENVOI);
  demander('launcher', texte, envoyes);
  await clipboard.writeText(chantier.demande(dossier, envoyes, texte, ai.MARK));
  await shell.openExternal('https://claude.ai/new');
  return {};
}));
function rangerChantier(nouveaute) {
  const { dossier } = atelierLauncher, copies = path.join(app.getPath('userData'), 'chantier'), changes = [...pending.changes];
  const version = nouveaute ? versionSuivante() : null;
  if (version) {
    const i = changes.findIndex((c) => c.name === 'package.json'), texte = (i < 0 ? fs.readFileSync(path.join(dossier, 'package.json')) : changes[i].data).toString();
    const data = Buffer.from(chantier.mettreVersion(texte, version));
    if (i < 0) changes.push({ name: 'package.json', data }); else changes[i] = { ...changes[i], data };
  }
  fs.rmSync(copies, { recursive: true, force: true });
  const gardes = changes.map(({ name }) => { const f = path.join(dossier, ...name.split('/')); return { name, copy: fs.existsSync(f) ? ai.backup(copies, f) : null }; });
  atelierLauncher.dernier = { demande: attente?.id === 'launcher' ? attente.demande : '', date: Date.now(), version, tete: chantier.tete(dossier), changes: gardes };
  save();
  for (const c of changes) ecrire(path.join(dossier, ...c.name.split('/')), c.data);
  if (attente?.id === 'launcher') finAttente();
  pending = null;
  push();
  return { id: 'launcher' };
}
ipcMain.handle('chantierAnnuler', guard(() => {
  const { dossier, dernier } = atelierLauncher;
  if (!dernier) return {};
  for (const { name, copy } of dernier.changes) {
    const f = path.join(dossier, ...name.split('/'));
    if (copy) ecrire(f, fs.readFileSync(copy)); else fs.rmSync(f, { force: true });
  }
  delete atelierLauncher.dernier;
  save();
  return {};
}));
ipcMain.handle('chantierOuvrir', guard(async (quoi) => {
  const depot = depotLauncher();
  if (quoi === 'dossier') { shell.showItemInFolder(path.join(atelierLauncher.dossier, 'package.json')); return {}; }
  if (!depot) return { error: "Je ne trouve pas l'adresse GitHub du launcher." };
  if (quoi === 'github') { await shell.openExternal(`https://github.com/${depot}/actions${suiviVu?.id ? `/runs/${Number(suiviVu.id)}` : ''}`); return {}; }
  if (atelierLauncher.dernier) await clipboard.writeText(atelierLauncher.dernier.demande.split('\n')[0].slice(0, 70) || 'Changement du launcher');
  try { await shell.openExternal(`x-github-client://openRepo/https://github.com/${depot}`); } catch { return { error: "GitHub Desktop ne s'ouvre pas. Installe-le, ou ouvre-le toi-même." }; }
  return {};
}));

// Mon Montage : les captures à retoucher, et l'image terminée
let aRetoucher = null; // capture envoyée par « Retoucher »
const enTexte = (f) => `data:image/${/png$/i.test(f) ? 'png' : 'jpeg'};base64,${fs.readFileSync(f).toString('base64')}`;
const lireImage = (src) => { if (typeof src !== 'string' || src.length > 1e8 || !src.startsWith('data:image/png;base64,')) return null; const i = nativeImage.createFromDataURL(src); return i.isEmpty() ? null : i; };
// Un jeu terminé dans Mon Créateur de jeux
atelier({
  dossier: () => path.join(app.getPath('userData'), 'atelier'),
  autorise: (e) => { const g = senderOf(e); return g && (g.inclus || g.origine); },
  publier({ key, name, html }) {
    let game = games.find((g) => g.projet === key);
    if (game && running.has(game.id)) return { error: 'Ferme le jeu avant de le mettre à jour.' };
    const nouveau = !game || !fs.existsSync(path.dirname(game.path));
    if (nouveau) {
      const file = path.join(newFolder('Mes jeux', name), 'index.html');
      if (game) game.path = file;
      else game = insert({ name, path: file, type: 'web', category: 'jeux', projet: key });
    } else if (game.versions?.length) game.versions.push({ date: Date.now(), demande: 'Publié depuis Mon Créateur de jeux', changes: [{ file: game.path, copy: ai.backup(versionsDir(game.id), game.path) }] }); // modifié avec l'IA : on garde
    fs.writeFileSync(game.path, html);
    save();
    push();
    return { nouveau };
  },
  montage: {
    captures: () => games.filter((g) => g.captures).flatMap((g) => capture.lister(captureDir(g)).map((nom) => ({ g, nom }))).sort((a, b) => b.nom.localeCompare(a.nom)).slice(0, 40).flatMap(({ g, nom }) => {
      try { const f = capture.vignette(path.join(captureDir(g), nom), miniDir(g.id)); return f ? [{ id: g.id, nom, jeu: g.name, mini: enTexte(f) }] : []; } catch { return []; }
    }),
    capture: (d) => { const f = captureFile(d?.id, String(d?.nom)); return f && fs.existsSync(f) ? { src: enTexte(f) } : { error: 'Cette capture a disparu.' }; },
    recu: () => { const r = aRetoucher; aRetoucher = null; return r ? { src: enTexte(r.file), nom: r.nom } : {}; },
    copier: async (src) => { const i = lireImage(src); if (!i) return { error: "L'image n'a pas pu être copiée." }; await clipboard.write([new ClipboardItem({ 'image/png': new Blob([i.toPNG()], { type: 'image/png' }) })]); return {}; },
    jeux: () => games.filter((g) => ouDe(g) === 'jeux' && !g.inclus).map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    couverture: ({ id, src }) => {
      const g = games.find((x) => x.id === id), i = lireImage(src);
      if (!g || !i) return { error: "L'image n'a pas pu être mise." };
      const tmp = path.join(app.getPath('temp'), `montage-${Date.now()}.png`);
      try { fs.writeFileSync(tmp, i.toPNG()); return poserImage(g, id, tmp); } finally { fs.rmSync(tmp, { force: true }); }
    },
  },
});
ipcMain.handle('captureRetoucher', async (_e, id, nom) => {
  const f = captureFile(id, nom), app2 = games.find((g) => (g.inclus || g.origine) === 'montage');
  if (!f || !fs.existsSync(f)) return { error: 'Cette capture a disparu.' };
  if (!app2) return { error: "Mon Montage n'est plus dans le launcher. Remets les applis incluses depuis Personnaliser." };
  aRetoucher = { file: f, nom: games.find((g) => g.id === id).name };
  const w = fenetre(app2.id);
  if (!w) return play(app2.id);
  if (w.isMinimized()) w.restore();
  w.focus();
  w.webContents.executeJavaScript('window.recevoir?.()').catch(() => {});
  return {};
});
ipcMain.handle('remettre', () => {
  const ids = masques;
  masques = {};
  games = integrer(games, masques);
  for (const g of games) if (g.inclus && ids[g.inclus]) g.id = ids[g.inclus];
  save();
  push();
  return { id: games.find((g) => g.inclus && ids[g.inclus])?.id };
});

ipcMain.handle('state', state);
ipcMain.handle('play', (_e, id) => play(id));
ipcMain.handle('choose', (_e, category) => choose(['applis', 'medias', 'fichier', 'dossier'].includes(category) ? category : 'jeux'));
ipcMain.handle('apps', async () => { installed = await scan(sources(app)); return installed; });
ipcMain.handle('addApp', (_e, file) => {
  if (!installed.some((a) => a.path === file)) return { error: 'Appli introuvable.' };
  const { id } = add(file, 'applis');
  push();
  return { id };
});
// Jeux Steam et Epic installés : c'est leur boutique qui les lance
let trouvees = [];
ipcMain.handle('boutiques', async () => {
  trouvees = boutiques.chercher(await boutiques.lieux(app));
  return trouvees.map((j) => ({ name: j.name, path: j.path, boutique: j.boutique, deja: games.some((g) => g.path === j.path) }));
});
ipcMain.handle('ajouterBoutiques', (_e, choix) => {
  const ids = trouvees.filter((j) => choix.includes(j.path) && !games.some((g) => g.path === j.path)).map((j) => {
    const g = insert({ name: j.name, path: j.path, type: 'boutique', boutique: j.boutique, category: 'jeux' });
    if (j.image) try { poserImage(g, g.id, j.image); } catch { /* sans image, le launcher en dessine une */ }
    return g.id;
  });
  verifierTrophees();
  push();
  return ids.length ? { id: ids[0], ids } : { error: 'Coche au moins un jeu.' };
});
ipcMain.handle('envieOuvrir', async (_e, id) => {
  const e = monQuotidien.envies.find((x) => x.id === id);
  if (e?.lien) try { await shell.openExternal(e.lien); } catch { return { error: "Le navigateur n'a pas pu s'ouvrir." }; }
  return {};
});
ipcMain.handle('addSite', (_e, address, name) => addSite(address, name));
ipcMain.handle('saveGroup', (_e, group) => saveGroup(group));
ipcMain.handle('move', (_e, id, category) => {
  const game = games.find((g) => g.id === id);
  if (game && TYPES[game.type] && ['jeux', 'applis'].includes(category)) { game.category = category; save(); }
  push();
});
ipcMain.handle('rename', (_e, id, name) => {
  const game = games.find((g) => g.id === id);
  if (game && String(name).trim()) { game.name = String(name).trim().slice(0, 60); save(); }
  push();
});
function retirer(id) { // les fichiers du jeu restent sur l'ordinateur
  const game = games.find((g) => g.id === id);
  if (game?.inclus) masques[game.inclus] = id;
  dropImages(game);
  if (game && !game.inclus) fs.rmSync(iaDir(game.id), { recursive: true, force: true });
  games = games.filter((g) => g.id !== id);
  for (const g of games) if (g.members) g.members = g.members.filter((m) => m !== id);
  save();
}
ipcMain.handle('remove', (_e, id) => {
  if (!running.has(id)) retirer(id);
  push();
});
ipcMain.handle('folder', (_e, id) => { const g = games.find((x) => x.id === id); if (g && g.type !== 'site' && !['group', 'projet'].includes(g.type) && !g.inclus) shell.showItemInFolder(g.path); });
ipcMain.handle('install', (_e, type) => { if (TYPES[type]?.url) shell.openExternal(TYPES[type].url); });
ipcMain.on('minimize', () => win.minimize());
ipcMain.on('close', () => win.close());
ipcMain.on('ready', () => { ready = true; openAsked(); });

if (process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE) app.setAppUserModelId('com.game.launcher');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const front = () => { win?.restore(); win?.show(); win?.focus(); };
  app.on('second-instance', (_e, argv) => { asked = shortcut.fromArgs(argv); if (asked) openAsked(); else front(); });
  app.on('open-url', (e, url) => { e.preventDefault(); asked = shortcut.fromUrl(url); if (asked) openAsked(); else front(); });
  app.whenReady().then(() => {
    let rate = null;
    try { sauvegarde.appliquer(app.getPath('userData')); } catch (e) { rate = `La sauvegarde n'a pas pu être remise en entier : ${e.message}. Ferme le launcher et rouvre-le pour réessayer.`; }
    load();
    verifierTrophees(true); // ce qui était déjà gagné avant
    partage.charger(restauree);
    nativeTheme.themeSource = perso.theme || reglages.DEFAUTS.theme;
    games = integrer(games, masques);
    save();
    upgradeThumbs();
    maj.nettoyer(majDir());
    const area = screen.getPrimaryDisplay().workAreaSize;
    serve((kind, name) => (kind === 'capture' || kind === 'vignette' ? (() => {
      const [id, ...rest] = name.split('/'), f = captureFile(id, rest.join('/'));
      return f && kind === 'vignette' ? capture.vignette(f, miniDir(id)) : f;
    })() : kind === 'image' ? path.join(imagesDir(), path.basename(name))
      : games.find((g) => g.id === name && mediaType(g.path))?.path));
    win = new BrowserWindow({
      width: Math.min(1180, area.width), height: Math.min(740, area.height), minWidth: 900, minHeight: 600,
      ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 20, y: 22 } } : { frame: false }),
      backgroundColor: couleurFond(), show: false, title: perso.nom || config.nom, icon: path.join(__dirname, 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false, webviewTag: true },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    brancherVues();
    win.once('ready-to-show', () => win?.show()); // pas d'écran vide au démarrage
    const shown = win;
    setTimeout(() => { if (!shown.isDestroyed() && !shown.isVisible()) shown.show(); }, 3000); // au cas où l'affichage tarde
    win.loadFile(path.join(__dirname, 'index.html'));
    win.on('closed', () => { win = null; ready = false; rapide.detruire(); });
    applique(['zoom', 'touche', 'photo']);
    maj.nettoyer(path.join(app.getPath('userData'), 'maj-recue'));
    setTimeout(sauverAuto, 120000); // une fois le démarrage fini
    setInterval(sauverAuto, 900000);
    setTimeout(rappeler, 15000);
    setInterval(rappeler, 600000);
    setTimeout(() => partage.lancer(), 1500);
    setInterval(() => partage.lancer(), 120000);
    win.on('focus', () => { if (partage.age() > 20000) partage.lancer(); }); // on revient sur cet ordinateur
    win.webContents.once('did-finish-load', async () => {
      applique(['zoom']); // remis à 100 % par le chargement
      if (rate) push({ error: rate });
      if (restauree) win?.webContents.send('update', { texte: partage.coupee() ? 'Ta sauvegarde est remise en place. La synchro est arrêtée : tu peux la rallumer dans Personnaliser' : 'Ta sauvegarde est remise en place' });
      else if (avant && avant !== app.getVersion()) win?.webContents.send('update', newer(avant, app.getVersion()) ? { texte: `Tu es revenu à la version ${app.getVersion()}` } : { fait: app.getVersion(), depuis: avant });
      await chercherMaj();
    });
  });
  app.on('window-all-closed', () => app.quit());
  let fini = false, enFin = false;
  app.on('will-quit', (e) => { // les derniers changements partent avant la fermeture
    if (fini || finSansSynchro || !partage.actif()) return;
    e.preventDefault();
    if (enFin) return;
    enFin = true;
    partage.finir().finally(() => { fini = true; app.quit(); });
  });
}
