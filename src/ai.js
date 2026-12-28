// « Modifier avec l'IA » : prépare la demande, lit la réponse copiée, garde les anciennes versions.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openZip } = require('./zip');

const CODE = ['.py', '.pyw', '.html', '.htm', '.js', '.mjs', '.cjs', '.rb', '.lua', '.css'];
const ASSETS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.mp3', '.wav', '.ogg', '.m4a', '.json', '.txt', '.csv', '.ttf', '.woff2'];
const MAX = 50 * 1024 * 1024;
const MARK = 'Donne-moi en téléchargement';
const isCode = (file) => CODE.includes(path.extname(file || '').toLowerCase());
const isLove = (file) => /\.love$/i.test(file || ''); // un .love est un .zip qui contient le code
const modifiable = (file) => isCode(file) || isLove(file);
const ENVOI = 20; // Claude accepte 20 fichiers à la fois
const slash = (p) => p.split(path.sep).join('/');
const estFichier = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
// Un chemin reçu ne doit jamais sortir du dossier du jeu
const sur = (rel) => !!rel && !/[\\:*?"<>|\x00-\x1f]|(^|\/)\.{0,2}(\/|$)|[. ](\/|$)/.test(rel);

// Les chemins de code cités dans un fichier, vus depuis le dossier du jeu
function cites(rel, source, place) { // place : on cherche où ranger un nouveau fichier, donc « ./ » veut dire ce dossier-ci
  const ext = path.extname(rel).toLowerCase(), found = new Set(), ici = path.posix.dirname(rel);
  const add = (p, bases = [ici, '.']) => { for (const b of bases) { const r = path.posix.normalize(path.posix.join(b, p)); if (isCode(r) && sur(r)) found.add(r); } };
  const texte = (t) => {
    if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(t)) return; // adresse internet
    t = t.replace(/[?#].*$/, '');
    try { t = decodeURI(t); } catch { /* gardé tel quel */ }
    if (!t) return;
    if (t.startsWith('/')) return add(t.slice(1), ['.']);
    const point = /^\.\.?\//.test(t), bases = place && point ? [ici] : [ici, '.'];
    add(t, bases);
    if (point && /^\.(m|c)?js$/.test(ext)) for (const x of ['.js', '.mjs', '.cjs', '/index.js']) add(t + x, bases);
    if (ext === '.rb') add(`${t}.rb`);
    if (ext === '.lua') for (const x of ['.lua', '/init.lua']) add(t.replace(/\./g, '/') + x);
  };
  for (const m of source.matchAll(/(["'`])([^"'`\n]{1,200})\1/g)) texte(m[2].trim());
  for (const m of source.matchAll(/(?:url\(|\b(?:src|href)\s*=)\s*([^"'\s>)]+)/gi)) texte(m[1]);
  if (/^\.pyw?$/.test(ext)) {
    const module = (nom, noms = '') => {
      const points = /^\.*/.exec(nom)[0].length, base = nom.slice(points).replace(/\./g, '/');
      const bases = points ? [path.posix.join(ici, ...Array(points - 1).fill('..'))] : [ici, '.'];
      if (base) for (const x of ['.py', '/__init__.py']) add(base + x, bases);
      for (const n of noms.match(/[\p{L}\p{N}_]+/gu) || []) add(path.posix.join(base, `${n}.py`), bases);
    };
    for (const m of source.matchAll(/^[ \t]*from[ \t]+([\p{L}\p{N}_.]+)[ \t]+import[ \t]+(\([^)]*\)|[^\n]*)/gmu)) module(m[1], m[2]);
    for (const m of source.matchAll(/^[ \t]*import[ \t]+([^\n#]+)/gm)) for (const n of m[1].split(',')) module(n.trim().split(/\s/)[0]);
  }
  return found;
}
// Le fichier du jeu et tous ceux qu'il utilise, même rangés dans des sous-dossiers. Le reste du dossier est ignoré.
function codeFiles(main) {
  if (!isCode(main) || !fs.existsSync(main)) return [];
  const dir = path.dirname(main), list = [path.basename(main)], voisins = fs.readdirSync(dir).filter(isCode);
  for (let i = 0; i < list.length && list.length < 300; i++) {
    const rel = list[i], source = fs.readFileSync(path.join(dir, rel), 'utf8'), words = new Set(source.match(/[\p{L}\p{N}_-]+/gu) || []);
    const proches = voisins.filter((f) => source.includes(f) || (i === 0 && /\.(py|rb|lua)$/i.test(f) && path.extname(f) === path.extname(rel) && words.has(path.parse(f).name)));
    for (const f of [...proches, ...cites(rel, source)]) if (!list.includes(f) && !f.includes('node_modules/') && estFichier(path.join(dir, f))) list.push(f);
  }
  return list;
}
// Met le contenu d'un .love dans un dossier et rend son fichier principal
function deballer(file, dir) {
  const zip = openZip(file);
  try {
    const list = zip.entries.filter((e) => !e.name.endsWith('/'));
    if (list.reduce((n, e) => n + e.size, 0) > 1e9 || list.length > 20000) throw new Error('ce jeu est trop gros');
    const main = list.find((e) => e.name === 'main.lua');
    if (!main) throw new Error("ce .love n'a pas de fichier main.lua");
    if (zip.read(main)[0] === 0x1b) throw new Error('le code de ce .love est fermé, Claude ne peut pas le lire');
    for (const e of list) {
      if (!sur(e.name)) throw new Error('ce .love contient un nom de fichier interdit');
      const to = path.join(dir, ...e.name.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, zip.read(e));
    }
    return path.join(dir, 'main.lua');
  } finally { zip.close(); }
}

const prompt = (files, request, reste = []) => `Modifie mon jeu. Je te joins ${files.length > 1 ? 'ses fichiers' : 'son fichier'} : ${files.join(', ')}
${reste.length ? `Le jeu a aussi ces fichiers, que je n'ai pas joints : ${reste.join(', ')}. Dis-moi si tu en as besoin.\n` : ''}
Ce que je veux : ${request}

${MARK} chaque fichier modifié complet, avec le même nom, sans rien raccourcir.${files.some((f) => f.includes('/')) ? ' Le jeu a des sous-dossiers : si plusieurs fichiers changent, donne-moi un .zip qui garde les mêmes dossiers.' : ''}
`;

const newPrompt = (request, genre) => `${genre === 'appli' ? 'Crée une petite appli.' : 'Crée un petit jeu.'}

Ce que je veux : ${request}

${MARK} un seul fichier HTML complet, avec le CSS et le JavaScript dedans. Il doit marcher sans internet, et sans React.${genre === 'appli' ? " Garde ce que j'écris avec localStorage, pour le retrouver la prochaine fois." : ''}
`;

// Pour l'atelier de jeux : le code est écrit dans la demande, sauf si Claude l'a déjà (suite) ou s'il est trop long (joint)
const QUESTIONS = "\nAvant de coder, aide-moi à préciser mon idée : pose-moi 4 questions courtes, une à la fois, avec des exemples de réponses. Quand tu as mes réponses, crée le jeu.\n";
function promptJeu({ request, files = [], suite, joint, questions }) {
  if (!files.length) return newPrompt(request || 'je ne sais pas encore, aide-moi à trouver.', 'jeu') + (questions ? QUESTIONS : '');
  const noms = files.map((f) => f.nom);
  return `${suite ? '' : 'Modifie mon jeu.\n\n'}Ce que je veux : ${request}

${MARK} ${noms.length > 1 ? 'chaque fichier modifié' : `le fichier ${noms[0]}`} complet, avec le même nom, sans rien raccourcir.
${joint ? `\nJe te joins ${noms.join(', ')}.\n` : suite ? '' : files.map((f) => `\nVoici ${f.nom} :\n\n\`\`\`\`\n${f.code}\n\`\`\`\`\n`).join('')}`;
}

// Accepte la réponse entière ou seulement le bloc de code.
function extract(text) {
  if (!text.trim()) return { error: "Rien n'est copié. Copie d'abord la réponse de l'IA." };
  if (text.includes(MARK)) return { error: "C'est ta demande qui est copiée, pas la réponse de l'IA." };
  const blocks = [];
  const re = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm;
  for (let m; (m = re.exec(text));) blocks.push(m[2]);
  if (!blocks.length && /^(`{3,}|~{3,})/m.test(text)) return { error: 'La réponse est coupée. Demande à l\'IA de renvoyer le fichier complet.' };
  const code = blocks.length ? blocks.sort((a, b) => b.length - a.length)[0] : text;
  return { code: code.replace(/\r\n/g, '\n').trimEnd() + '\n' };
}

// Un fichier HTML complet, du début à la fin
const jeuEntier = (code) => /<!doctype html|<html[\s>]/i.test(code) && /<\/html>/i.test(code);
const estReact = (code) => /from\s*['"]react['"]|\bReact\.|\buse(State|Effect|Ref)\(/.test(code) && !/<!doctype html|<html[\s>]/i.test(code);
// À renvoyer à Claude quand sa réponse ne peut pas devenir un jeu
const ENCORE = `Je ne peux pas utiliser cette réponse. ${MARK} le jeu entier dans un seul fichier HTML, de <!DOCTYPE html> jusqu'à </html>, sans React et sans rien raccourcir.\n`;

// Les navigateurs renomment les doublons : « main (1).py », « main-1.py », « main 2.py ».
const original = (name) => name.replace(/(\s?\(\d+\)|[ -]\d+)(\.[^.]+)$/, '$2');

// Ouvre un .zip donné par Claude
function contenu(file) {
  const zip = openZip(file);
  try {
    let list = zip.entries.filter((e) => !e.name.endsWith('/') && !/(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$)/.test(e.name));
    if (list.length > 500 || list.reduce((n, e) => n + e.size, 0) > 4 * MAX) return { error: 'Ce .zip est trop gros.' };
    list = list.map((e) => ({ rel: e.name, size: e.size, data: () => zip.read(e) }));
    return { list: list.map(({ rel, size, data }) => ({ rel, size, data: [...CODE, ...ASSETS].includes(path.extname(rel).toLowerCase()) && size <= MAX ? data() : null })) };
  } finally { zip.close(); }
}
// Associe les fichiers reçus à ceux du jeu. main vaut null pour un nouveau jeu. projet : un dossier entier, sans fichier principal
function receive(sources, main, projet) {
  const known = projet ? projet.connus : main ? codeFiles(main) : [], dir = projet ? projet.dir : main && path.dirname(main);
  let recus = [];
  for (const source of sources) {
    if (path.extname(source).toLowerCase() === '.zip') {
      let zip;
      try { zip = contenu(source); } catch { return { error: 'Ce .zip est abîmé. Télécharge-le encore une fois.' }; }
      if (zip.error) return zip;
      // Claude met souvent tout dans un dossier de plus : on l'enlève, sauf s'il existe dans le jeu
      const tops = new Set(zip.list.map((e) => (e.rel.includes('/') ? e.rel.split('/')[0] : '')));
      const [top] = tops;
      if (tops.size === 1 && top && !(dir && fs.existsSync(path.join(dir, top)))) for (const e of zip.list) e.rel = e.rel.slice(top.length + 1);
      recus.push(...zip.list);
    } else {
      const rel = path.basename(source), s = fs.statSync(source), permis = s.isFile() && [...CODE, ...ASSETS].includes(path.extname(rel).toLowerCase());
      recus.push({ rel, size: s.size, data: permis && s.size <= MAX ? fs.readFileSync(source) : null });
    }
  }
  if (!recus.length) return { error: 'Ce .zip est vide.' };
  const changes = [];
  for (const { rel, size, data } of recus) {
    const base = path.posix.basename(rel), ext = path.extname(base).toLowerCase();
    if (size > MAX) return { error: `Ce fichier est trop gros : ${base}` };
    if (!data || !sur(rel)) return { error: `Ce fichier ne peut pas aller dans un jeu : ${base}` };
    let name = rel, neuf = false;
    if (!known.includes(rel) && !rel.includes('/')) {
      const memes = (n) => known.filter((k) => path.posix.basename(k) === n), tous = memes(base).length ? memes(base) : memes(original(base));
      const donnes = projet ? tous.filter((k) => projet.envoyes.includes(k)) : [], found = donnes.length ? donnes : tous; // le fichier donné à Claude passe avant son homonyme
      if (found.length > 1) return { error: `Il y a ${found.length} fichiers « ${path.posix.basename(found[0])} » dans ce jeu. Demande à Claude un .zip qui garde les dossiers.` };
      if (found.length) [name] = found;
      else if (main && known.length && recus.length === 1 && ext === path.extname(main).toLowerCase()) name = path.basename(main);
      else { name = base.replace(/\s?\(\d+\)(\.[^.]+)$/, '$1'); neuf = true; } // garde « niveau-2.json »
    }
    if (changes.some((c) => c.name === name)) return { error: `Tu as mis deux fois le même fichier : ${name}` };
    changes.push({ name, data, neuf });
  }
  // Un nouveau fichier va dans le sous-dossier où le code reçu le cherche
  const demandes = [...new Set(changes.filter((c) => isCode(c.name)).flatMap((c) => [...cites(c.name, c.data.toString(), true)]))];
  for (const c of changes) {
    const places = c.neuf && isCode(c.name) && !demandes.includes(c.name) ? demandes.filter((d) => path.posix.basename(d) === c.name && !known.includes(d)) : [];
    if (places.length === 1 && !changes.some((x) => x.name === places[0])) [c.name] = places;
  }
  if (!main && !projet && changes.filter((c) => /\.html?$/i.test(c.name)).length !== 1) return { error: 'Pour un nouveau jeu, il faut un fichier .html.' };
  return { changes: changes.map(({ name, data }) => ({ name, data })) };
}

// Ce que Claude vient de donner, parmi les téléchargements arrivés depuis la demande
function chercher(dir, depuis, noms) { // noms : les fichiers du jeu ; null pour un nouveau jeu
  const bases = new Set((noms || []).map((n) => path.posix.basename(n))), found = new Map();
  for (const nom of fs.readdirSync(dir)) {
    const ext = path.extname(nom).toLowerCase(), file = path.join(dir, nom), zip = ext === '.zip';
    if (nom.startsWith('.') || (!zip && !CODE.includes(ext))) continue;
    let s;
    try { s = fs.statSync(file); } catch { continue; }
    const date = Math.max(s.mtimeMs, s.ctimeMs);
    if (!s.isFile() || !s.size || s.size > 4 * MAX || date < depuis) continue;
    if (zip) { // un .zip qui n'a rien à voir avec le jeu est ignoré
      try {
        const z = openZip(file), dedans = z.entries.map((e) => path.posix.basename(e.name));
        z.close();
        if (!(noms ? dedans.some((n) => bases.has(n)) : dedans.filter((n) => /\.html?$/i.test(n)).length === 1)) continue;
      } catch { continue; }
    }
    const cle = bases.has(nom) ? nom : bases.has(original(nom)) ? original(nom) : nom.replace(/\s?\(\d+\)(\.[^.]+)$/, '$1'); // téléchargé deux fois : le plus récent compte
    if (!found.has(cle) || found.get(cle).date < date) found.set(cle, { file, zip, date, taille: s.size });
  }
  const list = [...found.values()].sort((a, b) => b.date - a.date);
  if (list[0]?.zip) return [list[0]];
  const code = list.filter((x) => !x.zip);
  return noms || code.filter((x) => /\.html?$/i.test(x.file)).length === 1 ? code : [];
}
// Un message d'erreur pour Claude, sans les dossiers de l'ordinateur
function nettoyerErreur(texte, dossier) {
  for (const d of [dossier, os.homedir()].filter(Boolean)) for (const x of [d + path.sep, d]) texte = texte.split(x).join(d === dossier ? '' : '~');
  return texte.trim().split('\n').slice(-30).join('\n').slice(-3000);
}

// Compare au dossier du jeu et enlève ce qui n'a pas changé.
function compare(changes, dir) {
  return changes.map((c) => {
    const file = dir && path.join(dir, c.name);
    const old = file && fs.existsSync(file) ? fs.readFileSync(file) : null;
    const text = isCode(c.name);
    return { ...c, same: !!old && (old.equals(c.data) || (text && clean(old) === clean(c.data))), replaces: !!old,
      before: old && text ? lines(old.toString()) : null, after: text ? lines(c.data.toString()) : null };
  }).filter((c) => !c.same);
}
const clean = (buffer) => buffer.toString().replace(/\r\n/g, '\n').trimEnd();

const lines = (t) => t.trimEnd().split('\n').length;

function backup(dir, file) {
  fs.mkdirSync(dir, { recursive: true });
  let copy = path.join(dir, `${Date.now()}-${path.basename(file)}`);
  for (let n = 2; fs.existsSync(copy); n++) copy = path.join(dir, `${Date.now()}-${n}-${path.basename(file)}`); // deux sous-dossiers peuvent avoir un fichier du même nom
  fs.copyFileSync(file, copy);
  return copy;
}
module.exports = { ENCORE, jeuEntier, estReact, ENVOI, MARK, chercher, nettoyerErreur, isCode, isLove, modifiable, deballer, newPrompt, promptJeu, codeFiles, prompt, extract, receive, compare, backup };
