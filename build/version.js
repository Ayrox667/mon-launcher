// Prépare une version : node build/version.js <dernière version publiée ou rien> <compte/depot>
// Le numéro de package.json est pris s'il est plus grand ; sinon la dernière version publiée + 1.
const fs = require('fs');
const path = require('path');
const { newer } = require('../src/update');
const [, , derniere = '', depot = ''] = process.argv;
const lire = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const ecrire = (f, o) => fs.writeFileSync(path.join(__dirname, '..', f), `${JSON.stringify(o, null, 2)}\n`);

const pkg = lire('package.json'), avant = derniere.replace(/^v/, '');
if (/^\d+\.\d+\.\d+$/.test(avant) && !newer(pkg.version, avant)) {
  const [a, b, c] = avant.split('.').map(Number);
  pkg.version = `${a}.${b}.${c + 1}`;
  ecrire('package.json', pkg);
}
if (depot) ecrire('launcher.config.json', { ...lire('launcher.config.json'), depot });
console.log(pkg.version);
