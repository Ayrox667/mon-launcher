// Met le style et le code communs dans chaque appli : chacune reste un seul fichier HTML, modifiable par l'IA.
const fs = require('fs'), path = require('path');
const dir = (d) => path.join(__dirname, d), read = (f) => fs.readFileSync(f, 'utf8');
const css = read(dir('apps/commun.css')), js = read(dir('apps/commun.js'));
fs.mkdirSync(dir('src/inclus'), { recursive: true });
for (const name of ['studio', 'createur', 'cartes', 'pdf', 'tableau', 'minijeux', 'montage']) {
  fs.writeFileSync(dir(`src/inclus/${name}.html`), read(dir(`apps/${name}.html`)).replace('/*commun.css*/', () => css).replace('/*commun.js*/', () => js));
}
// Les modèles de « Créer un jeu » : chacun devient un seul fichier, que Claude peut lire et changer
fs.mkdirSync(dir('src/modeles'), { recursive: true });
for (const name of fs.readdirSync(dir('apps/modeles')).filter((n) => n.endsWith('.html'))) {
  fs.writeFileSync(dir(`src/modeles/${name}`), read(dir(`apps/modeles/${name}`)).replace('/*commun.css*/', () => read(dir('apps/modeles/commun.css'))).replace('/*commun.js*/', () => read(dir('apps/modeles/commun.js'))));
}
fs.copyFileSync(dir('office/Mon Office.html'), dir('src/inclus/office.html'));

// Ce qui lit et écrit les PDF, servi aux applis sous « /__outils__/ » (voir src/webgame.js)
const outils = dir('src/inclus/outils'), pdfjs = path.dirname(require.resolve('pdfjs-dist/package.json'));
fs.rmSync(outils, { recursive: true, force: true });
fs.mkdirSync(outils, { recursive: true });
fs.copyFileSync(require.resolve('pdf-lib/dist/pdf-lib.min.js'), path.join(outils, 'pdf-lib.min.js'));
for (const n of ['pdf.min.mjs', 'pdf.worker.min.mjs', 'pdf.renderer.min.mjs']) fs.copyFileSync(path.join(pdfjs, 'build', n), path.join(outils, n));
for (const n of ['wasm', 'standard_fonts', 'cmaps']) fs.cpSync(path.join(pdfjs, n), path.join(outils, n), { recursive: true });
