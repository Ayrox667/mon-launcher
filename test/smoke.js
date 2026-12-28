// Ajoute et lance un vrai petit jeu par langage, puis vérifie les cas d'erreur.
const { _electron } = require('playwright');
const assert = require('assert');
const { execSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const has = (c) => { try { execSync(`command -v ${c}`); return true; } catch { return false; } };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-'));
  const put = (f, t) => { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t, { mode: 0o755 }); return p; };
  const start = () => _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${dir}/data`, path.join(__dirname, '..')] });
  const text = (p, id, t) => p.waitForFunction(([i, v]) => document.getElementById(i).textContent.includes(v), [id, t], { timeout: 10000 });
  const menu = async (id) => { await page.click('#more'); await page.click(`#${id}`); };
  const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, n) });
  const g = {
    Labyrinthe: put('Labyrinthe/main.py', 'import time\nopen("ok","w").close()\ntime.sleep(1)'),
    Casse: put('Casse.py', 'import module_absent'),
    Pong: put('Pong/index.html', '<script type="module" src="a.js"></script>'),
    Snake: put('Snake.js', 'require("fs").writeFileSync("ok-js","");setTimeout(()=>{},1000)'),
    Natif: put('Natif.sh', '#!/bin/sh\ntouch ok-sh\nsleep 1\n'),
    Lune: put('Lune.love', ''),
  };
  put('Pong/a.js', 'document.title = "module " + (typeof require) + " " + (await fetch("/%2e%2e%2fCasse.py").then(r => r.status, () => "bloqué"))');
  put('Texte.txt', '');
  if (has('javac') && has('jar')) {
    put('J/J.java', 'public class J{public static void main(String[] a)throws Exception{new java.io.File("ok-java").createNewFile();Thread.sleep(1000);}}');
    execSync('javac J.java && jar cfe ../Tetris.jar J J.class', { cwd: path.join(dir, 'J') });
    g.Tetris = path.join(dir, 'Tetris.jar');
  }
  // Réglages de la première version : le jeu doit être repris.
  put('data/settings.json', JSON.stringify({ gamePath: g.Natif }));

  let app = await start(), page = await require('./fenetre')(app);
  global.pages = [page];
  await text(page, 'games', 'Natif');
  const add = async (f) => {
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, f);
    await page.click('#add'); await page.click('#add-game');
  };
  for (const [name, file] of Object.entries(g)) {
    await add(file);
    await page.waitForFunction((n) => document.querySelector('[aria-current=true] b')?.textContent === n, name);
    if (name === 'Pong') {
      const [w] = await Promise.all([app.waitForEvent('window'), page.click('#play')]);
      await w.waitForFunction(() => document.title.startsWith('module'));
      assert.match(await w.title(), /^module undefined (403|404|bloqué)$/);
      await w.close();
      await text(page, 'play', 'Jouer');
    } else if (name === 'Casse') {
      await page.click('#play'); await text(page, 'status', 'module_absent');
    } else if (name === 'Lune' && !has('love')) {
      await page.click('#play'); await text(page, 'status', 'Il faut installer'); await shot(page, '2.png');
      assert(await page.isVisible('#install'));
    } else {
      await page.click('#play'); await text(page, 'play', 'En jeu'); await text(page, 'play', 'Jouer');
    }
    console.log('ok', name);
  }
  for (const f of ['Labyrinthe/ok', 'ok-js', 'ok-sh', ...(g.Tetris ? ['ok-java'] : [])]) assert(fs.existsSync(path.join(dir, f)), f);
  await add(path.join(dir, 'Texte.txt')); await text(page, 'dialog-error', 'pas reconnu'); await page.click('#cancel');
  await page.click('#games .tile:has(b:text-is("Labyrinthe"))');
  await page.fill('#name', 'Le Labyrinthe'); await page.press('#name', 'Enter');
  await text(page, 'games', 'Le Labyrinthe'); await shot(page, '1.png');

  // IA : demande, réponse, mise à jour, retour en arrière
  const ai = require('../src/ai');
  assert.equal(ai.extract('Voilà :\n```py\nprint(1)\n```\nPuis `x`').code, 'print(1)\n');
  assert.equal(ai.extract('print(2)').code, 'print(2)\n');
  assert.match(ai.extract('Voilà :\n```py\nprint(').error, /coupée/);
  put('Labyrinthe/time_perso.py', ''); put('Pong/secret.js', '');
  assert.deepEqual(ai.codeFiles(g.Pong), ['index.html', 'a.js']);
  assert.deepEqual(ai.codeFiles(g.Labyrinthe), ['main.py']);
  await app.evaluate(({ shell, clipboard }) => { shell.openExternal = async () => {}; clipboard.clear(); });
  const clip = (t) => app.evaluate(({ clipboard }, x) => clipboard.writeText(x), t);
  const before = fs.readFileSync(g.Labyrinthe, 'utf8');
  await page.click('#games button:has-text("Le Labyrinthe")'); await page.click('#ai');
  await page.click('#l-envoyer'); await text(page, 'l-info', 'Écris');
  await page.fill('#l-demande', 'Ajoute un niveau 2'); await shot(page, '6.png'); await page.click('#l-envoyer');
  await text(page, 'dialog-title', 'Demande copiée');
  const asked = await app.evaluate(({ clipboard }) => clipboard.readText());
  assert(asked.includes('Ajoute un niveau 2') && asked.includes('main.py') && !asked.includes(before));
  await shot(page, '11.png'); await page.click('#dialog summary');
  await page.click('#ai-read'); await text(page, 'dialog-error', "C'est ta demande");
  await clip('Voici :\n```python\nopen("niveau2","w").close()\nimport time\ntime.sleep(1)\n```\n');
  await page.click('#ai-read'); await text(page, 'ai-changes', 'de 3 à 3 lignes'); await shot(page, '7.png');
  assert.equal(fs.readFileSync(g.Labyrinthe, 'utf8'), before);
  await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible'); await shot(page, '8.png');
  await page.click('#l-lancer'); await text(page, 'l-lancer', 'En jeu'); await text(page, 'l-lancer', 'Essayer');
  assert(fs.existsSync(path.join(dir, 'Labyrinthe/niveau2')));
  await page.click('#l-jeter'); await page.waitForSelector('#l-essai', { state: 'hidden' }); await page.click('#l-retour');
  assert.equal(fs.readFileSync(g.Labyrinthe, 'utf8'), before);
  await page.click('#games button:has-text("Tetris"), #games button:has-text("Lune")'); 
  // Un programme fermé : on peut donner son code, ou créer un jeu du même genre
  await page.click('#ai'); await page.waitForSelector('#step-ferme:visible'); await shot(page, '13.png');
  const choisir = (f) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, f);
  await choisir(g.Natif); await page.click('#ferme-code'); await text(page, 'dialog-error', 'aussi un programme fermé');
  await page.click('#ferme-genre'); await page.waitForFunction(() => /même genre que « (Tetris|Lune) »/.test(document.getElementById('ai-request').value)); await page.click('#rail [data-tab=tout]');
  await page.click('#games button:has-text("Tetris"), #games button:has-text("Lune")'); await page.click('#ai'); await choisir(g.Labyrinthe); await page.click('#ferme-code'); await text(page, 'l-nom', 'Le Labyrinthe'); await page.click('#l-retour');

  // Un jeu importé avec des sous-dossiers
  const aventure = put('Aventure/index.html', '<link rel=stylesheet href="css/style.css"><script type="module" src="./js/game.js?v=2"></script>'), dansAventure = (n) => path.join(dir, 'Aventure', n);
  put('Aventure/css/style.css', 'body{}'); put('Aventure/js/game.js', 'import { a } from "./lib/index.js";\nimport "https://a.fr/x.js";'); put('Aventure/js/lib/index.js', 'export const a = 1;'); put('Aventure/js/brouillon.js', ''); put('Secret.js', '');
  assert.deepEqual(ai.codeFiles(aventure).sort(), ['css/style.css', 'index.html', 'js/game.js', 'js/lib/index.js']);
  const quete = put('Quete/main.py', 'import os, monde.carte\nfrom joueur import (\n  corps)\n'); put('Quete/monde/carte.py', 'from .outils import x\nfrom ..autre import y'); put('Quete/monde/outils.py', ''); put('Quete/autre.py', ''); put('Quete/joueur/__init__.py', ''); put('Quete/joueur/corps.py', '');
  assert.deepEqual(ai.codeFiles(quete).sort(), ['autre.py', 'joueur/__init__.py', 'joueur/corps.py', 'main.py', 'monde/carte.py', 'monde/outils.py']);
  const faireZip = async (n, contenu) => { const f = put(n, ''), z = require('../src/zip').createZip(f); for (const [k, v] of Object.entries(contenu)) await z.add(k, Buffer.from(v)); z.finish(); return f; };
  // un nouveau fichier va là où le code le cherche ; un chemin qui sort du dossier est refusé
  assert.deepEqual(ai.receive([put('Recu/game.js', 'import "./ennemi.js"'), put('Recu/ennemi.js', '1')], aventure).changes.map((c) => c.name).sort(), ['js/ennemi.js', 'js/game.js']);
  for (const n of ['../Secret.js', 'js/../../Secret.js', '/tmp/x.js', 'C:\\x.js', 'js//x.js']) assert.match(ai.receive([await faireZip('Recu/piege.zip', { 'index.html': 'x', [n]: 'x' })], aventure).error, /ne peut pas aller/, n);
  assert.match(ai.receive([await faireZip('Recu/exe.zip', { 'virus.exe': 'x' })], aventure).error, /ne peut pas aller/);
  put('Aventure/js/index.js', ''); fs.appendFileSync(aventure, '<script src="js/index.js"></script>'); assert.match(ai.receive([put('Recu/index.js', '2')], aventure).error, /2 fichiers/);
  await choisir(aventure); await page.click('#add'); await page.click('#add-game'); await page.waitForSelector('[aria-current=true] b:text-is("Aventure")');
  await page.click('#ai'); await page.fill('#l-demande', 'Ajoute un ennemi'); await page.click('#l-envoyer'); await text(page, 'ai-drag', 'js/lib/index.js'); await shot(page, '14.png');
  const demande = await app.evaluate(({ clipboard }) => clipboard.readText()); assert(demande.includes('js/lib/index.js') && demande.includes('un .zip'));
  await choisir(await faireZip('Recu/aventure.zip', { 'aventure-v2/js/game.js': 'import "./niveaux/un.js"', 'aventure-v2/js/niveaux/un.js': '1', '__MACOSX/x': 'x' })); await page.click('#ai-drop');
  await text(page, 'ai-changes', 'js/niveaux/un.js : nouveau fichier'); await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible');
  assert.equal(fs.readFileSync(dansAventure('js/niveaux/un.js'), 'utf8'), '1'); assert(fs.readFileSync(dansAventure('js/game.js'), 'utf8').includes('niveaux'));
  await page.click('#l-jeter'); await page.waitForSelector('#l-essai', { state: 'hidden' }); await page.click('#l-retour'); assert(!fs.existsSync(dansAventure('js/niveaux/un.js')) && fs.readFileSync(dansAventure('js/game.js'), 'utf8').includes('lib/index.js'));
  await menu('remove'); await page.waitForFunction(() => !document.getElementById('games').textContent.includes('Aventure'));

  // Atelier : la réponse est trouvée dans les téléchargements, on essaie, on garde, on retrouve une ancienne version
  const recu = path.join(dir, 'Telechargements'), etoile = put('Etoile/index.html', '<title>v1</title>'), lireEtoile = () => fs.readFileSync(etoile, 'utf8');
  put('Telechargements/index.html', 'ancien fichier, pas pour nous'); await app.evaluate(({ app: a }, d) => a.setPath('downloads', d), recu);
  await choisir(etoile); await page.click('#add'); await page.click('#add-game'); await page.waitForSelector('[aria-current=true] b:text-is("Etoile")'); await page.click('#ai');
  const demander = async (t) => { await page.fill('#l-demande', t); await page.click('#l-envoyer'); await text(page, 'dialog-title', 'Demande copiée'); await page.waitForTimeout(50); };
  await demander('Change le titre'); await text(page, 'l-attente-texte', "J'attends"); await page.waitForTimeout(3500); assert(await page.isVisible('#step-paste')); // l'ancien fichier est ignoré
  put('Telechargements/photo.png', 'x'); put('Telechargements/facture.zip', 'x'); put('Telechargements/index (1).html', '<title>v2</title>');
  await page.waitForSelector('#step-check:visible', { timeout: 9000 }); await shot(page, '15.png'); assert.equal(lireEtoile(), '<title>v1</title>'); // rien ne change sans ton accord
  await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible'); await shot(page, '16.png'); assert.equal(lireEtoile(), '<title>v2</title>');
  await page.click('#l-garder'); await page.waitForSelector('#l-essai', { state: 'hidden' }); assert(!await page.isVisible('#l-attente'));
  await demander('Ajoute un script'); await page.click('#cancel'); fs.appendFileSync(path.join(recu, 'index (1).html'), ''); put('Telechargements/index (2).html', '<title>v3</title><script src="plus.js"></script>'); put('Telechargements/plus.js', 'throw new Error("oups")');
  await page.waitForSelector('#step-check:visible', { timeout: 9000 }); await text(page, 'ai-changes', 'plus.js : nouveau fichier'); await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible');
  // une erreur pendant le jeu peut être donnée à Claude
  const [etoiles] = await Promise.all([app.waitForEvent('window'), page.click('#l-lancer')]); await etoiles.waitForLoadState(); await etoiles.waitForTimeout(300); await etoiles.close();
  await text(page, 'l-erreur-texte', 'oups'); await text(page, 'l-erreur-texte', 'plus.js, ligne 1'); await shot(page, '17.png'); await page.click('#l-corriger'); await text(page, 'dialog-title', 'Demande copiée');
  const corrige = await app.evaluate(({ clipboard }) => clipboard.readText()); assert(corrige.includes('oups') && !corrige.includes(dir) && !corrige.includes('game://')); await page.click('#cancel'); await page.click('#l-arreter'); await page.waitForSelector('#l-attente', { state: 'hidden' });
  const versions = () => page.locator('#l-versions b').allTextContents(); assert.deepEqual(await versions(), ['Version 3', 'Version 2', "Version d'origine"]); await text(page, 'l-versions', 'Change le titre');
  await page.click('#l-versions li:has-text("origine") button'); await text(page, 'l-versions', "Retour à la version d'origine"); assert.equal(lireEtoile(), '<title>v1</title>'); assert(!fs.existsSync(path.join(dir, 'Etoile/plus.js')));
  await page.click('#l-versions li:has(b:text-is("Version 3")) button'); await text(page, 'l-versions', 'Version 5'); assert(lireEtoile().includes('v3') && fs.existsSync(path.join(dir, 'Etoile/plus.js'))); await shot(page, '18.png'); // on peut aussi repartir en avant
  await page.click('#l-versions li:has(b:text-is("Version 5")) .actuelle'); await page.keyboard.press('Escape'); await page.waitForSelector('#labo', { state: 'hidden' });
  // un jeu Python qui plante
  await page.click('#games button:has-text("Casse")'); await text(page, 'ai', "Corriger l'erreur"); await page.click('#ai'); await text(page, 'l-erreur-texte', 'module_absent'); assert(!(await page.textContent('#l-erreur-texte')).includes(dir)); await page.click('#l-retour');
  await page.click('#games button:has-text("Etoile")'); await menu('remove'); await page.waitForFunction(() => !document.getElementById('games').textContent.includes('Etoile'));

  // Un .love : son code est sorti, le fichier d'origine reste intact
  const love = await faireZip('Fusee.love', { 'main.lua': 'local j = require "src.joueur"', 'src/joueur.lua': 'return 1', 'son.ogg': 'son' }), loveAvant = fs.readFileSync(love);
  await choisir(love); await page.click('#add'); await page.click('#add-game'); await page.waitForSelector('[aria-current=true] b:text-is("Fusee")');
  await page.click('#ai'); await page.click('#l-reponse'); await text(page, 'ai-drag', 'main.lua, src/joueur.lua');
  await choisir(put('Recu/joueur.lua', 'return 2')); await page.click('#ai-drop'); await text(page, 'ai-changes', 'src/joueur.lua : passe'); await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible');
  const loveDir = path.dirname(await page.textContent('#path')); assert.equal(path.basename(loveDir), 'Fusee'); assert.equal(path.basename(path.dirname(loveDir)), 'Mes jeux');
  assert.equal(fs.readFileSync(path.join(loveDir, 'src/joueur.lua'), 'utf8'), 'return 2'); assert(fs.existsSync(path.join(loveDir, 'son.ogg'))); assert(fs.readFileSync(love).equals(loveAvant));
  await page.click('#l-jeter'); await page.waitForSelector('#l-essai', { state: 'hidden' }); await page.click('#l-retour'); assert.equal(fs.readFileSync(path.join(loveDir, 'src/joueur.lua'), 'utf8'), 'return 1');
  await menu('remove'); await page.waitForFunction(() => !document.getElementById('games').textContent.includes('Fusee'));

  // IA avec des fichiers : choisis, déposés, ajoutés, puis annulés
  const pong = fs.readFileSync(g.Pong, 'utf8'), pongJs = fs.readFileSync(path.join(dir, 'Pong/a.js'), 'utf8');
  const give = (...files) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: p }); }, files);
  await page.click('#games button:has-text("Pong")'); await page.click('#ai'); await page.click('#l-reponse');
  await text(page, 'ai-drag', 'index.html, a.js');
  await give(put('Recu/jeu.zip', 'x')); await page.click('#ai-drop'); await text(page, 'dialog-error', '.zip');
  await give(put('Recu/virus.exe', 'x')); await page.click('#ai-drop'); await text(page, 'dialog-error', 'ne peut pas aller');
  await give(g.Pong); await page.click('#ai-drop'); await text(page, 'dialog-error', 'même fichier');
  const files = [put('Recu/index (1).html', pong + '<!-- v2 -->'), put('Recu/a.js', pongJs + '// v2'), put('Recu/son.mp3', 'son')];
  const box = await page.locator('#ai-drop').boundingBox(), cdp = await page.context().newCDPSession(page);
  for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp.send('Input.dispatchDragEvent', { type, x: box.x + 50, y: box.y + 20, data: { items: [], files, dragOperationsMask: 1 } });
  await text(page, 'ai-changes', 'son.mp3 : nouveau fichier'); await shot(page, '12.png');
  assert.equal(fs.readFileSync(g.Pong, 'utf8'), pong);
  await page.click('#ai-apply'); await page.waitForSelector('#l-essai:visible');
  assert(fs.readFileSync(g.Pong, 'utf8').includes('v2') && fs.readFileSync(path.join(dir, 'Pong/a.js'), 'utf8').includes('v2') && fs.existsSync(path.join(dir, 'Pong/son.mp3')));
  await page.click('#l-jeter'); await page.waitForSelector('#l-essai', { state: 'hidden' }); await page.click('#l-retour');
  assert.equal(fs.readFileSync(g.Pong, 'utf8'), pong); assert.equal(fs.readFileSync(path.join(dir, 'Pong/a.js'), 'utf8'), pongJs); assert(!fs.existsSync(path.join(dir, 'Pong/son.mp3')));
  assert.equal(ai.receive([put('Recu/labyrinthe_niveau2.py', 'x=1')], g.Labyrinthe).changes[0].name, 'main.py');
  assert.deepEqual(ai.receive([put('Recu/a-1.js', '1'), put('Recu/niveau-2.json', '{}')], g.Pong).changes.map((c) => c.name), ['a.js', 'niveau-2.json']);
  await app.evaluate(({ ipcMain, webContents }) => { global.drags = []; webContents.getAllWebContents()[0].startDrag = (d) => global.drags.push(d.files.length); });
  await page.click('#ai'); await page.click('#l-reponse');
  await page.evaluate(() => document.getElementById('ai-drag').dispatchEvent(new DragEvent('dragstart', { cancelable: true, bubbles: true })));
  await page.waitForTimeout(200); assert.deepEqual(await app.evaluate(() => global.drags), [2]);
  await page.click('#cancel'); await page.click('#l-retour');
  await page.click('#ai-home'); await page.click('#ai-skip');
  await give(files[1]); await page.click('#ai-drop'); await text(page, 'dialog-error', 'il faut un fichier .html');
  await give(files[0], files[1]); await page.click('#ai-drop'); await page.fill('#ai-title', 'Pong deux'); await page.click('#ai-apply');
  await text(page, 'games', 'Pong deux'); assert(fs.existsSync(path.join(path.dirname(await page.textContent('#path')), 'a.js')));
  await menu('remove'); await page.waitForFunction(() => !document.getElementById('games').textContent.includes('Pong deux'));

  // Bouton IA : créer un jeu de zéro
  await page.click('#ai-home'); await page.click('[data-centre=modifier]'); await text(page, 'i-jeux', 'Le Labyrinthe'); await shot(page, '9.png');
  assert(await page.isVisible('#i-jeux li:has(b:text-is("Natif")) small:text-is("Programme fermé")'));
  await page.click('[data-centre=creer]'); await page.click('#i-options button:text-is("Sons")'); await page.fill('#ai-request', 'Un jeu de course'); await page.click('#i-creer .fort');
  await text(page, 'dialog-title', 'Demande copiée');
  assert((await app.evaluate(({ clipboard }) => clipboard.readText())).includes('Un jeu de course\n\nAjoute aussi : des sons.'));
  await page.click('#dialog summary'); await page.click('#ai-read'); await text(page, 'dialog-error', "C'est ta demande");
  await clip('bonjour'); await page.click('#ai-read'); await text(page, 'dialog-error', "pas un jeu HTML");
  await clip('Voici :\n```html\n<!doctype html><title>Course</title>\n```');
  await page.click('#ai-read'); await page.fill('#ai-title', '../Course: 1'); await shot(page, '10.png'); await page.click('#ai-apply');
  await text(page, 'games', 'Course'); await text(page, 'play', 'Jouer');
  const madeAt = await page.textContent('#path');
  assert.equal(path.basename(path.dirname(path.dirname(madeAt))), 'Mes jeux'); assert(madeAt.startsWith(dir) && fs.existsSync(madeAt));
  await menu('remove'); await page.waitForFunction(() => !document.getElementById('games').textContent.includes('Course'));

  // Appli installée, site, groupe
  const appli = put('Applications/Sous-dossier/Discorde.sh', '#!/bin/sh\necho x >> "$HOME/ok-appli"\nsleep 1\n');
  put('Applications/Uninstall Discorde.sh', '');
  const apps = require('../src/apps');
  assert.deepEqual((await apps.scan({ dirs: [path.join(dir, 'Applications'), '/absent'], ext: ['.sh'] })), [{ name: 'Discorde', path: appli }]);
  await app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = async (u) => { global.opened.push(u); }; });
  await page.click('#add'); await shot(page, '3.png'); await page.click('#add-app');
  await page.fill('#app-search', 'disco'); await page.click('#app-list button:has-text("Discorde")');
  await text(page, 'play', 'Ouvrir');
  await page.click('#add'); await page.click('#add-site');
  for (const bad of ['', 'javascript:alert(1)', 'file:///etc/passwd', 'pas une adresse']) {
    await page.fill('#site-url', bad); await page.click('#step-site .primary'); await text(page, 'dialog-error', 'pas valable');
    await page.evaluate(() => { document.getElementById('dialog-error').textContent = ''; });
  }
  await page.fill('#site-url', 'www.youtube.com'); await page.click('#step-site .primary');
  await text(page, 'games', 'youtube.com'); await page.click('#play');
  await page.click('#add'); await page.click('#add-group');
  await page.click('#step-group .primary'); await text(page, 'dialog-error', 'Coche');
  await page.fill('#group-name', 'Soirée gaming');
  for (const n of ['Discorde', 'youtube.com', 'Snake']) await page.check(`#group-list label:has-text("${n}") input`);
  await shot(page, '4.png');
  fs.unlinkSync(path.join(dir, 'ok-js'));
  await page.click('#step-group .primary'); await text(page, 'play', 'Tout lancer'); await shot(page, '5.png');
  await page.click('#play');
  await page.waitForFunction(() => [...document.querySelectorAll('#games span')].filter((s) => s.textContent === 'En cours').length === 2);
  await page.waitForFunction(() => ![...document.querySelectorAll('#games span')].some((s) => s.textContent === 'En cours'));
  assert(fs.existsSync(path.join(dir, 'ok-js')) && fs.existsSync(path.join(dir, 'ok-appli')));
  assert.deepEqual(await app.evaluate(() => global.opened), ['https://www.youtube.com/', 'https://www.youtube.com/']);
  await page.click('#edit'); await page.uncheck('#group-list label:has-text("Snake") input'); await page.click('#step-group .primary');
  await page.waitForFunction(() => !document.getElementById('tagline').textContent.includes('Snake'));
  await page.click('#games button:has-text("Discorde")'); await page.click('#more'); await page.selectOption('#category', 'jeux'); await page.keyboard.press('Escape'); await text(page, 'play', 'Jouer');
  await menu('remove');
  await page.click('#games button:has-text("Soirée")'); await text(page, 'tagline', 'ensemble : youtube.com.');

  await page.click('#games li:first-child button'); await menu('remove');
  await page.waitForFunction((n) => document.querySelectorAll('#games li').length === n, Object.keys(g).length + 4);
  assert(fs.existsSync(g.Natif));
  await app.close();
  app = await start(); page = await require('./fenetre')(app); await page.waitForFunction(() => document.getElementById('library').textContent); await page.click('[data-tab=tout]');
  await text(page, 'games', 'Le Labyrinthe'); await text(page, 'games', 'Soirée gaming');
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('OK');
})().catch(async (e) => { console.error(e); for (const p of global.pages || []) console.error(await p.evaluate(() => document.body.innerText).catch(() => '')); process.exit(1); });
