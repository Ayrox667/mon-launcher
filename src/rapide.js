// Recherche rapide : une petite barre ouverte par un raccourci clavier, même launcher réduit.
const { BrowserWindow, globalShortcut, screen } = require('electron');
const path = require('path');

const mac = process.platform === 'darwin';
const TOUCHES = mac ? [['Command+Shift+Space', 'Cmd + Maj + Espace'], ['Alt+Space', 'Option + Espace'], ['Control+Shift+Space', 'Ctrl + Maj + Espace']]
  : [['Control+Alt+Space', 'Ctrl + Alt + Espace'], ['Control+Shift+Space', 'Ctrl + Maj + Espace'], ['Alt+Shift+Space', 'Alt + Maj + Espace']];
let bar = null, sleep = null, active = null;

function fermer() { // la fenêtre reste prête deux minutes, puis libère sa mémoire
  if (!bar || bar.isDestroyed()) return;
  bar.hide();
  clearTimeout(sleep);
  sleep = setTimeout(detruire, 120000);
}
function detruire() { clearTimeout(sleep); if (bar && !bar.isDestroyed()) bar.destroy(); bar = null; }
function ouvrir(state) {
  if (bar && !bar.isDestroyed() && bar.isVisible()) return fermer();
  clearTimeout(sleep);
  const { x, y, width, height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, w = Math.min(620, width);
  const place = { x: Math.round(x + (width - w) / 2), y: Math.round(y + height * 0.18), width: w, height: 430 };
  if (bar && !bar.isDestroyed()) {
    bar.setBounds(place);
    bar.webContents.send('state', state());
    bar.show();
    return bar.focus();
  }
  const own = bar = new BrowserWindow({ ...place, frame: false, transparent: true, hasShadow: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, show: false, ...(mac && { type: 'panel' }), webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false } });
  own.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  own.webContents.on('will-navigate', (e) => e.preventDefault());
  own.on('blur', fermer);
  own.once('ready-to-show', () => { own.show(); own.focus(); });
  own.loadFile(path.join(__dirname, 'rapide.html'));
}
// Rend faux si une autre appli utilise déjà ce raccourci
function regler(n, state) {
  if (active) globalShortcut.unregister(active);
  active = null;
  if (!TOUCHES[n]) return true;
  try { if (globalShortcut.register(TOUCHES[n][0], () => ouvrir(state))) active = TOUCHES[n][0]; } catch { /* refusé */ }
  return !!active;
}
module.exports = { TOUCHES: TOUCHES.map(([, nom]) => nom), ouvrir, fermer, detruire, regler };
