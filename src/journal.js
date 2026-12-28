// Les dernières erreurs du launcher, gardées pour les montrer à Claude. Rien ne part tout seul
const { app } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const fichier = () => path.join(app.getPath('userData'), 'erreurs.json');
function lire() {
  try { const l = JSON.parse(fs.readFileSync(fichier(), 'utf8')); return Array.isArray(l) ? l.filter((e) => typeof e?.texte === 'string') : []; } catch { return []; }
}
const vider = () => fs.rmSync(fichier(), { force: true });
// Le nom de la personne est dans les chemins : on l'enlève
function anonyme(texte) {
  const maison = os.homedir(), formes = [maison, maison.replace(/\\/g, '/'), encodeURI(maison.replace(/\\/g, '/'))].filter((x) => x.length > 2);
  return formes.reduce((t, x) => t.split(x).join('~'), String(texte));
}
function noter(erreur) {
  try {
    const texte = anonyme(erreur?.stack || erreur?.message || erreur).slice(0, 3000), list = lire(), pareille = list.find((e) => e.texte === texte && e.version === app.getVersion());
    if (pareille) { pareille.fois = (pareille.fois || 1) + 1; pareille.date = Date.now(); } else list.push({ texte, date: Date.now(), version: app.getVersion() });
    fs.writeFileSync(fichier(), JSON.stringify(list.sort((a, b) => a.date - b.date).slice(-20)));
  } catch { /* le journal ne doit jamais gêner */ }
}
// Le code autour de chaque erreur, pour que Claude n'ait pas à demander les fichiers
function morceaux(textes) {
  const vus = new Set(), sortie = [];
  for (const [, nom, ligne] of textes.join('\n').matchAll(/\b(src[\\/][\w.\\/-]+\.(?:js|html)):(\d+)/g)) {
    const file = nom.replace(/\\/g, '/'), cle = `${file} ${Math.floor(ligne / 20)}`;
    if (vus.has(cle) || vus.size >= 4 || file.includes('..')) continue;
    vus.add(cle);
    try {
      const l = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split('\n'), de = Math.max(0, ligne - 13), a = Math.min(l.length, Number(ligne) + 12);
      if (ligne <= l.length) sortie.push(`--- ${file}, lignes ${de + 1} à ${a} ---\n${l.slice(de, a).map((x) => x.slice(0, 900)).join('\n')}`);
    } catch { /* pas un fichier du launcher */ }
  }
  return { code: sortie, fichiers: [...new Set([...vus].map((v) => v.split(' ')[0]))] };
}
function message({ souci, depot }) {
  const v = app.getVersion(), textes = lire().filter((e) => e.version === v).slice(-5).reverse().map((e) => e.texte), { code, fichiers } = morceaux(textes);
  return `Mon launcher a un problème, aide-moi à le réparer. C'est une appli Electron en JavaScript simple, sans framework, pour Mac et Windows.

Version ${v}, sur ${{ darwin: 'Mac', win32: 'Windows' }[process.platform] || process.platform} (${process.arch})

Ce qui se passe : ${String(souci || '').trim().slice(0, 4000) || "le launcher ne s'ouvre pas bien."}

${textes.length ? `Les erreurs notées par le launcher, la plus récente en premier :\n\n${textes.join('\n\n')}` : "Le launcher n'a noté aucune erreur."}
${code.length ? `\nLe code autour :\n\n${code.join('\n\n')}\n` : ''}${depot ? `\nTout le code de cette version : https://github.com/${depot}/tree/v${v}\n` : ''}
Je débute, alors :
- Dis-moi d'abord en une phrase simple d'où vient le problème.
- ${fichiers.length ? `Je peux te joindre ${fichiers.join(', ')} en entier. Si tu as besoin d'un autre fichier, demande-le-moi par son nom.` : 'Dis-moi quels fichiers du projet je dois te joindre.'}
- Ensuite, donne-moi chaque fichier modifié complet, avec le même nom, sans rien raccourcir et sans changer le reste.
- Finis par les étapes pour le mettre sur GitHub.
`;
}
module.exports = { lire, vider, noter, message };
