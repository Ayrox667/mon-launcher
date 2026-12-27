// Captures d'écran : une touche, active seulement pendant qu'un jeu tourne. Rangées dans Images/Launcher/<nom du jeu>.
const { globalShortcut, desktopCapturer, screen, nativeImage, systemPreferences } = require('electron');
const fs = require('fs');
const path = require('path');

const mac = process.platform === 'darwin';
const TOUCHES = mac ? [['Command+Shift+P', 'Cmd + Maj + P'], ['Alt+Shift+P', 'Option + Maj + P'], ['F10', 'F10']]
  : [['F10', 'F10'], ['Control+Alt+P', 'Ctrl + Alt + P'], ['F8', 'F8']];
const IMAGE = /^[^\\/:]+\.(png|jpg)$/i;
let active = null;

// Rend faux si une autre appli utilise déjà cette touche
function regler(n, enJeu, prendre) {
  if (active) globalShortcut.unregister(active);
  active = null;
  if (!TOUCHES[n]) return true;
  const [touche] = TOUCHES[n];
  try {
    if (globalShortcut.isRegistered(touche) || !globalShortcut.register(touche, prendre)) return false;
  } catch { return false; }
  if (enJeu) active = touche;
  else globalShortcut.unregister(touche); // c'était juste pour vérifier qu'elle est libre
  return true;
}

const deux = (v) => String(v).padStart(2, '0');
async function prendre(fenetre, dossier) {
  let image;
  if (fenetre) image = await fenetre.webContents.capturePage(); // jeu HTML : sa fenêtre seulement, sans autorisation
  else {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), { size, scaleFactor } = display;
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(size.width * scaleFactor), height: Math.round(size.height * scaleFactor) } });
    if (mac && systemPreferences.getMediaAccessStatus('screen') !== 'granted') {
      throw new Error("Autorise Launcher dans Réglages > Confidentialité et sécurité > Enregistrement de l'écran, puis rouvre-le.");
    }
    image = (sources.find((s) => s.display_id === String(display.id)) || sources[0])?.thumbnail;
  }
  if (!image || image.isEmpty()) throw new Error("L'image est vide.");
  const d = new Date(), nom = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ${deux(d.getHours())}h${deux(d.getMinutes())}m${deux(d.getSeconds())}`;
  fs.mkdirSync(dossier, { recursive: true });
  const ext = fenetre ? 'png' : 'jpg';
  let file = path.join(dossier, `${nom}.${ext}`);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(dossier, `${nom} (${n}).${ext}`);
  fs.writeFileSync(file, fenetre ? image.toPNG() : image.toJPEG(90));
  return path.basename(file);
}
function lister(dossier) { // la plus récente d'abord
  try { return fs.readdirSync(dossier).filter((f) => IMAGE.test(f)).sort().reverse(); } catch { return []; }
}
// Petite copie pour la galerie : dix photos en 4K rempliraient la mémoire
function vignette(source, cache) {
  const mini = path.join(cache, `${path.basename(source)}.jpg`);
  if (!fs.existsSync(mini)) {
    const image = nativeImage.createFromPath(source);
    if (image.isEmpty()) return null;
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(mini, image.resize({ width: Math.min(400, image.getSize().width), quality: 'good' }).toJPEG(80));
  }
  return mini;
}
module.exports = { TOUCHES: TOUCHES.map(([, nom]) => nom), IMAGE, regler, prendre, lister, vignette };
