// Met le style et le code communs dans chaque appli : chacune reste un seul fichier HTML, modifiable par l'IA.
const fs = require('fs'), path = require('path');
const dir = (d) => path.join(__dirname, d), read = (f) => fs.readFileSync(f, 'utf8');
const css = read(dir('apps/commun.css')), js = read(dir('apps/commun.js'));
fs.mkdirSync(dir('src/inclus'), { recursive: true });
for (const name of ['studio', 'createur', 'cartes']) {
  fs.writeFileSync(dir(`src/inclus/${name}.html`), read(dir(`apps/${name}.html`)).replace('/*commun.css*/', () => css).replace('/*commun.js*/', () => js));
}
fs.copyFileSync(dir('office/Mon Office.html'), dir('src/inclus/office.html'));
