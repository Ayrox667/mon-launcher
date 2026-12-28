// Cherche une version plus récente dans les publications GitHub du dépôt indiqué par launcher.config.json.
const FILES = { 'darwin-arm64': (v) => `Launcher-${v}-Mac-Neo.zip`, 'win32-x64': (v) => `Launcher-${v}-Windows.zip` };

function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
async function checkUpdate({ depot, version, target, fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(depot || '')) return null;
  try {
    const res = await fetch(`https://api.github.com/repos/${depot}/releases/latest`);
    if (!res.ok) return null;
    const release = await res.json();
    if (!/^v?\d+(\.\d+)*$/.test(release.tag_name) || !newer(release.tag_name, version)) return null;
    const asset = (release.assets || []).find((a) => a.name === FILES[target]?.(release.tag_name.replace(/^v/, '')));
    const url = asset ? asset.browser_download_url : release.html_url;
    return String(url).startsWith(`https://github.com/${depot}/`) ? { version: release.tag_name.replace(/^v/, ''), url, ...(asset && { nom: asset.name }) } : null;
  } catch { return null; } // pas d'internet : on réessaiera à la prochaine ouverture
}
// Télécharge le .zip trouvé ; rien ne reste si ça coupe en route
async function telecharger({ url, nom, dir, fetch, avance = () => {} }) {
  const fs = require('fs'), path = require('path'), file = path.join(dir, path.basename(nom));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GitHub a répondu ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0, sortie = await fs.promises.open(file, 'w');
  let recu = 0, dit = -1;
  try {
    for await (const bout of res.body) {
      await sortie.writeFile(bout);
      recu += bout.length;
      const p = total ? Math.floor(recu / total * 100) : 0;
      if (p !== dit) avance(dit = p);
    }
  } finally { await sortie.close(); }
  if (total && recu !== total) throw new Error('le téléchargement a été coupé');
  return file;
}
module.exports = { FILES, checkUpdate, newer, telecharger };
