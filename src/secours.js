// Le tout premier fichier lancé. Il ouvre le launcher (main.js) ; si le launcher ne s'ouvre plus, il propose de revenir à la version d'avant.
// Garde-le simple : c'est lui qui aide quand le reste est cassé.
const { app, dialog, clipboard, ipcMain, shell, BrowserWindow } = require('electron');
const path = require('path');
const journal = require('./journal'), retour = require('./retour');
const ATTENTE = Number(process.env.LAUNCHER_ATTENTE) || 40000; // une ouverture normale prend quelques secondes
let ouvert = false, aide = false;

async function reculer() { // télécharge et installe la version d'avant, avec une petite fenêtre qui dit où ça en est
  const maj = require('./maj');
  if (!app.isPackaged) throw new Error('Ça marche seulement dans le launcher installé.');
  const f = new BrowserWindow({ width: 420, height: 150, resizable: false, minimizable: false, title: 'Launcher', backgroundColor: '#15181d' });
  const dire = (t) => { if (!f.isDestroyed()) f.webContents.executeJavaScript(`document.querySelector('p').textContent = ${JSON.stringify(t)}`).catch(() => {}); };
  try {
    f.setMenu?.(null);
    await f.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<body style="margin:0;height:100vh;display:grid;place-items:center;font:17px system-ui;color:#eee;background:#15181d"><p>Je cherche la version d\'avant...</p>')}`);
    const pret = await retour.preparer((p) => { dire(`Téléchargement... ${p} %`); if (!f.isDestroyed()) f.setProgressBar(p / 100); });
    dire('Installation...');
    await maj.installer({ ...pret, dir: path.join(app.getPath('userData'), 'maj'), platform: process.platform, exe: process.execPath, montrer: (x) => shell.showItemInFolder(x) });
    retour.noter({ evite: app.getVersion(), rates: 0 });
    setTimeout(() => app.exit(0), 300);
  } finally { if (!f.isDestroyed()) f.destroy(); }
}
async function aider(signal) {
  if (aide || ouvert) return;
  aide = true;
  await app.whenReady();
  app.removeAllListeners('window-all-closed');
  app.on('window-all-closed', () => {}); // on reste là entre deux fenêtres
  for (let suite = ''; ;) {
    const { response } = await dialog.showMessageBox({
      type: 'warning', title: 'Launcher', message: "Le launcher n'arrive pas à s'ouvrir", signal, noLink: true, defaultId: 0, cancelId: 3,
      detail: `${suite ? `${suite}\n\n` : ''}Tes jeux, tes documents et tes réglages sont toujours là. Tu as la version ${app.getVersion()}.`,
      buttons: ["Revenir à la version d'avant", 'Copier un message pour Claude', 'Réessayer', 'Fermer'],
    });
    if (signal?.aborted) { aide = false; return; } // il s'est ouvert entre-temps
    if (response === 0) { try { await reculer(); return; } catch (e) { suite = e.message; journal.noter(e); } }
    else if (response === 1) { await clipboard.writeText(journal.message({ souci: "le launcher n'arrive pas à s'ouvrir.", depot: require('../launcher.config.json').depot })); suite = 'Le message est copié. Va sur claude.ai et colle-le.'; }
    else {
      retour.noter({ rates: 0 });
      if (response === 2) app.relaunch();
      return app.exit(0);
    }
  }
}

if (!app.requestSingleInstanceLock()) app.quit(); // déjà ouvert
else {
  const { version, rates } = retour.etat(), essais = version === app.getVersion() ? rates : 0;
  process.on('uncaughtException', (e) => { if (e?.code === 'EPIPE') return; journal.noter(e); if (!ouvert) aider(); });
  process.on('unhandledRejection', (e) => { journal.noter(e); if (!ouvert && app.isReady() && !BrowserWindow.getAllWindows().length) aider(); });
  if (essais >= 2) aider(); // deux ouvertures ratées de suite : on n'essaie plus tout seul
  else {
    try { retour.noter({ version: app.getVersion(), rates: essais + 1 }); } catch { /* disque plein : le launcher s'ouvre quand même */ }
    const fin = new AbortController(), minuteur = setTimeout(() => { journal.noter(`Le launcher ne s'est pas affiché en ${ATTENTE / 1000} secondes.`); aider(fin.signal); }, ATTENTE);
    app.on('before-quit', () => clearTimeout(minuteur));
    ipcMain.on('ready', () => {
      if (ouvert) return;
      ouvert = true;
      clearTimeout(minuteur);
      fin.abort();
      try { retour.reussi(); } catch { /* disque plein */ }
    });
    // Les erreurs de l'affichage, seulement pour les pages du launcher
    app.on('web-contents-created', (_e, w) => {
      const nous = () => { try { return decodeURI(w.getURL()).toLowerCase().includes('/src/index.html'); } catch { return false; } };
      let reprises = 0;
      w.on('console-message', (e) => { if (e.level === 'error' && nous() && /Uncaught|SyntaxError/.test(e.message)) journal.noter(`${e.message}\n    at ${e.sourceId}:${e.lineNumber}`); });
      w.on('preload-error', (_x, file, e) => journal.noter(`${path.basename(file)} : ${e.stack || e.message}`));
      w.on('render-process-gone', (_x, d) => {
        if (d.reason === 'clean-exit' || !nous()) return;
        journal.noter(`L'affichage du launcher s'est arrêté (${d.reason}).`);
        if (reprises++ < 2) setTimeout(() => { if (!w.isDestroyed()) w.reload(); }, 500);
      });
    });
    try { require('./main'); } catch (e) { journal.noter(e); clearTimeout(minuteur); aider(); }
  }
}
