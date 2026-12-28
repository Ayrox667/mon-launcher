// Même launcher sur plusieurs ordinateurs, par un dossier partagé (Google Drive ; iCloud Drive et OneDrive marchent aussi).
// Chaque ordinateur n'écrit que son propre fichier : appareils/<id>.json. Les contenus sont dans contenu/<sha256>, jamais modifiés.
// Partagés : projets, tâches, notes, textes de Mon Office, sites, applis (leur nom), documents rangés dans le dossier partagé.
// Jamais partagés : jeux, dessins, cartes, favoris, temps de jeu et style.
// Tout est découpé en champs : champ = [valeur, date du changement, anciens contenus]. Le plus récent gagne ; un contenu qui serait perdu est gardé en copie.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { createHash, randomUUID } = require('crypto');
const { refus } = require('./zip');
const { gameFiles } = require('./sauvegarde');
const { INCLUS } = require('./inclus');

const P = fs.promises, FORMAT = 1, DOSSIER = 'Launcher commun', MAX = 200e6;
const BASES = { office: 'mon-office' };
const TACHE = ['texte', 'fait', 'date', 'cree', 'repete', 'suite', 'jourMois'];
const CHAMPS = ['genre', 'vivant', 'nom', 'category', 'image', 'type', 'adresse', 'membres', 'fichiers', 'contenu', 'espace', 'ou', 'notes', ...TACHE];
const UUID = /^[0-9a-f-]{36}$/, SHA = /^[0-9a-f]{64}$/, CLE = /^([0-9a-f-]{36}|app:(office|studio|createur|cartes|pdf|tableau|minijeux|montage)|tache:[0-9a-f-]{36}:[0-9a-f-]{36}|doc:office:[\w.-]{1,80})$/;
const INVALIDE = /[<>:"|?*\\\x00-\x1f]|[. ]$|^\.|^(con|nul|prn|aux|desktop\.ini|thumbs\.db)$/i;

const sha = (b) => createHash('sha256').update(b).digest('hex');
const J = JSON.stringify;
const pareil = (a, b) => J(a) === J(b);
const plat = (s) => String(s).normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const estItem = (k) => UUID.test(k) || k.startsWith('app:');
const objet = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const delai = (p, ms = 20000) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('trop long')), ms); })]).finally(() => clearTimeout(t)); };
const plusRecent = (a, b) => !!b && (!a || b[1] > a[1] || (b[1] === a[1] && J(b[0]) > J(a[0]))); // b l'emporte sur a
function fusion(a, b) {
  const r = { ...a };
  for (const [f, v] of Object.entries(b || {})) if (plusRecent(r[f], v)) r[f] = v;
  return r;
}
const vit = (r) => r.vivant?.[0] === true || r.genre?.[0] === 'ici';
const val = (r, f) => r[f]?.[0];
// Ne garde que ce qui se partage. Le reste est oublié, sans jamais passer pour une suppression.
function trier(reg) {
  const ok = {};
  for (const [k, r] of Object.entries(objet(reg))) {
    if (!CLE.test(k) || val(objet(r), 'genre') === 'code' || (val(objet(r), 'genre') === 'ici' && val(r, 'category') !== 'applis')) continue;
    ok[k] = {};
    for (const f of CHAMPS) { const v = objet(r)[f]; if (Array.isArray(v) && Number.isFinite(v[1])) ok[k][f] = [v[0], v[1], ...(Array.isArray(v[2]) ? [v[2]] : [])]; }
    if (/^app:[^o]/.test(k)) delete ok[k].fichiers;
  }
  return ok;
}
const vide = () => ({ appareil: randomUUID(), actif: false, dossier: null, date: null, reg: {}, alias: {}, ici: [], vus: {}, lus: {}, cache: {}, remplace: [] });

async function ecrire(file, data) { // jamais de fichier à moitié écrit sous le vrai nom
  const tmp = `${file}.${process.pid}.tmp`;
  await P.writeFile(tmp, data);
  for (let n = 0; ; n++) {
    try { return await P.rename(tmp, file); } catch (err) { // OneDrive ou l'antivirus lit le fichier : on attend un peu
      if (n === 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) { await P.rm(tmp, { force: true }).catch(() => {}); throw err; }
      await new Promise((r) => setTimeout(r, 200 * (n + 1)));
    }
  }
}
// Google Drive accepte deux dossiers du même nom et affiche alors « nom (1) » : on lit dans tous, on écrit dans le premier
async function jumeaux(parent, nom) {
  const motif = new RegExp(`^${nom}( \\(\\d+\\))?$`);
  return (await delai(P.readdir(parent))).filter((n) => motif.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((n) => path.join(parent, n));
}
function racine(dossier) { // l'utilisateur peut avoir choisi notre dossier lui-même
  return path.basename(dossier) === DOSSIER || fs.existsSync(path.join(dossier, 'appareils')) ? dossier : path.join(dossier, DOSSIER);
}
// « Mon Drive » dans le dossier de Google Drive ; son nom dépend de la langue
function monDrive(dir) {
  try {
    const noms = fs.readdirSync(dir).filter((n) => !/^[.$]/.test(n));
    const nom = noms.find((n) => /^(my|mon) drive( \(.*\))?$/i.test(n.normalize('NFC')));
    return nom && path.join(dir, nom);
  } catch { return null; }
}
// Sur Windows, Google Drive est un disque à part (souvent G:). Cherché sans bloquer : un disque réseau éteint peut mettre longtemps à répondre.
let disque = null;
async function chercherDisque() {
  if (process.platform !== 'win32' || (disque && fs.existsSync(disque))) return;
  const essais = [...'GHIJKLMNOPQRSTUVWXYZDEF'].flatMap((l) => ['My Drive', 'Mon Drive'].map((n) => `${l}:\\${n}`));
  const vus = await Promise.all(essais.map((d) => delai(P.stat(d), 3000).then((s) => s.isDirectory(), () => false)));
  disque = essais.find((_, i) => vus[i]) || null;
}
// Dossiers partagés déjà installés sur cet ordinateur
function services() {
  const home = os.homedir(), list = [];
  const ajoute = (nom, dir) => { if (dir && fs.existsSync(dir) && !list.some((s) => s.nom === nom)) list.push({ nom, dir }); };
  if (process.platform === 'darwin') {
    try { for (const d of fs.readdirSync(path.join(home, 'Library/CloudStorage')).sort()) if (/^GoogleDrive/.test(d)) ajoute('Google Drive', monDrive(path.join(home, 'Library/CloudStorage', d))); } catch { /* aucun */ }
  } else ajoute('Google Drive', disque);
  ajoute('Google Drive', monDrive(home)); // réglé pour garder une copie sur l'ordinateur
  if (process.platform === 'darwin') {
    ajoute('iCloud Drive', path.join(home, 'Library/Mobile Documents/com~apple~CloudDocs'));
    try {
      for (const d of fs.readdirSync(path.join(home, 'Library/CloudStorage'))) {
        const dir = path.join(home, 'Library/CloudStorage', d);
        if (/^OneDrive/.test(d)) ajoute('OneDrive', dir);
        if (/^Dropbox/.test(d)) ajoute('Dropbox', dir);
      }
    } catch { /* aucun */ }
  } else {
    ajoute('iCloud Drive', path.join(home, 'iCloudDrive'));
    ajoute('OneDrive', process.env.OneDrive || path.join(home, 'OneDrive'));
  }
  ajoute('Dropbox', path.join(home, 'Dropbox'));
  return list;
}

// Dans la page d'une appli incluse : lire et écrire ses documents
const LIRE = (base) => `new Promise((ok, no) => { let neuf = false; const r = indexedDB.open(${J(base)});
  r.onupgradeneeded = () => { neuf = true; r.result.createObjectStore('docs', { keyPath: 'id' }); }; r.onerror = () => no(r.error);
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('docs')) { db.close(); return ok(null); }
    const q = db.transaction('docs').objectStore('docs').getAll(); q.onerror = () => no(q.error);
    q.onsuccess = () => { db.close(); ok({ neuf, docs: q.result.map(({ date, ...d }) => [String(d.id), Number(date) || 0, JSON.stringify(d)]) }); }; }; })`;
// N'écrit un document que s'il n'a pas bougé depuis la lecture ; rend ceux qui ont été refusés
const METTRE = (base, ops) => `new Promise((ok, no) => { const refuses = [], ops = ${J(ops)}, r = indexedDB.open(${J(base)});
  r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }); r.onerror = () => no(r.error);
  r.onsuccess = () => { const db = r.result, t = db.transaction('docs', 'readwrite'), s = t.objectStore('docs');
    t.oncomplete = () => { db.close(); ok(refuses); }; t.onabort = t.onerror = () => no(t.error);
    for (const o of ops) { const q = s.get(o.id); q.onsuccess = () => { let la = null; if (q.result) { const { date, ...d } = q.result; la = JSON.stringify(d); }
      if (la !== o.attendu) refuses.push(o.id); else if (o.json === null) s.delete(o.id); else s.put({ ...JSON.parse(o.json), date: o.date }); }; } }; })`;

function synchro(ctx) {
  const fichier = () => path.join(ctx.userData(), 'synchro.json');
  let e = vide(), enCours = null, encore = false, timer = null, erreur = null, attente = 0, bloque = false, tropGros = [], manque = [];
  const garder = () => { fs.mkdirSync(ctx.userData(), { recursive: true }); const tmp = `${fichier()}.tmp`; fs.writeFileSync(tmp, J(e)); fs.renameSync(tmp, fichier()); };

  const canon = (k) => { for (let n = 0; e.alias[k] && n < 50; n++) k = e.alias[k]; return k; };
  let lieux = services();
  // Un document voyage par iCloud Drive ou OneDrive : on retient seulement où il est dedans
  function dansPartage(file) {
    for (const s of lieux) {
      const r = path.relative(s.dir, file).split(path.sep).join('/').normalize('NFC');
      if (r && !path.isAbsolute(r) && !r.split('/').some((p) => INVALIDE.test(p))) return { s: s.nom, r };
    }
    return null;
  }
  const appDe = (g) => g.inclus || g.origine;
  const cle = (g) => canon(appDe(g) ? `app:${appDe(g)}` : g.cle || g.id);
  function genre(g) { // null : reste sur cet ordinateur
    if (appDe(g)) return 'app';
    if (g.type === 'site' || g.type === 'projet') return g.type;
    if (g.type === 'group') return ctx.games().some((x) => g.members.includes(x.id) && x.type !== 'group' && genre(x)) ? 'groupe' : null; // un groupe de jeux ne part pas
    if (g.type === 'fichier' || g.type === 'dossier') return dansPartage(g.path) ? 'document' : null;
    return g.category === 'applis' && !ctx.ai.isCode(g.path) ? 'ici' : null;
  }
  const locaux = () => { const m = new Map(); for (const g of ctx.games()) if (genre(g) && !m.has(cle(g))) m.set(cle(g), g); return m; };

  function charger(restauree) {
    try { e = { ...vide(), ...JSON.parse(fs.readFileSync(fichier(), 'utf8')) }; } catch { return; }
    if (restauree) { // une sauvegarde vient d'être remise : on repart de zéro, sinon elle effacerait les changements récents
      const { appareil, dossier, remplace, actif } = e;
      e = { ...vide(), dossier, remplace: [...remplace, appareil], coupee: actif };
      garder();
    }
    // Avant la 0.16, tout partait : on retire le reste du dossier partagé
    const reg = trier(e.reg);
    if (e.temps || J(reg) !== J(e.reg)) { e.reg = reg; delete e.temps; e.purger = true; }
  }

  // --- Lecture de cet ordinateur
  async function hache(file) {
    const s = await P.stat(file), c = e.cache[file];
    if (c && c[0] === s.size && c[1] === s.mtimeMs) return c[2];
    const h = sha(await P.readFile(file));
    e.cache[file] = [s.size, s.mtimeMs, h];
    return h;
  }
  async function manifeste(g) { // liste des fichiers d'un jeu, ou undefined s'il ne peut pas voyager
    let found;
    try { found = gameFiles(g, ctx.documents(), ctx.ai); } catch { return undefined; }
    if (!found) return undefined;
    const liste = {}, vrais = {};
    let taille = 0;
    for (const f of found.files) {
      const rel = f.split(path.sep).join('/').normalize('NFC');
      if (rel.split('/').some((p) => INVALIDE.test(p))) continue;
      taille += (await P.stat(path.join(found.dir, f))).size;
      if (taille > MAX) { tropGros.push(g.name); return undefined; }
      vrais[rel] = path.join(found.dir, f);
    }
    for (const rel of Object.keys(vrais).sort()) liste[rel] = await hache(vrais[rel]);
    const principal = path.relative(found.dir, g.path).split(path.sep).join('/').normalize('NFC');
    if (!liste[principal]) return undefined;
    const json = J({ principal, liste });
    return { h: sha(json), json, vrais, liste, dir: found.dir };
  }
  async function imageDe(nom, fournir) {
    if (!nom) return null;
    const file = path.join(ctx.images(), nom);
    try { const h = await hache(file); fournir.set(h, () => P.readFile(file)); return { h, ext: path.extname(nom).slice(1) }; } catch { return undefined; }
  }
  async function champsDe(g, k, table, fournir) {
    const type = genre(g), c = { genre: type, nom: g.name, image: await imageDe(g.image, fournir) };
    if (type !== 'ici') c.vivant = true;
    if (type !== 'app') c.category = g.category;
    c.espace = g.espace || null;
    if (type === 'document') { c.type = g.type; c.ou = dansPartage(g.path); }
    if (type === 'projet') c.notes = g.notes;
    if (type === 'site') c.adresse = g.path;
    if (type === 'groupe' || type === 'projet') {
      const mine = g.members.map((id) => ctx.games().find((x) => x.id === id)).filter((x) => x && genre(x)).map(cle);
      c.membres = [...new Set([...mine, ...(val(e.reg[k] || {}, 'membres') || []).map(canon).filter((m) => !table.has(m))])].sort(); // on garde ceux qui manquent ici
    }
    if (appDe(g) === 'office') {
      const m = g.inclus ? null : await manifeste(g);
      if (m) {
        fournir.set(m.h, async () => Buffer.from(m.json));
        for (const [rel, h] of Object.entries(m.liste)) fournir.set(h, () => P.readFile(m.vrais[rel]));
      }
      c.fichiers = m && m.h;
      c.manifeste = m;
    }
    return c;
  }

  // --- Lecture des autres ordinateurs
  async function lireAppareils(dirs) {
    const autres = new Map();
    let incomplet = false;
    for (const dir of dirs) for (const f of await delai(P.readdir(dir))) {
      if (/^\..*\.icloud$/.test(f)) incomplet = true; // pas encore téléchargé
      const id = f.slice(0, 36);
      if (!/^( \(\d+\))?\.json$/.test(f.slice(36)) || !UUID.test(id) || id === e.appareil) continue;
      let d;
      try { d = JSON.parse(await delai(P.readFile(path.join(dir, f), 'utf8'))); } catch { incomplet = true; continue; }
      if (d?.format > FORMAT) throw refus("Ton autre ordinateur a un launcher plus récent. Mets celui-ci à jour pour continuer la synchro.");
      if (d?.format !== FORMAT || d.id !== id || (Number(d.date) || 0) < (autres.get(id)?.date ?? -1)) continue; // en double : le plus récent
      const reg = trier(d.reg);
      autres.set(id, { id, reg, alias: objet(d.alias), version: String(d.version), date: Number(d.date) || 0 });
      e.vus[id] = { nom: String(d.nom).slice(0, 40), plateforme: String(d.plateforme), date: Number(d.date) || 0, ici: Array.isArray(d.ici) ? d.ici.filter((k) => CLE.test(k)) : [], remplace: Array.isArray(d.remplace) ? d.remplace : [] };
    }
    return { autres: [...autres.values()], incomplet };
  }

  async function faire() {
    await chercherDisque();
    lieux = services();
    // La lettre du disque de Google Drive peut changer : on le suit s'il contient bien notre dossier
    const google = lieux.find((s) => s.nom === 'Google Drive')?.dir;
    if (e.google && google && !fs.existsSync(e.dossier) && fs.existsSync(path.join(google, DOSSIER))) e.dossier = google;
    if (!fs.existsSync(e.dossier)) throw refus('Le dossier partagé est introuvable. Vérifie que Google Drive est ouvert et connecté.');
    const base = racine(e.dossier), dirA = path.join(base, 'appareils'), dirC = path.join(base, 'contenu');
    await P.mkdir(dirA, { recursive: true });
    await P.mkdir(dirC, { recursive: true });
    if (!fs.existsSync(path.join(base, 'A LIRE.txt'))) await P.writeFile(path.join(base, 'A LIRE.txt'), "Ce dossier relie tes launchers entre eux. Ne l'efface pas et ne change rien dedans.\r\n");
    const bases = path.basename(base).startsWith(DOSSIER) ? await jumeaux(path.dirname(base), DOSSIER) : [base];
    const tous = async (nom) => (await Promise.all(bases.map((b) => jumeaux(b, nom)))).flat();
    const dirsC = await tous('contenu'), presents = new Set((await Promise.all(dirsC.map((d) => delai(P.readdir(d))))).flat());
    const { autres, incomplet } = await lireAppareils(await tous('appareils'));
    const premiere = !Object.keys(e.reg).length;
    if (premiere && incomplet) throw refus("Le dossier partagé n'a pas fini de se télécharger. Le launcher réessaie tout seul dans un instant.");
    attente = 0;
    tropGros = [];
    let modifie = false;

    // Un même élément ajouté des deux côtés n'a plus qu'une clé
    for (const a of autres) for (const [de, vers] of Object.entries(a.alias)) if (UUID.test(de) && UUID.test(String(vers)) && vers < de) e.alias[de] = vers;
    const ranger = (o, joindre) => { for (const k of Object.keys(o)) { const c = canon(k); if (c !== k) { o[c] = joindre(o[c], o[k]); delete o[k]; } } };
    const rem = {};
    for (const a of autres) for (const [k, r] of Object.entries(a.reg)) rem[canon(k)] = fusion(rem[canon(k)], r);
    const normaliser = () => { ranger(e.reg, fusion); ranger(rem, fusion); e.ici = [...new Set(e.ici.map(canon))]; };
    normaliser();

    // Reconnaître ce qui existe déjà des deux côtés
    const chezEux = () => new Set(Object.values(e.vus).flatMap((v) => v.ici.map(canon)));
    let table = locaux();
    for (const k of Object.keys(rem)) {
      const r = fusion(e.reg[k], rem[k]);
      if (!UUID.test(k) || table.has(k) || !vit(r)) continue;
      for (const [kl, g] of table) {
        if (!UUID.test(kl) || chezEux().has(kl) || genre(g) !== val(r, 'genre')) continue;
        const type = genre(g);
        const oui = type === 'site' ? val(r, 'adresse') === g.path : type === 'document' ? pareil(val(r, 'ou'), dansPartage(g.path)) : type === 'ici' && !!plat(g.name) && plat(val(r, 'nom')) === plat(g.name);
        if (!oui) continue;
        if (e.reg[kl]) { const [petit, grand] = [k, kl].sort(); e.alias[grand] = petit; normaliser(); }
        g.cle = canon(k);
        modifie = true;
        break;
      }
      table = locaux();
    }
    const nouveau = (k) => !e.ici.includes(k);
    // Une appli qui manquait vient d'être installée ici : elle reprend sa place dans les projets et les groupes
    for (const [k, g] of table) {
      if (['groupe', 'projet'].includes(genre(g))) for (const m of val(e.reg[k] || {}, 'membres') || []) {
        const x = table.get(canon(m));
        if (x && nouveau(canon(m)) && !g.members.includes(x.id)) { g.members.push(x.id); modifie = true; }
      }
    }

    // État de cet ordinateur
    const fournir = new Map(), cur = {};
    for (const [k, g] of table) cur[k] = await champsDe(g, k, table, fournir);
    for (const [k, g] of table) if (genre(g) === 'projet') for (const t of g.taches) cur[`tache:${k}:${t.id}`] = { vivant: true, ...Object.fromEntries(TACHE.map((f) => [f, t[f] ?? null])) };
    const dates = {}, textes = {}, perdus = new Set(), lues = new Set();
    const appId = (a) => ctx.games().find((g) => appDe(g) === a)?.id || ctx.masques()[a] || INCLUS.find((x) => x.key === a).id;
    const plusNeuf = (k) => Object.entries(rem[k] || {}).some(([f, v]) => plusRecent(e.reg[k]?.[f], v));
    for (const a of Object.keys(BASES)) {
      const id = appId(a), last = ctx.games().find((g) => g.id === id)?.last || 0, debut = `doc:${a}:`;
      if (ctx.running(id)) continue;
      const miens = Object.keys(e.reg).filter((k) => k.startsWith(debut) && vit(e.reg[k]));
      const recus = Object.keys(rem).some((k) => k.startsWith(debut) && plusNeuf(k));
      const existe = fs.existsSync(path.join(ctx.userData(), 'Partitions', id, 'IndexedDB'));
      if (e.lus[a] === last && !recus && miens.every((k) => presents.has(val(e.reg[k], 'contenu')))) continue;
      const lu = existe ? await ctx.verrou(() => (ctx.running(id) ? undefined : ctx.page(id, LIRE(BASES[a])))) : { neuf: true, docs: [] };
      if (!lu) continue; // ouverte entre-temps, ou refaite par l'IA avec un autre rangement
      lues.add(a);
      if (lu.neuf) for (const k of miens) perdus.add(k); // documents disparus d'un coup : on les remet, on ne les supprime pas partout
      for (const [docId, date, json] of lu.docs) {
        const k = debut + docId;
        if (!CLE.test(k)) continue;
        const h = sha(json);
        cur[k] = { contenu: h, vivant: true };
        dates[k] = date;
        textes[k] = json;
        fournir.set(h, async () => Buffer.from(json));
      }
      if (!lu.neuf) for (const k of miens) if (!cur[k]) e.reg[k].vivant = [val(e.reg[k], 'contenu'), Math.max(Date.now(), e.reg[k].vivant[1] + 1)]; // supprimé ici ; on note quelle version
      e.lus[a] = last;
    }

    // Ce qui a changé ici depuis la dernière fois
    const forcer = new Set();
    for (const [k, c] of Object.entries(cur)) {
      const now = Date.now(), r = e.reg[k] ??= {}, connu = fusion(r, rem[k]);
      const arrive = (estItem(k) ? nouveau(k) : !Object.keys(r).length) && Object.keys(connu).length;
      if (arrive) forcer.add(k); // déjà connu ailleurs : l'autre ordinateur donne le nom, l'image et le style
      for (const f of CHAMPS) {
        const v = c[f], old = r[f];
        if (v === undefined || (old && pareil(old[0], v))) continue;
        const lourd = f === 'contenu' || f === 'fichiers' || f === 'notes';
        if (rem[k]?.[f] && pareil(rem[k][f][0], v) && plusRecent(old, rem[k][f])) { r[f] = rem[k][f]; continue; }
        if (arrive && !lourd && f !== 'vivant' && connu[f]) continue;
        const date = lourd && !old && v === null ? 0 : lourd && !old ? Math.min(now, dates[k] || (premiere ? 1 : now)) : now;
        r[f] = [v, old ? Math.max(date, old[1] + 1) : date, // l'appli d'origine (null, 0) ne remplace jamais une version modifiée
          ...(lourd ? [[...(old?.[2] || []), ...(old ? [f === 'notes' ? sha(old[0]) : old[0]] : [])].slice(-60)] : [])];
        if (f === 'vivant' && connu.vivant) r[f][1] = Math.max(r[f][1], connu.vivant[1] + 1);
        if (f === 'contenu' && old) r.vivant = [true, Math.max(now, (r.vivant?.[1] || 0) + 1)]; // modifié ici : une suppression plus ancienne ne compte plus
      }
    }
    for (const k of Object.keys(e.reg)) if (k.startsWith('tache:') && !cur[k] && vit(e.reg[k]) && cur[k.slice(6, 42)]) e.reg[k].vivant = [false, Math.max(Date.now(), e.reg[k].vivant[1] + 1)];
    const encoreLa = new Set(ctx.games().map(cle)); // un document sorti du dossier partagé n'est pas supprimé
    for (const k of e.ici) if (!cur[k] && !encoreLa.has(k) && e.reg[k] && val(e.reg[k], 'genre') !== 'ici' && vit(e.reg[k])) e.reg[k].vivant = [false, Math.max(Date.now(), e.reg[k].vivant[1] + 1)];

    // Les contenus partent avant la liste qui en parle
    for (const c of Object.values(cur)) {
      const h = [c.contenu, c.fichiers, c.image?.h, ...Object.values(c.manifeste?.liste || {})].filter(Boolean);
      for (const x of h) if (!presents.has(x)) {
        const data = await fournir.get(x)();
        if (sha(data) !== x) { encore = true; continue; } // modifié pendant la copie : au prochain tour
        await ecrire(path.join(dirC, x), data);
        presents.add(x);
      }
    }

    // --- Appliquer ce qui vient des autres
    const prendre = async (h) => { // null si le nuage ne l'a pas encore apporté
      if (!SHA.test(String(h))) return null;
      for (const d of dirsC) try { const b = await delai(P.readFile(path.join(d, h))); if (sha(b) === h) return b; } catch { /* pas encore là, ou dans le jumeau */ }
      attente++;
      return null;
    };
    const aFaire = [...new Set([...Object.keys(rem).filter(plusNeuf), ...forcer, ...perdus])];
    const ordre = (k) => (k.startsWith('doc') ? 2 : k.startsWith('tache') ? 5 : val(fusion(e.reg[k], rem[k]), 'genre') === 'groupe' || val(fusion(e.reg[k], rem[k]), 'genre') === 'projet' ? 4 : 3);
    aFaire.sort((a, b) => ordre(a) - ordre(b));

    const docs = {};
    for (const k of aFaire.filter((x) => x.startsWith('doc:'))) (docs[k.split(':')[1]] ??= []).push(k);
    for (const [a, cles] of Object.entries(docs)) {
      if (!lues.has(a)) continue; // appli ouverte : ce sera fait quand elle se fermera
      const ops = [], adopter = {};
      for (const k of cles) {
        const r = fusion(e.reg[k], rem[k]), docId = k.slice(`doc:${a}:`.length), ici = cur[k]?.contenu, veut = val(r, 'contenu'), avant = r.contenu?.[2] || [];
        if (!vit(r)) {
          const sur = val(r, 'vivant');
          if (ici && ici !== sur && !avant.includes(ici)) { e.reg[k] = { ...e.reg[k], vivant: [true, Math.max(Date.now(), r.vivant[1] + 1)] }; continue; } // changé ici sans que l'autre le sache : il reste
          if (ici) ops.push({ id: docId, attendu: textes[k], json: null });
          adopter[docId] = [k, r];
          continue;
        }
        if (ici !== veut) {
          const data = await prendre(veut);
          if (!data) continue;
          let d;
          try { d = JSON.parse(data.toString()); } catch { continue; }
          if (String(d?.id) !== docId) continue;
          if (ici && !avant.includes(ici)) { // modifié des deux côtés : on garde les deux
            const h = sha(docId + ici), mien = JSON.parse(textes[k]), id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
            if (!cur[`doc:${a}:${id}`]) ops.push({ id, attendu: null, json: J({ ...mien, id, name: `${mien.name} (version de ${nomIci()})` }), date: dates[k] || Date.now() });
          }
          ops.push({ id: docId, attendu: textes[k] ?? null, json: data.toString(), date: r.contenu[1] });
        }
        adopter[docId] = [k, r];
      }
      const id = appId(a);
      let refuses = [];
      if (ops.length) {
        refuses = await ctx.verrou(() => (ctx.running(id) ? null : ctx.page(id, METTRE(BASES[a], ops))));
        if (!refuses) { delete e.lus[a]; continue; }
        delete e.lus[a]; // relu au prochain tour, pour envoyer les copies
        encore = true;
      }
      for (const [docId, [k, r]] of Object.entries(adopter)) if (!refuses.includes(docId)) e.reg[k] = r;
    }

    for (const k of aFaire) {
      const r = fusion(e.reg[k], rem[k]);
      if (k.startsWith('doc:')) continue;
      if (k.startsWith('tache:') ? poserTache(k, r, cur[k]) : await poserItem(k, r, cur[k], prendre)) modifie = true;
    }

    table = locaux();
    e.ici = [...table.keys()].filter((k) => e.reg[k]);
    const dispo = chezEux();
    manque = [...dispo].filter((k) => !table.has(k)).map((k) => fusion(e.reg[k], rem[k])).filter((r) => vit(r) && val(r, 'genre') === 'ici').map((r) => String(val(r, 'nom')).slice(0, 60)).sort();
    const corps = { format: FORMAT, id: e.appareil, nom: nomIci(), plateforme: ctx.plateforme, version: ctx.version, reg: e.reg, alias: e.alias, ici: e.ici, remplace: e.remplace };
    const mien = path.join(dirA, `${e.appareil}.json`), empreinte = sha(J(corps));
    if (empreinte !== e.publie || Date.now() - (e.publieLe || 0) > 6 * 36e5 || !fs.existsSync(mien)) {
      await ecrire(mien, J({ ...corps, date: Date.now() }));
      e.publie = empreinte;
      e.publieLe = Date.now();
    }
    const ancien = (v) => { const [a, b] = v.split('.').map(Number); return !(a > 0 || b >= 16); };
    if (e.purger && !incomplet && !autres.some((a) => !e.remplace.includes(a.id) && ancien(a.version))) { if (await menage(dirsC, presents, autres, prendre, 36e5) === 0) delete e.purger; } // trop récents : au prochain tour
    else if (!incomplet && Date.now() - (e.menage ||= Date.now()) > 7 * 864e5) await menage(dirsC, presents, autres, prendre);
    e.date = Date.now();
    return modifie;
  }

  async function menage(dirsC, presents, autres, prendre, age = 30 * 864e5) { // contenus dont plus personne ne parle depuis un mois
    const utiles = new Set(), listes = [];
    let restent = 0;
    for (const reg of [e.reg, ...autres.map((a) => a.reg)]) for (const r of Object.values(reg)) for (const [f, v] of Object.entries(r)) {
      if (typeof v[0] === 'string') utiles.add(v[0]);
      if (v[0]?.h) utiles.add(v[0].h);
      if (f === 'fichiers' && v[0]) listes.push(v[0]);
    }
    try { for (const h of listes) for (const x of Object.values(JSON.parse((await prendre(h)).toString()).liste)) utiles.add(x); } catch { return; } // une liste manque : on n'efface rien
    for (const h of presents) {
      if (!SHA.test(h) || utiles.has(h)) continue;
      for (const d of dirsC) {
        const f = path.join(d, h);
        if (!fs.existsSync(f)) continue;
        if (Date.now() - (await P.stat(f)).mtimeMs > age) await P.rm(f, { force: true }); else restent++;
      }
    }
    for (const f of Object.keys(e.cache)) if (!fs.existsSync(f)) delete e.cache[f];
    e.menage = Date.now();
    return restent;
  }

  async function mettreImage(cible, target, v, prendre) {
    if (v === null) { ctx.enleverImage(cible); return true; }
    if (!['jpg', 'png'].includes(v?.ext)) return false;
    const data = await prendre(v.h);
    return !!data && ctx.mettreImage(cible, target, data, v.ext);
  }
  async function lireListe(h, prendre) {
    const brut = await prendre(h);
    if (!brut) return null;
    let m;
    try { m = JSON.parse(brut.toString()); } catch { return null; }
    const liste = Object.entries(objet(m?.liste));
    if (!liste.length || !liste.some(([rel]) => rel === m.principal) || liste.some(([rel]) => rel.split('/').some((p) => !p || INVALIDE.test(p))) || !ctx.ai.isCode(m.principal)) return null;
    const fichiers = {};
    for (const [rel, x] of liste) { const d = await prendre(x); if (!d) return null; fichiers[rel] = d; }
    return { principal: m.principal, fichiers };
  }
  const poserFichiers = (dir, fichiers) => { for (const [rel, d] of Object.entries(fichiers)) { const f = path.join(dir, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); } };
  const membresDe = (r) => (Array.isArray(val(r, 'membres')) ? val(r, 'membres') : []).map((m) => locaux().get(canon(String(m)))?.id).filter(Boolean);

  function poserTache(k, r, c) {
    const p = locaux().get(k.slice(6, 42)), id = k.slice(43), t = p?.taches?.find((x) => x.id === id);
    if (!p?.taches || (t && c && TACHE.some((f) => !pareil(t[f] ?? null, c[f])))) return false; // projet absent, ou tâche qui vient de changer ici
    if (!vit(r)) p.taches = p.taches.filter((x) => x !== t);
    else {
      const date = val(r, 'date'), neuve = { id, texte: String(val(r, 'texte') ?? '').slice(0, 200), fait: val(r, 'fait') === true, date: /^\d{4}-\d\d-\d\d$/.test(date) ? date : null, cree: Number(val(r, 'cree')) || 0 };
      if (t) for (const f of ['repete', 'suite', 'jourMois']) delete t[f];
      if (['jour', 'ecole', 'semaine', 'mois'].includes(val(r, 'repete'))) neuve.repete = val(r, 'repete');
      if (UUID.test(val(r, 'suite') || '')) neuve.suite = val(r, 'suite');
      if (Number.isInteger(val(r, 'jourMois'))) neuve.jourMois = val(r, 'jourMois');
      if (t) Object.assign(t, neuve); else p.taches.push(neuve);
    }
    e.reg[k] = r;
    return true;
  }
  // Rend vrai si la bibliothèque a changé
  async function poserItem(k, r, c, prendre) {
    let g = locaux().get(k);
    const type = val(r, 'genre'), nom = String(val(r, 'nom') || '').trim().slice(0, 60);
    if (!vit(r)) {
      if (g) { if (ctx.running(g.id)) return false; ctx.retirer(g.id); }
      e.reg[k] = r;
      return !!g;
    }
    if (type === 'ici' && !g) { e.reg[k] = r; return false; } // à installer sur cet ordinateur
    if (!nom) return false;
    let neuf = false;
    if (!g) {
      const id = ctx.games().some((x) => x.id === k) ? randomUUID() : k;
      if (type === 'app') g = ctx.remettre(k.slice(4));
      else if (type === 'site') { if (/^https?:\/\//.test(val(r, 'adresse'))) g = ctx.inserer({ id, cle: k, name: nom, path: val(r, 'adresse'), type: 'site', category: 'sites' }); }
      else if (type === 'groupe') { const members = membresDe(r); if (members.length) g = ctx.inserer({ id, cle: k, name: nom, members, type: 'group', category: 'groupes' }); }
      else if (type === 'projet') g = ctx.inserer({ id, cle: k, name: nom, members: membresDe(r), type: 'projet', category: 'projets', taches: [], notes: '' });
      else if (type === 'document') {
        const ou = val(r, 'ou'), lieu = lieux.find((s) => s.nom === ou?.s), bouts = String(ou?.r || '').split('/');
        if (lieu && ['fichier', 'dossier'].includes(val(r, 'type')) && !bouts.some((p) => INVALIDE.test(p) || !p)) g = ctx.inserer({ id, cle: k, name: nom, path: path.join(lieu.dir, ...bouts), type: val(r, 'type'), category: 'documents' });
      }
      if (!g) return false;
      neuf = true;
      e.reg[k] = type === 'app' ? { ...e.reg[k], vivant: r.vivant } : { ...r };
      if (type !== 'app') delete e.reg[k].image;
      c = { notes: '', espace: null, nom: g.name, category: g.category, image: g.image ? undefined : null, fichiers: k === 'app:office' && !g.origine ? null : val(r, 'fichiers') };
    }
    let change = neuf;
    const reg = e.reg[k];
    for (const f of ['nom', 'category', 'espace', 'membres', 'image', 'notes', 'fichiers']) {
      if (!r[f]) continue;
      const v = r[f][0];
      if (c && pareil(v, c[f])) { reg[f] = r[f]; continue; }
      if (f === 'nom') { if (g.name !== c.nom) continue; g.name = nom; }
      if (f === 'category') { reg[f] = r[f]; continue; }
      if (f === 'espace') { if ((g.espace || null) !== c.espace) continue; if (['jeux', 'travail', 'deux'].includes(v)) g.espace = v; else delete g.espace; }
      if (f === 'notes') {
        if (g.notes !== c.notes) continue;
        const perdu = c.notes && !(r.notes[2] || []).includes(sha(c.notes)) && !String(v).includes(c.notes);
        g.notes = perdu ? `${v}\n\n--- Version de ${nomIci()} ---\n${c.notes}` : String(v);
        if (perdu) encore = true; // le texte réuni repart vers l'autre ordinateur
      }
      if (f === 'membres') { const veut = membresDe(r); g.members = [...g.members.filter((id) => { const x = ctx.games().find((y) => y.id === id); return x && (!genre(x) || veut.includes(id)); }), ...veut.filter((id) => !g.members.includes(id))]; }
      if (f === 'image' && !await mettreImage(g, g.id, v, prendre)) continue;
      if (f === 'fichiers' && !await changerFichiers(g, r.fichiers, c, prendre)) continue;
      reg[f] = r[f];
      change = true;
    }
    for (const f of ['genre', 'vivant', 'type', 'adresse', 'ou']) if (r[f]) reg[f] = r[f];
    return change;
  }
  async function changerFichiers(g, [veut, , avant = []], c, prendre) {
    if (ctx.running(g.id)) return false;
    if (veut === null) { if (!g.origine) return !!g.inclus; ctx.redevenir(g); return true; }
    const m = await lireListe(veut, prendre);
    if (!m) return false;
    if (g.inclus) { // l'autre ordinateur l'a modifiée avec l'IA
      const dir = ctx.dossierNeuf('Mes applis', g.name);
      if (ctx.running(g.id)) return false;
      poserFichiers(dir, m.fichiers);
      Object.assign(g, { path: path.join(dir, ...m.principal.split('/')), origine: g.inclus });
      delete g.inclus;
      return true;
    }
    const la = await manifeste(g);
    if (!la || la.h !== c.fichiers || ctx.running(g.id)) return false; // vient de changer ici
    const changes = Object.entries(m.fichiers).filter(([rel, d]) => la.liste[rel] !== sha(d)).map(([rel]) => path.join(la.dir, ...rel.split('/')));
    const partis = Object.keys(la.liste).filter((rel) => !m.fichiers[rel]).map((rel) => la.vrais[rel]);
    if (!avant.includes(la.h)) g.versions = [...(g.versions || []), { changes: [...changes, ...partis].map((file) => ({ file, copy: fs.existsSync(file) ? ctx.ai.backup(ctx.versions(g.id), file) : null })) }]; // modifié des deux côtés : « Revenir en arrière » le remet
    poserFichiers(la.dir, m.fichiers);
    for (const f of partis) fs.rmSync(f, { force: true });
    g.path = path.join(la.dir, ...m.principal.split('/'));
    return true;
  }

  const nomIci = () => os.hostname().replace(/\.(local|lan|home)$/i, '').slice(0, 40) || ctx.plateforme;

  // --- Quand
  function lancer() {
    if (!e.actif || bloque) return Promise.resolve();
    if (enCours) { encore = true; return enCours; }
    clearTimeout(timer);
    timer = null;
    enCours = (async () => {
      let modifie = false;
      for (let n = 0; n < 3; n++) {
        encore = false;
        try { modifie = await faire() || modifie; erreur = null; } catch (err) { erreur = err.clair ? err.message : `La synchro n'a pas marché : ${err.message}`; if (process.env.SYNCHRO_DEBUG && !err.clair) console.error(err); break; }
        if (!encore) break;
      }
      bloque = true; // l'enregistrement qui suit ne doit pas relancer la synchro
      try { garder(); if (modifie) ctx.save(); } finally { bloque = false; }
      enCours = null;
      ctx.push();
      if (attente || erreur) prevoir(30000);
    })();
    return enCours;
  }
  function prevoir(ms) { if (e.actif && !timer && !bloque) timer = setTimeout(() => { timer = null; lancer(); }, ms); }
  async function arreter() { e.actif = false; clearTimeout(timer); timer = null; await enCours; garder(); ctx.push(); }

  return {
    charger, lancer, arreter,
    bouge: () => prevoir(ctx.joue() ? 300000 : 8000), // quelque chose a changé dans le launcher
    age: () => Date.now() - (e.date || 0),
    actif: () => e.actif,
    coupee: () => !!e.coupee,
    async activer(dossier) {
      await enCours;
      e.dossier = dossier;
      e.google = services().some((s) => s.nom === 'Google Drive' && s.dir === dossier);
      e.actif = true;
      delete e.coupee;
      garder();
      await lancer();
      return erreur ? { error: erreur } : {};
    },
    // Avant de fermer : envoie les derniers changements, sans attendre plus de quelques secondes
    async finir() { if (e.actif) await delai((async () => { await enCours; await lancer(); })(), 8000).catch(() => {}); },
    etat: () => ({
      actif: e.actif, coupee: !!e.coupee, dossier: e.dossier, date: e.date, erreur, attente, tropGros: [...new Set(tropGros)], manque, enCours: !!enCours, nom: nomIci(), service: lieux.find((s) => e.dossier && (s.dir === e.dossier || !path.relative(s.dir, e.dossier).startsWith('..') && !path.isAbsolute(path.relative(s.dir, e.dossier))))?.nom || null,
      appareils: Object.entries(e.vus).filter(([id]) => !e.remplace.includes(id) && !Object.values(e.vus).some((v) => v.remplace?.includes(id))).map(([, v]) => ({ nom: v.nom, plateforme: v.plateforme, date: v.date })),
    }),
  };
}
module.exports = { synchro, services, chercherDisque };
