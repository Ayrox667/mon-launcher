// Sauvegarde complète dans un seul .zip, et remise en place.
// sauvegarde.json : la bibliothèque ; images/, atelier/, versions/ ; documents/<id>/ : ce que les applis web ont enregistré ; fichiers/<id>/ : les jeux.
let fs;
try { fs = require('original-fs'); } catch { fs = require('fs'); }
const path = require('path');
const os = require('os');
const { openZip, createZip, refus, ABIME } = require('./zip');
const reglages = require('./reglages');

const ID = /^[0-9a-f-]{36}$/;
const STOCKAGE = ['IndexedDB', 'Local Storage'];
const DOSSIERS = ['images', 'atelier', 'versions'];
const RANGES = ['Mes jeux', 'Mes applis'];
const inside = (root, file) => { const r = path.relative(root, file); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
const slash = (p) => p.split(path.sep).join('/');

function walk(dir, limit = Infinity) { // chemins relatifs ; rien si la limite est dépassée
  const files = [];
  const visit = (sub) => {
    for (const e of fs.readdirSync(path.join(dir, sub), { withFileTypes: true })) {
      const rel = path.join(sub, e.name);
      if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) visit(rel); } else if (e.isFile()) files.push(rel);
      if (files.length > 5000 && limit !== Infinity) return;
    }
  };
  visit('');
  return limit === Infinity || (files.length <= 5000 && files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) <= limit) ? files : null;
}
// Les fichiers d'un jeu : tout son dossier s'il est à lui, sinon seulement son code
function gameFiles(game, documents, ai) {
  if (!game.path || !fs.existsSync(game.path) || game.inclus || ['fichier', 'dossier'].includes(game.type)) return null; // un document reste où il est
  const dir = path.dirname(game.path);
  const own = RANGES.some((r) => inside(path.join(documents, r), dir));
  if (!own && !ai.isCode(game.path)) return null; // .exe et applis installées : à réinstaller
  const home = os.homedir(), shared = [home, documents, ...RANGES.map((r) => path.join(documents, r)), ...['Downloads', 'Desktop', 'Documents'].map((d) => path.join(home, d)), path.parse(dir).root];
  const files = own ? walk(dir) : !shared.includes(dir) && walk(dir, 200e6);
  return { dir, files: files || [...new Set([path.basename(game.path), ...ai.codeFiles(game.path)])] };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function readStorage(dir) { // relu si l'appli web était encore en train d'écrire
  for (let n = 0; ; n++) {
    try {
      const look = () => STOCKAGE.filter((s) => fs.existsSync(path.join(dir, s))).flatMap((s) => walk(path.join(dir, s)).map((f) => path.join(s, f)))
        .filter((f) => path.basename(f) !== 'LOCK').map((f) => [f, fs.statSync(path.join(dir, f)).size]);
      const list = look(), files = list.map(([f]) => [f, fs.readFileSync(path.join(dir, f))]);
      if (JSON.stringify(look()) === JSON.stringify(list)) return files;
    } catch (e) { if (n > 4) throw e; }
    if (n > 5) throw new Error('un document est en cours d’enregistrement');
    await wait(400);
  }
}

async function creer(dest, { userData, documents, version, games, perso, masques, quotidien, ai }) {
  const zip = createZip(dest);
  try {
    const list = [];
    for (const game of games) {
      const copy = { ...game }, found = game.path && game.type !== 'site' ? gameFiles(game, documents, ai) : null;
      delete copy.versions;
      if (found) {
        copy.fichiers = { dossier: path.basename(found.dir), principal: slash(path.relative(found.dir, game.path)) };
        for (const f of found.files) await zip.add(`fichiers/${game.id}/${slash(f)}`, fs.readFileSync(path.join(found.dir, f)));
        if (game.versions) {
          const gardees = game.versions.map((v) => [(v.changes || [v]).map(({ file, copy: c }) => ({ file: slash(path.relative(found.dir, file)), copy: c && path.basename(c) })), v])
            .filter(([l]) => l.every((c) => c.file && !c.file.startsWith('..')));
          copy.versions = gardees.map(([l]) => l);
          const entier = gardees.length === game.versions.length; // sinon les numéros ne correspondent plus
          copy.histoire = gardees.map(([, { date, demande, essai, retour }]) => ({ date, demande, essai, ...(entier && { retour }) }));
        }
      }
      list.push(copy);
    }
    for (const d of DOSSIERS) {
      const root = path.join(userData, d);
      if (fs.existsSync(root)) for (const f of walk(root)) await zip.add(`${d}/${slash(f)}`, fs.readFileSync(path.join(root, f)));
    }
    const partitions = path.join(userData, 'Partitions');
    for (const id of [...games.map((g) => g.id), ...Object.values(masques)]) { // les applis retirées gardent aussi leurs documents
      if (!fs.existsSync(path.join(partitions, id))) continue;
      for (const [f, data] of await readStorage(path.join(partitions, id))) await zip.add(`documents/${id}/${slash(f)}`, data);
    }
    await zip.add('sauvegarde.json', Buffer.from(JSON.stringify({ format: 1, version, date: Date.now(), platform: process.platform, games: list, perso, masques, quotidien })));
    return zip.finish();
  } catch (e) { zip.cancel(); throw e; }
}

// Date et demande d'une ancienne version
const passe = (h) => ({ ...(Number.isFinite(h?.date) && { date: h.date }), ...(typeof h?.demande === 'string' && { demande: h.demande.slice(0, 2000) }), ...(h?.essai === true && { essai: true }), ...(Number.isInteger(h?.retour) && { retour: h.retour }) });
function manifest(zip) {
  const entry = zip.entries.find((e) => e.name === 'sauvegarde.json');
  let m;
  try { m = JSON.parse(zip.read(entry).toString()); } catch { /* vérifié ci-dessous */ }
  if (!entry || !Array.isArray(m?.games)) throw refus("Ce fichier n'est pas une sauvegarde du launcher.");
  if (m.format !== 1) throw refus("Cette sauvegarde vient d'une version plus récente. Mets d'abord le launcher à jour.");
  m.games = m.games.filter((g) => g && ID.test(g.id) && typeof g.name === 'string' && typeof g.type === 'string' && typeof g.category === 'string'
    && (g.type === 'group' || g.type === 'projet' ? Array.isArray(g.members) && (g.type === 'group' || Array.isArray(g.taches)) : typeof g.path === 'string') && (g.type !== 'site' || /^https?:\/\//.test(g.path)));
  return m;
}
function lire(file) {
  if (!/\.zip$/i.test(file)) throw refus("Ce fichier n'est pas une sauvegarde du launcher. Choisis le .zip.");
  const zip = openZip(file);
  try { const m = manifest(zip); return { date: m.date, elements: m.games.length, version: m.version }; } finally { zip.close(); }
}

// Prépare tout à côté ; la mise en place se fait au redémarrage, quand plus rien n'est ouvert.
function preparer(file, { userData, documents, garder }) {
  const zip = openZip(file), stage = path.join(userData, 'restauration');
  try {
    const m = manifest(zip);
    fs.rmSync(stage, { recursive: true, force: true });
    for (const d of DOSSIERS) fs.mkdirSync(path.join(stage, d), { recursive: true });
    const safe = (root, rel) => {
      if (!rel || /[\\:\0]|(^|\/)\.\.?(\/|$)|^\/|\/\//.test(rel)) throw refus(ABIME);
      return path.join(root, ...rel.split('/'));
    };
    const write = (to, e) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, zip.read(e)); };
    for (const e of zip.entries) {
      const [top, id, kind] = e.name.split('/');
      if (e.name.endsWith('/')) continue;
      if (DOSSIERS.includes(top) || (top === 'documents' && ID.test(id) && STOCKAGE.includes(kind))) write(safe(stage, e.name), e);
    }
    const games = m.games.map((g) => {
      const { fichiers, versions, histoire, ...game } = g;
      delete game.running;
      if (game.captures && !/^[^\\/:]*[^\\/:.][^\\/:]*$/.test(game.captures)) delete game.captures;
      for (const k of ['image', 'thumb']) if (game[k] && !/^[\w-]+\.(jpg|png)$/.test(game[k])) delete game[k];
      if (!fichiers || game.inclus) return game;
      const mine = zip.entries.filter((e) => e.name.startsWith(`fichiers/${g.id}/`) && !e.name.endsWith('/'));
      let dir = path.dirname(game.path);
      if (!RANGES.some((r) => inside(path.join(documents, r), dir))) {
        if (fs.existsSync(game.path)) return game; // rangé ailleurs sur cet ordinateur : on n'y touche pas
        const base = path.join(documents, game.category === 'applis' ? RANGES[1] : RANGES[0]), name = path.basename(String(fichiers.dossier)).replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[. ]+|[. ]+$/g, '') || 'Jeu';
        dir = path.join(base, name);
        for (let n = 2; fs.existsSync(dir); n++) dir = path.join(base, `${name} ${n}`);
      }
      for (const e of mine) write(safe(dir, e.name.slice(`fichiers/${g.id}/`.length)), e);
      game.path = safe(dir, String(fichiers.principal));
      if (Array.isArray(versions) && versions.length) {
        game.versions = versions.map((v, i) => ({ ...passe(histoire?.[i]), changes: v.map((c) => ({ file: safe(dir, c.file), copy: c.copy && safe(path.join(userData, 'versions', g.id), path.basename(c.copy)) })) }));
      }
      return game;
    });
    const image = (k) => (/^[\w-]+\.(jpg|png)$/.test(m.perso?.[k] || '') ? { [k]: m.perso[k] } : {});
    const masques = Object.fromEntries(Object.entries(m.masques || {}).filter(([k, v]) => /^\w+$/.test(k) && ID.test(v)));
    fs.writeFileSync(path.join(stage, 'settings.json'), JSON.stringify({ games, perso: { ...reglages.nettoyer(m.perso), ...image('logo'), ...image('fond'), ...image('fondT') }, masques, quotidien: m.quotidien, sauvegarde: m.date, restauree: true, ...garder }));
    fs.writeFileSync(path.join(stage, 'pret'), '');
  } catch (e) { fs.rmSync(stage, { recursive: true, force: true }); throw e; } finally { zip.close(); }
}
// Au démarrage. Peut être refait sans risque si l'ordinateur s'éteint au milieu.
function appliquer(userData) {
  const stage = path.join(userData, 'restauration');
  if (!fs.existsSync(path.join(stage, 'pret'))) return false;
  const move = (from, to) => {
    if (!fs.existsSync(from)) return;
    fs.rmSync(to, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  };
  const docs = path.join(stage, 'documents');
  if (fs.existsSync(docs)) for (const id of fs.readdirSync(docs)) for (const s of STOCKAGE) move(path.join(docs, id, s), path.join(userData, 'Partitions', id, s));
  for (const d of [...DOSSIERS, 'settings.json']) move(path.join(stage, d), path.join(userData, d));
  fs.rmSync(stage, { recursive: true, force: true });
  return true;
}
module.exports = { gameFiles, creer, lire, preparer, appliquer };
