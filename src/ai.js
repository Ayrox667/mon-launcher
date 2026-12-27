// « Modifier avec l'IA » : prépare la demande, lit la réponse copiée, garde les anciennes versions.
const fs = require('fs');
const path = require('path');

const CODE = ['.py', '.pyw', '.html', '.htm', '.js', '.mjs', '.cjs', '.rb', '.lua', '.css'];
const ASSETS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.mp3', '.wav', '.ogg', '.m4a', '.json', '.txt', '.csv', '.ttf', '.woff2'];
const MAX = 50 * 1024 * 1024;
const MARK = 'Donne-moi en téléchargement';
const isCode = (file) => CODE.includes(path.extname(file || '').toLowerCase());

// Le fichier du jeu et les fichiers voisins qu'il cite. Les autres fichiers du dossier sont ignorés.
function codeFiles(main) {
  if (!isCode(main) || !fs.existsSync(main)) return [];
  const source = fs.readFileSync(main, 'utf8');
  const words = new Set(source.match(/[\p{L}\p{N}_-]+/gu) || []);
  const dir = path.dirname(main);
  const others = fs.readdirSync(dir).filter((f) => f !== path.basename(main) && isCode(f)
    && (source.includes(f) || (/\.(py|rb|lua)$/i.test(f) && path.extname(f) === path.extname(main) && words.has(path.parse(f).name))));
  return [path.basename(main), ...others];
}

const prompt = (files, request) => `Modifie mon jeu. Je te joins ${files.length > 1 ? 'ses fichiers' : 'son fichier'} : ${files.join(', ')}

Ce que je veux : ${request}

${MARK} chaque fichier modifié complet, avec le même nom, sans rien raccourcir.
`;

const newPrompt = (request) => `Crée un petit jeu.

Ce que je veux : ${request}

${MARK} un seul fichier HTML complet, avec le CSS et le JavaScript dedans. Il doit marcher sans internet.
`;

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

// Les navigateurs renomment les doublons : « main (1).py », « main-1.py », « main 2.py ».
const original = (name) => name.replace(/(\s?\(\d+\)|[ -]\d+)(\.[^.]+)$/, '$2');

// Associe les fichiers reçus à ceux du jeu. main vaut null pour un nouveau jeu.
function receive(sources, main) {
  const known = main ? codeFiles(main) : [];
  const changes = [];
  for (const source of sources) {
    const base = path.basename(source);
    const ext = path.extname(base).toLowerCase();
    if (ext === '.zip') return { error: 'Ouvre d\'abord le .zip, puis dépose les fichiers qui sont dedans.' };
    if (![...CODE, ...ASSETS].includes(ext) || !fs.statSync(source).isFile()) return { error: `Ce fichier ne peut pas aller dans un jeu : ${base}` };
    if (fs.statSync(source).size > MAX) return { error: `Ce fichier est trop gros : ${base}` };
    let name = base;
    if (!known.includes(base)) name = known.includes(original(base)) ? original(base) : base.replace(/\s?\(\d+\)(\.[^.]+)$/, '$1'); // garde « niveau-2.json »
    if (!known.includes(name) && known.length && sources.length === 1 && ext === path.extname(main).toLowerCase()) name = path.basename(main);
    if (changes.some((c) => c.name === name)) return { error: `Tu as mis deux fois le même fichier : ${name}` };
    changes.push({ name, data: fs.readFileSync(source) });
  }
  if (!main && changes.filter((c) => /\.html?$/i.test(c.name)).length !== 1) return { error: 'Pour un nouveau jeu, il faut un fichier .html.' };
  return { changes };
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
  const copy = path.join(dir, `${Date.now()}-${path.basename(file)}`);
  fs.copyFileSync(file, copy);
  return copy;
}
module.exports = { isCode, newPrompt, codeFiles, prompt, extract, receive, compare, backup };
