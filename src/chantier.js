// Changer le launcher lui-même : trouver son dossier, choisir les fichiers pour Claude, ranger la réponse, suivre GitHub.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { newer } = require('./update');

// Ce qu'on veut changer -> les fichiers à donner à Claude
const SUJETS = {
  style: ['Couleurs et tailles', ['src/style.css']],
  textes: ['Textes et boutons', ['src/index.html', 'src/renderer.js', 'src/style.css']],
  accueil: ["Page d'accueil", ['src/accueil.js', 'src/images.js', 'src/style.css']],
  rapide: ['La recherche rapide', ['src/rapide-vue.js', 'src/rapide.html', 'src/calcul.js', 'src/dates.js']],
  perso: ['Personnaliser et thèmes', ['src/perso.js', 'src/reglages.js', 'src/index.html', 'src/style.css']],
  projets: ['Projets et tâches', ['src/projets.js', 'src/index.html', 'src/style.css']],
  agenda: ['Agenda et concentration', ['src/agenda.js', 'src/index.html', 'src/style.css']],
  ludique: ['Envies, trophées et année en jeux', ['src/ludique.js', 'src/trophees.js', 'src/index.html', 'src/style.css']],
  cours: ['Cours, moyennes et pense-bêtes', ['src/cours.js', 'src/index.html', 'src/style.css']],
  fabrique: ['Créer un jeu', ['src/fabrique.js', 'src/modeles.js', 'src/niveaux.js', 'src/index.html', 'src/style.css']],
  reparer: ['La page Réparer', ['src/reparer.js', 'src/retour.js', 'src/journal.js', 'src/index.html', 'src/style.css']],
  ia: ['Centre IA', ['src/centre.js', 'src/labo.js', 'src/index.html', 'src/style.css']],
  office: ['Mon Office', ['office/Mon Office.html']],
  studio: ['Mon Studio Pixel', ['apps/studio.html', 'apps/commun.css', 'apps/commun.js']],
  createur: ['Mon Créateur de jeux', ['apps/createur.html', 'apps/commun.css', 'apps/commun.js']],
  montage: ['Mon Montage', ['apps/montage.html', 'apps/commun.css', 'apps/commun.js']],
  minijeux: ['Mini-jeux', ['apps/minijeux.html', 'apps/commun.css', 'apps/commun.js']],
  fiche: ["La page d'un jeu", ['src/fiche.js', 'src/index.html', 'src/style.css']],
  tableau: ['Mon Tableau', ['apps/tableau.html', 'apps/commun.css', 'apps/commun.js']],
  pdf: ['Mon PDF', ['apps/pdf.html', 'apps/commun.css', 'apps/commun.js']],
  cartes: ['Cartes de révision', ['apps/cartes.html', 'apps/commun.css', 'apps/commun.js']],
  autre: ['Une nouveauté, ou je ne sais pas', ['src/index.html', 'src/style.css', 'src/renderer.js', 'src/accueil.js', 'src/reglages.js', 'src/preload.js', 'src/main.js']],
};
const DOSSIERS = ['src', 'apps', 'office', 'test', 'build'];
const RACINE = ['package.json', 'launcher.config.json', 'assemble.js'];
const lire = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const json = (f) => { try { return JSON.parse(lire(f)); } catch { return null; } };

function verifierDossier(dir) {
  if (json(path.join(dir, 'package.json'))?.name !== 'game-launcher' || !fs.existsSync(path.join(dir, 'src', 'main.js'))) return "Ce n'est pas le dossier du launcher. Il doit contenir « package.json » et « src ».";
  if (!fs.existsSync(path.join(dir, '.git'))) return "Ce dossier n'est pas relié à GitHub. Prends celui que GitHub Desktop a créé.";
  return null;
}
// GitHub Desktop range tout dans un dossier « GitHub »
function trouver(bases) {
  for (const base of bases) {
    let noms = [];
    try { noms = fs.readdirSync(path.join(base, 'GitHub')); } catch { continue; }
    for (const n of noms) { const dir = path.join(base, 'GitHub', n); if (!verifierDossier(dir)) return dir; }
  }
  return null;
}
function liste(dir) {
  const out = RACINE.filter((f) => fs.existsSync(path.join(dir, f)));
  const voir = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) voir(r); else if (e.isFile()) out.push(r);
    }
  };
  for (const d of DOSSIERS) if (fs.existsSync(path.join(dir, d))) voir(d);
  return out;
}
// Les fichiers du sujet, et les tests qui ont raté
const fichiers = (dir, sujet, rates = []) => [...(SUJETS[sujet] || SUJETS.autre)[1], ...rates.filter((t) => /^[a-z]+$/.test(t)).map((t) => `test/${t}.js`)].filter((f) => fs.existsSync(path.join(dir, f)));

const demande = (dir, noms, texte, marque) => `Modifie mon launcher. C'est une appli Electron en JavaScript simple, sans framework, pour Mac et Windows. Je te joins : ${noms.join(', ')}

Ce que je veux : ${texte}

Les autres fichiers du projet, si tu en as besoin demande-les-moi : ${liste(dir).filter((f) => !noms.includes(f) && /\.(js|css|html|json)$/.test(f) && !f.startsWith('src/inclus/')).join(', ')}

Règles :
- Change seulement ce que je demande. Garde le style du code et les textes en français.
- Ne change pas « name », « productName » et « appId » dans package.json. Ne touche pas à src/inclus.
- N'enlève aucun test. Si ton changement modifie ce qu'un test vérifie, demande-moi ce test et mets-le à jour aussi.
- Un nouveau fichier de src doit être chargé par src/index.html ou par src/main.js.

${marque} chaque fichier modifié complet, avec le même nom, sans rien raccourcir. Si plusieurs fichiers changent, donne-moi un .zip qui garde les mêmes dossiers.
`;

const protege = (nom) => /^(src\/inclus|node_modules|dist|dist-mac|\.git|\.github)(\/|$)/i.test(nom);
function syntaxe(nom, code) {
  const essai = (js) => new vm.Script(`(async function (exports, require, module) {${js}\n})`, { filename: nom }); // lu, jamais lancé
  if (/\.js$/.test(nom)) essai(code);
  else if (/\.json$/.test(nom)) JSON.parse(code);
  else if (/\.html$/.test(nom)) for (const m of code.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) if (!/\b(src|type)\s*=/i.test(m[1] || '')) essai(m[2]);
}
// Ce qui empêcherait le launcher de marcher
function verifier(dir, changes) {
  for (const { name, data } of changes) {
    if (protege(name)) return `Ce fichier ne doit pas être changé : ${name}`;
    if (!name.includes('/') && !RACINE.includes(name)) return `Je ne sais pas où ranger ${name}. Demande à Claude un .zip qui garde les dossiers.`;
    try { syntaxe(name, data.toString()); } catch (e) { return `Il y a une erreur dans ${name} : ${e.message}. Le fichier est peut-être coupé : demande à Claude de le renvoyer complet.`; }
    if (name === 'package.json') {
      const avant = json(path.join(dir, name)), apres = JSON.parse(data.toString());
      if (['name', 'productName', 'main'].some((k) => avant?.[k] !== apres[k]) || avant?.build?.appId !== apres.build?.appId) return 'Claude a changé le nom du launcher dans package.json. Tu perdrais tes réglages : demande-lui de le remettre.';
    }
  }
  return null;
}
// Un bouton ou un fichier utilisé, mais qui n'existe nulle part : il manque sûrement un fichier de Claude
function manques(dir, changes) {
  const apres = (n) => changes.find((c) => c.name === n)?.data.toString() ?? lire(path.join(dir, n)), out = new Set();
  const page = apres('src/index.html'), pont = apres('src/preload.js');
  for (const m of page.matchAll(/<script\s[^>]*src="([^"]+)"/gi)) if (!apres(`src/${m[1]}`)) out.add(m[1]);
  for (const { name, data } of changes) {
    if (!/^src\/[^/]+\.js$/.test(name) || !page.includes(`src="${path.posix.basename(name)}"`)) continue;
    const code = data.toString(), ancien = lire(path.join(dir, name));
    for (const [, id] of code.matchAll(/\$\('([\w-]+)'\)/g)) if (!page.includes(`id="${id}"`) && !ancien.includes(`$('${id}')`) && !code.includes(`id = '${id}'`)) out.add(`« ${id} » (index.html)`);
    for (const [, f] of code.matchAll(/\blauncher\.(\w+)\(/g)) if (!new RegExp(`\\b${f}\\b`).test(pont)) out.add(`« ${f} » (preload.js)`);
  }
  return [...out].slice(0, 6);
}

const prochaine = (...versions) => {
  const [a, b] = versions.filter((v) => /^\d+\.\d+\.\d+$/.test(v || '')).reduce((x, y) => (newer(y, x) ? y : x)).split('.').map(Number);
  return `${a}.${b + 1}.0`;
};
const versionDe = (dir) => json(path.join(dir, 'package.json'))?.version;
const mettreVersion = (texte, v) => texte.replace(/("version"\s*:\s*")[^"]*"/, `$1${v}"`);

// Lu directement dans le dossier .git, sans lancer git
function tete(dir) {
  const git = path.join(dir, '.git'), head = lire(path.join(git, 'HEAD')).trim();
  if (!head.startsWith('ref: ')) return head || null;
  const ref = head.slice(5);
  return lire(path.join(git, ...ref.split('/'))).trim() || new RegExp(`^([0-9a-f]{40}) ${ref}$`, 'm').exec(lire(path.join(git, 'packed-refs')))?.[1] || null;
}
const depotDe = (dir) => /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\s*$/m.exec(lire(path.join(dir, '.git', 'config')))?.[1] || null;

// Où en est la dernière fabrication sur GitHub
async function suivi(depot, fetch) {
  const get = async (p) => {
    const r = await fetch(`https://api.github.com/repos/${depot}/${p}`);
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  const [{ workflow_runs: [run] }, { commit }] = await Promise.all([get('actions/workflows/versions.yml/runs?per_page=1'), get('branches/main')]);
  if (!run) return { github: commit.sha, etat: null };
  const etat = run.status !== 'completed' ? 'encours' : run.conclusion === 'success' ? 'ok' : run.conclusion === 'cancelled' ? 'arrete' : 'rate';
  const jobs = etat === 'rate' ? (await get(`actions/runs/${run.id}/jobs?per_page=50`)).jobs.filter((j) => j.conclusion === 'failure').map((j) => j.name) : [];
  return { github: commit.sha, etat, id: run.id, sha: run.head_sha, titre: String(run.display_title || '').slice(0, 120), date: Date.parse(run.updated_at), rates: jobs };
}
module.exports = { SUJETS, verifierDossier, trouver, liste, fichiers, demande, verifier, manques, prochaine, versionDe, mettreVersion, tete, depotDe, suivi };
