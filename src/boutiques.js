// Les jeux Steam et Epic déjà installés : on lit seulement leurs listes sur l'ordinateur
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const lire = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const liste = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
const valeur = (texte, cle) => new RegExp(`"${cle}"\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'i').exec(texte)?.[1].replace(/\\(.)/g, '$1');
const PAS_UN_JEU = /^(steamworks|steam linux runtime|proton\b|steamvr$)/i;

function registre(cle, nom) { // Windows : là où Steam dit qu'il est installé
  return new Promise((ok) => execFile('reg', ['query', cle, '/v', nom], { windowsHide: true, timeout: 4000 }, (e, out) => ok(e ? null : /REG_SZ\s+(.+)/.exec(out)?.[1].trim() || null)));
}
async function lieux(app) {
  const home = app.getPath('home');
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    return { steam: [await registre('HKCU\\Software\\Valve\\Steam', 'SteamPath'), path.join(pf, 'Steam')].filter(Boolean), epic: [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')] };
  }
  if (process.platform === 'darwin') {
    const support = path.join(home, 'Library', 'Application Support');
    return { steam: [path.join(support, 'Steam')], epic: [path.join(support, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')] };
  }
  return { steam: [path.join(home, '.steam', 'steam'), path.join(home, '.local', 'share', 'Steam')], epic: [] };
}
function imageSteam(steam, id) { // l'image que Steam a déjà téléchargée
  const base = path.join(steam, 'appcache', 'librarycache'), noms = ['library_header.jpg', 'header.jpg', 'library_600x900.jpg'];
  for (const n of noms) {
    const ancien = path.join(base, `${id}_${n}`), dir = path.join(base, id);
    if (fs.existsSync(ancien)) return ancien;
    for (const d of [dir, ...liste(dir).map((x) => path.join(dir, x))]) if (fs.existsSync(path.join(d, n))) return path.join(d, n);
  }
  return null;
}
function chercher({ steam, epic }) {
  const jeux = new Map(), mettre = (j) => { if (!jeux.has(j.path)) jeux.set(j.path, j); };
  for (const racine of steam) {
    const autres = [...lire(path.join(racine, 'steamapps', 'libraryfolders.vdf')).matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/gi)].map((m) => m[1].replace(/\\(.)/g, '$1'));
    for (const lib of new Set([racine, ...autres])) for (const f of liste(path.join(lib, 'steamapps'))) {
      const id = /^appmanifest_(\d+)\.acf$/i.exec(f)?.[1], nom = id && valeur(lire(path.join(lib, 'steamapps', f)), 'name');
      if (nom && !PAS_UN_JEU.test(nom)) mettre({ name: nom.slice(0, 60), path: `steam://rungameid/${id}`, boutique: 'Steam', image: imageSteam(racine, id) });
    }
  }
  for (const dir of epic) for (const f of liste(dir).filter((x) => /\.item$/i.test(x))) {
    let m;
    try { m = JSON.parse(lire(path.join(dir, f))); } catch { continue; }
    if (!m?.DisplayName || !/^[\w.-]+$/.test(m.AppName || '') || m.bIsApplication === false || (Array.isArray(m.AppCategories) && !m.AppCategories.includes('games'))) continue;
    mettre({ name: String(m.DisplayName).slice(0, 60), path: `com.epicgames.launcher://apps/${m.AppName}?action=launch&silent=true`, boutique: 'Epic', image: null });
  }
  return [...jeux.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
const ADRESSE = /^(steam:\/\/rungameid\/\d+|com\.epicgames\.launcher:\/\/apps\/[\w.-]+\?action=launch&silent=true)$/;
module.exports = { lieux, chercher, ADRESSE };
