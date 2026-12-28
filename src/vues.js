// Les pages affichées dans le launcher : le jeu en cours de création et Claude. Elles n'ont accès ni au launcher ni à l'ordinateur.
const { app, session, shell } = require('electron'), fs = require('fs'), path = require('path');
const webgame = require('./webgame');
const CLAUDE = 'persist:claude';
const JEU = /^persist:([0-9a-f-]{36})$/, RECU = ['.html', '.htm', '.js', '.css', '.zip'];
const chezClaude = (url) => { try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/.test(u.hostname); } catch { return false; } };
const connexion = (url) => { try { return /^(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com)$/.test(new URL(url).hostname); } catch { return false; } };
const libre = (dir, nom) => { const e = path.extname(nom); let f = path.join(dir, nom); for (let n = 2; fs.existsSync(f); n++) f = path.join(dir, `${path.basename(nom, e)} (${n})${e}`); return f; };

// recu(fichiers) : Claude a donné des fichiers. erreur(id, texte) : le jeu affiché a planté. refus() : cette connexion ne marche pas ici
function brancher(win, { recu, rate, erreur, refus }) {
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    const jeu = JEU.exec(params.partition || '')?.[1];
    if (!(params.partition === CLAUDE && chezClaude(params.src)) && !(jeu && String(params.src).startsWith(`game://${jeu}/`))) return e.preventDefault();
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, autoplayPolicy: 'no-user-gesture-required' });
  });
  win.webContents.on('did-attach-webview', (_e, vue) => {
    const jeu = webgame.idDe(vue.session);
    if (jeu) return webgame.garder(vue, `game://${jeu}`, (texte) => erreur(jeu, texte));
    const trier = (url) => { if (connexion(url)) refus(); else if (url.startsWith('https://')) shell.openExternal(url); };
    vue.setWindowOpenHandler(({ url }) => { if (chezClaude(url)) vue.loadURL(url).catch(() => {}); else trier(url); return { action: 'deny' }; });
    vue.on('will-navigate', (e) => { if (!chezClaude(e.url)) { e.preventDefault(); trier(e.url); } });
    vue.on('will-redirect', (e) => { if (e.isMainFrame && !chezClaude(e.url)) { e.preventDefault(); trier(e.url); } });
  });

  const ses = session.fromPartition(CLAUDE), permis = ['clipboard-sanitized-write', 'fullscreen'];
  ses.setPermissionRequestHandler((_w, p, cb) => cb(permis.includes(p)));
  ses.setPermissionCheckHandler((_w, p) => permis.includes(p));
  // Un fichier de jeu va droit dans le launcher ; le reste va dans les téléchargements, comme d'habitude
  let lot = [], minuteur = null;
  const donner = () => {
    const fichiers = lot;
    lot = [];
    try { recu(fichiers); } finally { for (const f of fichiers) fs.rmSync(path.dirname(f), { recursive: true, force: true }); }
  };
  ses.removeAllListeners('will-download');
  ses.on('will-download', (_e, item) => {
    const nom = path.basename(item.getFilename()) || 'jeu.html';
    if (!RECU.includes(path.extname(nom).toLowerCase())) return item.setSavePath(libre(app.getPath('downloads'), nom));
    const parent = path.join(app.getPath('userData'), 'recus');
    fs.mkdirSync(parent, { recursive: true });
    const dir = fs.mkdtempSync(path.join(parent, 'f-')), file = path.join(dir, nom);
    item.setSavePath(file);
    clearTimeout(minuteur);
    item.once('done', (_e2, etat) => {
      if (etat !== 'completed') { fs.rmSync(dir, { recursive: true, force: true }); return rate(); }
      lot.push(file);
      clearTimeout(minuteur);
      minuteur = setTimeout(donner, 900); // plusieurs fichiers à la suite ne font qu'une version
    });
  });
}
module.exports = { brancher };
