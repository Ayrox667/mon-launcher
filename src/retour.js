// Revenir à une version d'avant du launcher, et se souvenir de celles qui marchent sur cet ordinateur
const { app, net } = require('electron');
const fs = require('fs'), path = require('path');
const { FILES, newer, telecharger } = require('./update'), maj = require('./maj');
const fichier = () => path.join(app.getPath('userData'), 'demarrage.json');
// { version, rates : ouvertures ratées de suite, bonnes : versions qui se sont bien ouvertes, evite : version mise de côté }
function etat() {
  let e = {};
  try { e = JSON.parse(fs.readFileSync(fichier(), 'utf8')) || {}; } catch { /* première ouverture */ }
  return { version: String(e.version || ''), rates: Number(e.rates) || 0, bonnes: Array.isArray(e.bonnes) ? e.bonnes.filter((v) => typeof v === 'string') : [], evite: typeof e.evite === 'string' ? e.evite : null };
}
const noter = (patch) => { const e = { ...etat(), ...patch }; fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(fichier(), JSON.stringify(e)); return e; };
const reussi = () => { const v = app.getVersion(); return noter({ version: v, rates: 0, bonnes: [...etat().bonnes.filter((x) => x !== v), v].slice(-10) }); };

const depot = () => require('../launcher.config.json').depot;
const clair = (texte) => Object.assign(new Error(texte), { clair: true });
// La version à remettre : la dernière qui marchait ici, sinon celle juste avant
async function precedente() {
  const d = depot(), nom = FILES[`${process.platform}-${process.arch}`], v = app.getVersion();
  if (!/^[\w.-]+\/[\w.-]+$/.test(d || '') || !nom) throw clair('Les versions d\'avant ne sont pas disponibles pour ce launcher.');
  let list;
  try {
    const res = await net.fetch(`https://api.github.com/repos/${d}/releases?per_page=30`);
    if (!res.ok) throw new Error(`GitHub a répondu ${res.status}`);
    list = await res.json();
  } catch (e) { throw clair(`Impossible de joindre GitHub (${e.message}). Vérifie ta connexion et réessaie.`); }
  const { bonnes } = etat(), choix = list.filter((r) => !r.draft && !r.prerelease && /^v?\d+\.\d+\.\d+$/.test(r.tag_name)).map((r) => {
    const version = r.tag_name.replace(/^v/, ''), a = (r.assets || []).find((x) => x.name === nom(version));
    return { version, date: Date.parse(r.published_at) || null, nom: a?.name, url: String(a?.browser_download_url), marchait: bonnes.includes(version) };
  }).filter((r) => r.nom && r.url.startsWith(`https://github.com/${d}/`) && newer(v, r.version)).sort((a, b) => (newer(a.version, b.version) ? -1 : 1));
  const trouve = choix.find((r) => r.marchait) || choix[0];
  if (!trouve) throw clair("Il n'y a pas de version plus ancienne sur GitHub.");
  return trouve;
}
async function preparer(avance) {
  const v = await precedente();
  let file;
  try { file = await telecharger({ ...v, dir: path.join(app.getPath('userData'), 'maj-recue'), fetch: (u) => net.fetch(u), avance }); } catch (e) { throw clair(`Le téléchargement n'a pas marché (${e.message}). Vérifie ta connexion et réessaie.`); }
  return { file, found: maj.verifier(file, { platform: process.platform, arch: process.arch, version: app.getVersion(), retour: true }) };
}
module.exports = { etat, noter, reussi, precedente, preparer };
