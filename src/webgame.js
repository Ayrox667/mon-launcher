// Jeux HTML : ouverts dans une fenêtre isolée du launcher, sans accès à l'ordinateur.
const { app, BrowserWindow, session, net, shell, screen } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const MIME = { '.html': 'text/html', '.htm': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };

let quitte = false; // le launcher est en train de se fermer
app.on('before-quit', () => { quitte = true; });
const MANETTE = `new Promise((fin) => { let n = 0; setInterval(() => {
  const p = [...navigator.getGamepads()].find(Boolean); n = p?.buttons[8]?.pressed && p.buttons[9]?.pressed ? n + 1 : 0; if (n === 5) fin('fermer');
}, 200); })`;
const roots = new Map(); // id -> dossier servi
const windows = new Map(); // fenêtre -> élément ouvert
const VIDE = '/__synchro__'; // page vide, pour lire les documents sans ouvrir l'appli
const OUTILS = '/__outils__/'; // ce que les applis incluses partagent, même une fois modifiées
function sessionDe(id) {
  const ses = session.fromPartition(`persist:${id}`);
  if (!ses.protocol.isProtocolHandled('game')) {
    ses.protocol.handle('game', async (request) => {
      try {
        const demande = decodeURIComponent(new URL(request.url).pathname), outil = demande.startsWith(OUTILS);
        const root = outil ? path.join(__dirname, 'inclus/outils') : roots.get(id);
        if (demande === VIDE) return new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
        const file = path.join(root, outil ? demande.slice(OUTILS.length) : demande);
        if (file !== root && !file.startsWith(root + path.sep)) return new Response(null, { status: 403 });
        const res = await net.fetch(pathToFileURL(file).href, { headers: request.headers });
        const headers = new Headers(res.headers);
        const mime = MIME[path.extname(file).toLowerCase()];
        if (mime) headers.set('content-type', mime);
        return new Response(res.body, { status: res.status, headers });
      } catch { return new Response(null, { status: 404 }); }
    });
    const allowed = ['fullscreen', 'pointerLock'];
    ses.setPermissionRequestHandler((_w, permission, cb) => cb(allowed.includes(permission)));
    ses.setPermissionCheckHandler((_w, permission) => allowed.includes(permission));
  }
  return ses;
}
// Exécute du code dans une page vide et cachée qui a accès aux documents de l'appli
async function page(id, code) {
  if (!roots.has(id)) roots.set(id, path.join(__dirname, 'inclus'));
  const ses = sessionDe(id), win = new BrowserWindow({ show: false, width: 200, height: 200, skipTaskbar: true, webPreferences: { session: ses, sandbox: true } });
  let t;
  try {
    return await Promise.race([(async () => {
      await win.loadURL(`game://${id}${VIDE}`);
      const r = await win.webContents.executeJavaScript(code);
      ses.flushStorageData();
      return r;
    })(), new Promise((_, no) => { t = setTimeout(() => no(new Error('les documents ne répondent pas')), 30000); })]);
  } finally { clearTimeout(t); if (!win.isDestroyed()) win.destroy(); }
}
// Reste sur la page du jeu, et note ses erreurs pour pouvoir les donner à Claude
function garder(page, origin, erreur) {
  page.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (e) => { if (!e.url.startsWith(`${origin}/`)) e.preventDefault(); });
  const erreurs = new Set();
  let grave = false;
  if (erreur) page.on('console-message', ({ level, message, lineNumber, sourceId }) => {
    if (level !== 'error' || erreurs.size >= 10) return;
    const n = erreurs.size, ou = String(sourceId || '').replace(`${origin}/`, '').replace(/[?#].*$/, '');
    erreurs.add(`${String(message).replaceAll(`${origin}/`, '').slice(0, 400)}${ou ? ` (${decodeURI(ou)}, ligne ${lineNumber})` : ''}`);
    grave ||= /^Uncaught/.test(message);
    if (grave && erreurs.size > n) erreur([...erreurs].join('\n'));
  });
}
// Pour montrer le jeu dans le launcher : son adresse, une fois son dossier prêt
function preparer(game) {
  roots.set(game.id, path.dirname(game.path));
  sessions.set(sessionDe(game.id), game.id);
  return `game://${game.id}/${encodeURIComponent(path.basename(game.path))}`;
}
const sessions = new Map(), idDe = (ses) => sessions.get(ses);
function openWebGame(game, onClosed, { inclus, icon, plein, erreur } = {}) {
  roots.set(game.id, path.dirname(game.path)); // peut changer entre deux ouvertures
  const origin = `game://${game.id}`, ses = sessionDe(game.id);
  const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({ width: Math.min(1280, area.width), height: Math.min(800, area.height), title: game.name, backgroundColor: inclus ? '#0f1215' : '#000000',
    autoHideMenuBar: true, fullscreen: !!plein, ...(icon && { icon }), webPreferences: { session: ses, sandbox: true, autoplayPolicy: 'no-user-gesture-required', spellcheck: inclus === 'office',
      ...(inclus && { preload: path.join(__dirname, 'atelier-preload.js') }) } });
  const contents = win.webContents.id;
  windows.set(contents, { game, origin, win });
  garder(win.webContents, origin, erreur);
  // Fermer à la manette : Select + Start pendant une seconde
  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScriptInIsolatedWorld(999, [{ code: MANETTE }]).then((r) => { if (r === 'fermer' && !win.isDestroyed()) win.close(); }).catch(() => {});
  });
  if (inclus) win.on('close', async (e) => { // laisse l'appli finir d'enregistrer, deux secondes au plus
    e.preventDefault();
    await Promise.race([win.webContents.executeJavaScript('window.terminer?.()').catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
    if (!win.isDestroyed()) win.destroy();
    if (quitte) app.quit();
  });
  win.once('closed', () => { windows.delete(contents); onClosed(); });
  win.loadURL(`${origin}/${encodeURIComponent(path.basename(game.path))}`).catch(() => {});
}
// L'élément dont la fenêtre envoie ce message, si c'est bien sa propre page
const senderOf = (e) => { const w = windows.get(e.sender.id); return w && e.senderFrame?.url.startsWith(`${w.origin}/`) ? w.game : null; };
const fenetre = (id) => [...windows.values()].find((w) => w.game.id === id)?.win;
const devant = () => [...windows.values()].find((w) => !w.win.isDestroyed() && w.win.isFocused())?.game.id;
// Avant une sauvegarde : écrit sur le disque ce que les jeux ouverts depuis le démarrage ont enregistré
const vider = () => { for (const id of roots.keys()) session.fromPartition(`persist:${id}`).flushStorageData(); };
module.exports = { garder, preparer, idDe, page, openWebGame, senderOf, vider, fenetre, devant };
