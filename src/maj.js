// Mise à jour du launcher avec un fichier : le .zip ou l'installateur sur Windows, le .zip ou l'appli sur Mac.
let fs; // le fs d'Electron ouvre les .asar comme des dossiers, ce qui gêne pour déplacer une appli
try { fs = require('original-fs'); } catch { fs = require('fs'); }
const path = require('path');
const { spawn, execFile } = require('child_process');
const { newer } = require('./update');
const { openZip, readAt, refus, ABIME } = require('./zip');

const APP_ID = 'com.game.launcher';
const AUTRE = "Ce fichier n'est pas une mise à jour du launcher.";

// Un installateur : son nom, sa version, et s'il est entier
function readExe(data) {
  const field = (key) => {
    const at = data.indexOf(Buffer.from(`${key}\0`, 'utf16le'));
    return at < 0 ? '' : data.toString('utf16le', at + key.length * 2 + 2, at + key.length * 2 + 130).replace(/^\0+/, '').split('\0')[0];
  };
  const start = data.indexOf(Buffer.from('\xef\xbe\xad\xdeNullsoftInst', 'latin1')) - 4;
  if (data.toString('latin1', 0, 2) !== 'MZ' || field('ProductName') !== 'Launcher' || field('FileDescription') !== 'Launcher de jeu') throw refus(AUTRE);
  if (start < 0) throw refus("Ce fichier n'est pas l'installateur. Prends celui qui commence par Installer-Launcher.");
  if (start + data.readUInt32LE(start + 24) > data.length) throw refus(ABIME);
  return { platform: 'win32', arch: 'x64', version: field('ProductVersion') };
}
function readMac(plist, binary) {
  const key = (k) => new RegExp(`<key>${k}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1];
  if (key('CFBundleIdentifier') !== APP_ID) throw refus(AUTRE);
  return { platform: 'darwin', arch: binary.readUInt32LE(4) === 0x0100000c ? 'arm64' : 'x64', version: key('CFBundleShortVersionString') };
}
const MAC = ['Contents/Info.plist', 'Contents/MacOS/Launcher'];
const RACINE = /^(Launcher(?:-\d+\.\d+\.\d+-Mac-Neo)?\.app)\/Contents\/Info\.plist$/; // l'appli porte le nom de la mise à jour
function readApp(dir) {
  const fd = fs.openSync(path.join(dir, MAC[1]), 'r');
  try { return readMac(fs.readFileSync(path.join(dir, MAC[0]), 'utf8'), readAt(fd, 0, 8)); } finally { fs.closeSync(fd); }
}
function identify(file) {
  if (fs.statSync(file).isDirectory()) {
    if (!MAC.every((f) => fs.existsSync(path.join(file, f)))) throw refus(AUTRE);
    return { ...readApp(file), kind: 'app' };
  }
  if (/\.exe$/i.test(file)) return { ...readExe(fs.readFileSync(file)), kind: 'exe' };
  if (!/\.zip$/i.test(file)) throw refus(`${AUTRE} Choisis le .zip que tu as reçu.`);
  const zip = openZip(file);
  try {
    const nom = zip.entries.map((e) => RACINE.exec(e.name)?.[1]).find(Boolean);
    const [plist, binary] = MAC.map((f) => zip.entries.find((e) => e.name === `${nom}/${f}`));
    if (plist && binary) return { ...readMac(zip.read(plist).toString(), zip.read(binary)), kind: 'zip', nom };
    const exe = zip.entries.find((e) => /(^|\/)[^/]*launcher[^/]*\.exe$/i.test(e.name));
    if (!exe) throw refus(AUTRE);
    const data = zip.read(exe);
    return { ...readExe(data), kind: 'zip', data };
  } finally { zip.close(); }
}
function verifier(file, { platform, arch, version, retour }) {
  const found = identify(file);
  if (found.platform !== platform) throw refus(platform === 'darwin' ? 'Ce fichier est pour Windows. Prends celui pour Mac.' : 'Ce fichier est pour Mac. Prends celui pour Windows.');
  if (platform === 'darwin' && found.arch !== arch) throw refus("Ce fichier est pour un autre modèle de Mac.");
  if (!/^\d+\.\d+\.\d+$/.test(found.version)) throw refus(AUTRE);
  if (found.version === version) throw refus(`Tu as déjà la version ${version}.`);
  if (retour) return found; // une version plus ancienne, choisie exprès
  if (!newer(found.version, version)) throw refus(`Ce fichier contient la version ${found.version}, plus ancienne que la tienne (${version}).`);
  return found;
}

const start = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { detached: true, stdio: 'ignore', cwd: require('os').tmpdir() }); // pas dans le dossier à remplacer
  child.once('error', reject);
  child.once('spawn', () => { child.unref(); resolve(); });
});
const run = (command, args) => new Promise((resolve, reject) => { execFile(command, args, (e) => (e ? reject(e) : resolve())); });

async function installWindows({ file, found, dir }) {
  const installer = path.join(dir, 'Installer-Launcher.exe');
  if (found.data) fs.writeFileSync(installer, found.data);
  else fs.copyFileSync(file, installer);
  try { await start(installer, ['--updated', '--force-run']); } // petite barre de progression, puis réouverture
  catch { throw refus("Windows a bloqué l'installateur. Ferme le launcher et lance-le toi-même."); }
}
async function installMac({ file, found, dir, exe, montrer, outils = { run, start } }) {
  const target = /^.*?\.app(?=\/)/.exec(exe)?.[0], nom = found.nom || 'Launcher.app';
  if (!target || target.includes('/AppTranslocation/')) throw refus("Range d'abord Launcher dans le dossier Applications, puis rouvre-le.");
  const neuf = path.join(dir, nom), ancien = path.join(dir, 'ancien.app');
  try { await outils.run('/usr/bin/ditto', found.kind === 'zip' ? ['-x', '-k', '--noqtn', file, dir] : ['--noqtn', file, neuf]); } catch { throw refus(ABIME); }
  if (readApp(neuf).version !== found.version) throw refus(ABIME);
  // « Launcher » garde son nom (le Dock le retrouve) ; un nom avec une version prend la nouvelle
  let place = target;
  if (/^Launcher-\d+\.\d+\.\d+-Mac-Neo\.app$/.test(path.basename(target))) place = path.join(path.dirname(target), `Launcher-${found.version}-Mac-Neo.app`);
  if (place !== target && fs.existsSync(place)) place = target;
  try {
    fs.renameSync(target, ancien);
    try { fs.renameSync(neuf, place); } catch (e) { fs.renameSync(ancien, target); throw e; } // l'ancienne version revient
  } catch {
    montrer(neuf);
    throw refus("Ton Mac n'a pas laissé le launcher se remplacer. Ferme-le, puis glisse le Launcher affiché dans le Finder vers Applications.");
  }
  await outils.start('/bin/sh', ['-c', 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open "$2"', 'sh', String(process.pid), place]);
}
// L'appelant ferme le launcher dès que c'est lancé
async function installer(options) {
  fs.rmSync(options.dir, { recursive: true, force: true });
  fs.mkdirSync(options.dir, { recursive: true });
  await (options.platform === 'win32' ? installWindows : installMac)(options);
}
// Au démarrage suivant : enlève l'installateur ou l'ancienne version
const nettoyer = (dir) => fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 2000 }, () => {});

module.exports = { verifier, installer, nettoyer };
