// Les pages affichées dans le launcher : le jeu en cours de création et Claude. Elles n'ont accès ni au launcher ni à l'ordinateur.
const { app, session, shell } = require('electron'), fs = require('fs'), path = require('path');
const webgame = require('./webgame'), ai = require('./ai');
const CLAUDE = 'persist:claude';
const JEU = /^persist:([0-9a-f-]{36})$/, RECU = ['.html', '.htm', '.js', '.css', '.zip'];
const chezClaude = (url) => { try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/.test(u.hostname); } catch { return false; } };
const connexion = (url) => { try { return /^(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com)$/.test(new URL(url).hostname); } catch { return false; } };
const libre = (dir, nom) => { const e = path.extname(nom); let f = path.join(dir, nom); for (let n = 2; fs.existsSync(f); n++) f = path.join(dir, `${path.basename(nom, e)} (${n})${e}`); return f; };

// Le code d'un jeu est parfois dans un fichier .txt, .md ou sans extension. Rend le jeu trouvé, sinon null
function jeuCache(file) {
  if (fs.statSync(file).size > 8e6) return null;
  const texte = fs.readFileSync(file, 'utf8');
  if (texte.includes('\0') || !/<!doctype html|<html[\s>]/i.test(texte)) return null;
  const { code } = ai.extract(texte);
  return code && ai.jeuEntier(code) ? code : null;
}

// recu(fichiers) : Claude a donné des fichiers ; rend « attendre » s'il en manque un, « bientot » si le jeu est ouvert. copie() : un texte a été copié dans la page de Claude.
// autre(nom) : un fichier qui n'est pas un jeu est parti dans les téléchargements. erreur(id, texte) : le jeu affiché a planté. refus() : cette connexion ne marche pas ici
function brancher(win, { recu, rate, erreur, refus, copie, autre }) {
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    const jeu = JEU.exec(params.partition || '')?.[1];
    if (!(params.partition === CLAUDE && chezClaude(params.src)) && !(jeu && String(params.src).startsWith(`game://${jeu}/`))) return e.preventDefault();
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, autoplayPolicy: 'no-user-gesture-required' });
  });
  win.webContents.on('did-attach-webview', (_e, vue) => {
    const jeu = webgame.idDe(vue.session);
    if (jeu) return webgame.garder(vue, `game://${jeu}`, (texte) => erreur(jeu, texte));
    vue.on('input-event', (_e2, i) => { if (/^(mouseUp|keyDown|rawKeyDown|gestureTap|touchEnd)$/.test(i.type)) geste = Date.now(); });
    // Un téléchargement ouvert dans un nouvel onglet reste un téléchargement
    const fichier = (url) => { try { const u = new URL(url); return /^blob:https:\/\/([\w-]+\.)*(claude\.ai|claudeusercontent\.com)\//.test(url) || (u.protocol === 'https:' && /(^|\.)claudeusercontent\.com$/.test(u.hostname) && RECU.includes(path.extname(u.pathname).toLowerCase())); } catch { return false; } };
    const trier = (url) => { if (fichier(url)) vue.downloadURL(url); else if (connexion(url)) refus(); else if (url.startsWith('https://')) shell.openExternal(url); };
    vue.setWindowOpenHandler(({ url }) => { if (chezClaude(url)) vue.loadURL(url).catch(() => {}); else trier(url); return { action: 'deny' }; });
    vue.on('will-navigate', (e) => { if (!chezClaude(e.url)) { e.preventDefault(); trier(e.url); } });
    vue.on('will-redirect', (e) => { if (e.isMainFrame && !chezClaude(e.url)) { e.preventDefault(); trier(e.url); } });
  });

  const ses = session.fromPartition(CLAUDE), permis = ['clipboard-sanitized-write', 'fullscreen'];
  // La page demande le droit d'écrire quand on clique sur « Copier » : on regarde alors si c'est un jeu, jamais sans un clic
  let geste = 0, attenteCopie = null;
  const guetter = (p) => {
    if (p === permis[0] && Date.now() - geste < 3000) { clearTimeout(attenteCopie); attenteCopie = setTimeout(copie, 500); }
    return permis.includes(p);
  };
  ses.setPermissionRequestHandler((_w, p, cb) => cb(guetter(p)));
  ses.setPermissionCheckHandler((_w, p) => guetter(p));
  // Un fichier de jeu va droit dans le launcher ; le reste va dans les téléchargements, comme d'habitude
  let lot = [], minuteur = null;
  const donner = () => {
    const fichiers = [...new Map(lot.map((f) => [path.basename(f), f])).values()], tous = lot; // deux fois le même : le dernier compte
    lot = [];
    let suite;
    try { suite = recu(fichiers); } finally {
      if (suite === 'attendre' || suite === 'bientot') lot = tous; else for (const f of tous) fs.rmSync(path.dirname(f), { recursive: true, force: true });
    }
    if (suite === 'bientot') minuteur = setTimeout(donner, 1500);
  };
  fs.rmSync(path.join(app.getPath('userData'), 'recus'), { recursive: true, force: true });
  ses.removeAllListeners('will-download');
  ses.on('will-download', (_e, item) => {
    const nom = path.basename(item.getFilename()) || 'jeu.html';
    const parent = path.join(app.getPath('userData'), 'recus');
    fs.mkdirSync(parent, { recursive: true });
    const dir = fs.mkdtempSync(path.join(parent, 'f-')), file = path.join(dir, nom);
    item.setSavePath(file);
    clearTimeout(minuteur);
    item.once('done', (_e2, etat) => {
      if (etat !== 'completed') { fs.rmSync(dir, { recursive: true, force: true }); return rate(); }
      if (RECU.includes(path.extname(nom).toLowerCase())) lot.push(file);
      else {
        const code = jeuCache(file);
        if (!code) {
          fs.copyFileSync(file, libre(app.getPath('downloads'), nom));
          fs.rmSync(dir, { recursive: true, force: true });
          if (lot.length) minuteur = setTimeout(donner, 900);
          return autre(nom);
        }
        const page = path.join(dir, `${path.parse(nom).name || 'jeu'}.html`);
        fs.writeFileSync(page, code);
        lot.push(page);
      }
      clearTimeout(minuteur);
      minuteur = setTimeout(donner, 900); // plusieurs fichiers à la suite ne font qu'une version
    });
  });
}
module.exports = { brancher };
