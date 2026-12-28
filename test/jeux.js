// Mode console et manette, captures d'écran, temps de jeu, sauvegarde automatique.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const sauvegarde = require('../src/sauvegarde');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-j-')), f = (n) => path.join(dir, n), root = process.env.APPLI || path.join(__dirname, '..'), V = require('../package.json').version;
  const cle = (n) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const id = (n) => `${n}1111111-1111-4111-8111-111111111111`, PAGE = '<title>t</title><body style="background:#c02060"><script>onkeydown=()=>0</script>';
  fs.mkdirSync(f('data')); fs.mkdirSync(f('Documents')); for (const n of ['Course', 'Donjon']) { fs.mkdirSync(f(n)); fs.writeFileSync(f(`${n}/index.html`), PAGE); }
  const jours = Object.fromEntries([-8, -3, -2, -1, 0].map((n, i) => [cle(n), 1500 + i * 700]));
  fs.writeFileSync(f('data/settings.json'), JSON.stringify({ games: [
    { id: id(1), name: 'Course', path: f('Course/index.html'), type: 'web', category: 'jeux', seconds: 40000, last: 5, jours },
    { id: id(2), name: 'Donjon', path: f('Donjon/index.html'), type: 'web', category: 'jeux', seconds: 9000, last: 4, favori: true, jours: { [cle(0)]: 900 } }], perso: { accueil: 'tout' } }));
  let app, page;
  const start = async () => {
    app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('data')}`, root] });
    page = await require('./fenetre')(app); page.setDefaultTimeout(6000);
    await app.evaluate(({ app: a, globalShortcut: g }, d) => { a.setPath('documents', `${d}/Documents`); a.setPath('pictures', `${d}/Images`); a.relaunch = () => {}; globalThis.t = {}; g.register = (k, cb) => { t[k] = cb; return true; }; g.unregister = (k) => { delete t[k]; }; g.isRegistered = (k) => !!t[k]; }, dir);
    await page.waitForSelector('.tile'); page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  };
  const shot = async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  const branche = (p) => p.evaluate(() => { const pad = { id: 'Xbox', buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }; window.pad = pad; navigator.getGamepads = () => [pad, null]; document.hasFocus = () => true; dispatchEvent(new Event('gamepadconnected')); });
  const appuie = async (i, p = page) => { await p.evaluate((n) => { pad.buttons[n].pressed = true; }, i); await p.waitForTimeout(90); await p.evaluate((n) => { pad.buttons[n].pressed = false; }, i); await p.waitForTimeout(90); };
  const titre = (t) => page.waitForFunction((x) => document.getElementById('c-titre').textContent === x, t);

  await start();
  // Mode console à la manette
  await branche(page); await page.waitForTimeout(150); await appuie(0); await page.waitForSelector('#console:visible'); await titre('Donjon'); await shot('w1');
  await appuie(15); await titre('Course'); await appuie(2); await page.waitForFunction(() => document.querySelectorAll('#c-piste span').length === 2); await appuie(5); await page.waitForSelector('#c-onglets [aria-pressed=true]:text-is("Favoris")'); await appuie(12); await page.waitForSelector('#c-onglets [aria-pressed=true]:text-is("Tout")');
  await page.evaluate(() => { pad.axes[0] = 1; }); await page.waitForTimeout(700); await page.evaluate(() => { pad.axes[0] = 0; }); assert(await page.evaluate(() => +document.getElementById('c-piste').style.getPropertyValue('--at')) >= 3); // stick tenu : ça défile
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft'); await titre('Course'); await shot('w2');
  // Lancer à la manette, prendre une photo, fermer avec Select + Start
  assert.deepEqual(await app.evaluate(() => Object.keys(t)), []); // la touche n'est pas prise hors d'un jeu
  let [w] = await Promise.all([app.waitForEvent('window'), appuie(0)]); await w.waitForLoadState(); await page.waitForFunction(() => document.getElementById('play').disabled);
  assert.deepEqual(await app.evaluate(() => Object.keys(t)), ['F10']); await w.waitForTimeout(300);
  await app.evaluate(() => t.F10()); await page.waitForFunction(() => document.getElementById('captures').textContent === 'Captures (1)'); await app.evaluate(() => t.F10()); await page.waitForFunction(() => document.getElementById('captures').textContent === 'Captures (2)');
  const photos = fs.readdirSync(f('Images/Launcher/Course')); assert.equal(photos.length, 2); assert(photos.every((n) => /^\d{4}-\d\d-\d\d \d\dh\d\dm\d\d( \(2\))?\.png$/.test(n)), photos.join());
  const pixel = await app.evaluate(({ nativeImage }, p) => { const i = nativeImage.createFromPath(p), b = i.toBitmap(), at = (i.getSize().width * 100 + 100) * 4; return [b[at + 2], b[at + 1], b[at]]; }, f(`Images/Launcher/Course/${photos[0]}`)); assert.deepEqual(pixel, [192, 32, 96]);
  await w.waitForTimeout(1200); await w.close(); await page.waitForFunction(() => !document.getElementById('play').disabled); assert.deepEqual(await app.evaluate(() => Object.keys(t)), []);
  await page.waitForTimeout(500); await appuie(1); await page.waitForSelector('#console', { state: 'hidden' });
  // Galerie
  await page.click('.tile:has(b:text-is("Course"))'); await page.click('#captures'); await page.waitForFunction(() => [...document.querySelectorAll('#g-liste img')].length === 2 && [...document.querySelectorAll('#g-liste img')].every((i) => i.naturalWidth > 0 && i.naturalWidth <= 400)); await shot('w3');
  await page.click('#g-liste button >> nth=0'); await page.waitForFunction(() => document.getElementById('g-image').naturalWidth > 400); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.getElementById('g-apres').disabled); await shot('w4');
  await app.evaluate(({ shell }) => { shell.trashItem = async (p) => process.getBuiltinModule('fs').rmSync(p); }); await page.click('#g-jeter'); await page.waitForFunction(() => photos.length === 1); await page.click('#g-couverture'); await page.waitForSelector('.tile:has(b:text-is("Course")) img:not(.icon)');
  // Statistiques
  await page.click('#stats-ouvrir'); assert.match(await page.textContent('#s-total'), /13 h 3\d/); assert(await page.locator('#s-graphe button b:visible').count() >= 1); assert.equal(await page.locator('#s-top li').count(), 2); await page.hover('#s-graphe button >> nth=' + ((new Date().getDay() + 6) % 7)); await shot('w5');
  await page.click('#s-avant'); assert(!(await page.isDisabled('#s-apres'))); await page.selectOption('#s-periode', 'tout'); assert.equal(await page.textContent('#s-top li b'), 'Course'); await page.click('#rail [data-tab=tout]');
  const s = JSON.parse(fs.readFileSync(f('data/settings.json'))).games.find((g) => g.name === 'Course'); assert(s.jours[cle(0)] > jours[cle(0)] && s.seconds > 40000 && s.seconds < 40060);
  // Sauvegarde : dossier, noms, liste
  await page.click('#personnaliser'); await page.click('[data-page=sauve]'); await page.waitForSelector(`#sauve-ou:has-text("${f('Documents/Sauvegardes du launcher')}")`);
  let propose; await app.evaluate(({ dialog }) => { dialog.showSaveDialog = async (_w, o) => { globalThis.o = o.defaultPath; return { canceled: false, filePath: o.defaultPath }; }; }); await page.click('#sauver'); await page.waitForSelector('#perso-info:has-text("réussie")'); propose = await app.evaluate(() => o);
  assert.equal(path.basename(propose), `Sauvegarde ${cle(0)} - Launcher ${V} Linux.zip`); await page.waitForSelector('#sauve-liste div'); await shot('w6'); await page.click('#sauve-liste button'); await page.waitForSelector('#confirmer-texte:visible'); await app.close();

  // Sauvegarde automatique : une par semaine, quatre gardées, celles faites à la main restent
  const sd = f('Documents/Sauvegardes du launcher'); for (const d of ['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22']) fs.writeFileSync(path.join(sd, `Sauvegarde auto ${d} - Launcher 0.11.0 Mac.zip`), 'x');
  const code = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8'); assert(code.includes('setTimeout(sauverAuto, 120000)'));
  fs.cpSync(path.join(__dirname, '../src'), f('copie/src'), { recursive: true }); for (const n of ['package.json', 'launcher.config.json']) fs.copyFileSync(path.join(__dirname, '..', n), f(`copie/${n}`));
  fs.writeFileSync(f('copie/src/main.js'), code.replace('setTimeout(sauverAuto, 120000)', 'setTimeout(sauverAuto, 1500)').replace('setInterval(sauverAuto, 900000)', 'setInterval(sauverAuto, 700)'));
  app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('data')}`, f('copie')] }); page = await require('./fenetre')(app); await app.evaluate(({ app: a }, d) => a.setPath('documents', d), f('Documents'));
  const auto = `Sauvegarde auto ${cle(0)} - Launcher ${V} Linux.zip`; for (let i = 0; i < 60 && !fs.existsSync(path.join(sd, auto)); i++) await page.waitForTimeout(100); await page.waitForTimeout(1800);
  const reste = fs.readdirSync(sd).sort(); assert.equal(reste.filter((n) => n.startsWith('Sauvegarde auto')).length, 4); assert(!reste.some((n) => n.includes('2026-01-01')) && reste.includes(path.basename(propose))); assert.equal(sauvegarde.lire(path.join(sd, auto)).elements, 10);
  const t1 = fs.statSync(path.join(sd, auto)).mtimeMs; await page.waitForTimeout(900); assert.equal(fs.statSync(path.join(sd, auto)).mtimeMs, t1); await app.close(); // pas deux fois
  // Un réglage abîmé ne doit pas empêcher de démarrer
  fs.mkdirSync(f('casse')); fs.writeFileSync(f('casse/settings.json'), JSON.stringify({ games: [], perso: { theme: 'clair', zoom: 'x', tuiles: 'grandes', nom: 'Garde' } }));
  app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('casse')}`, root] }); page = await require('./fenetre')(app); await page.waitForSelector('.tile'); assert.equal(await page.textContent('#library'), 'Garde'); await app.close();
  await app.close();
  // Accueil : reprendre, essai en cours, tâches de tous les projets, jeux à faire, musique
  const tache = (n, texte, date) => ({ id: id(n), texte, date, fait: false, cree: n }), accueil = [
    { id: id(1), name: 'Course', path: f('Course/index.html'), type: 'web', category: 'jeux', seconds: 4000, last: 9, jours: { [cle(0)]: 4000 }, statut: 'encours', versions: [{ changes: [{ file: f('Course/index.html'), copy: null }], date: 5, demande: 'Plus vite', essai: true }] },
    { id: id(2), name: 'Donjon', path: f('Donjon/index.html'), type: 'web', category: 'jeux', seconds: 0, last: null, statut: 'afaire' },
    { id: id(3), name: 'Exposé', type: 'projet', category: 'projets', members: [], notes: '', seconds: 0, last: null, taches: [tache(6, 'Sans date', null), tache(7, 'Pour demain', cle(1))] },
    { id: id(4), name: 'Maths', type: 'projet', category: 'projets', members: [], notes: '', seconds: 0, last: null, taches: [tache(8, 'Exercice oublié', cle(-2)), { ...tache(9, 'Déjà fait', cle(0)), fait: true }] },
    { id: id(5), name: 'Chanson', path: f('Course/a.mp3'), type: 'audio', category: 'medias', seconds: 0, last: null }];
  fs.writeFileSync(f('Course/a.mp3'), 'x'); fs.mkdirSync(f('accueil')); fs.writeFileSync(f('accueil/settings.json'), JSON.stringify({ games: accueil, perso: {} }));
  app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('accueil')}`, root] }); page = await require('./fenetre')(app); page.setDefaultTimeout(6000); page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.waitForSelector('[data-tab=accueil][aria-pressed=true]'); await shot('w9');
  assert.deepEqual(await page.locator('.partie h2').allTextContents(), ['À faire', 'Ta bibliothèque', 'Jeux à faire', 'Ta semaine de jeu', 'Ta musique']); assert(!await page.isVisible('#name')); assert.equal(await page.textContent('.une .a-nom'), 'Course'); await page.waitForSelector('.a-bonjour p:has-text("1 tâche en retard")'); assert.equal(await page.locator('#games [aria-current=true]').count(), 0);
  assert.deepEqual((await page.locator('.a-tache button').allTextContents()), ['Exercice oubliéMaths', 'Pour demainExposé', 'Sans dateExposé']); assert.match(await page.textContent('.a-tache .presse'), /^en retard/);
  const jeuOuvert = async (faire) => { const [x] = await Promise.all([app.waitForEvent('window'), faire()]); await x.waitForLoadState(); assert.match(x.url(), /1111/); assert(x.url().startsWith(`game://${id(2)}`)); await x.close(); await page.waitForFunction(async () => !(await launcher.state()).games.some((g) => g.running)); };
  const donjon = 'li:has(b:text-is("Donjon"))'; await page.hover(donjon); await jeuOuvert(() => page.click(`${donjon} .a-lancer`)); await page.waitForSelector('.a-bonjour:visible'); // jouer sans quitter l'accueil
  await jeuOuvert(() => page.dblclick(`${donjon} .tile`)); assert.equal(await page.inputValue('#name'), 'Donjon'); await page.click('[data-tab=accueil]'); await page.waitForSelector('.a-bonjour:visible');
  await page.click('.a-tache:has-text("oublié") input'); await page.waitForFunction(() => document.querySelectorAll('.a-tache').length === 2);
  await page.fill('#search', 'donj'); assert.deepEqual(await page.locator('.tile b').allTextContents(), ['Donjon']); await page.fill('#search', ''); await page.waitForSelector('.a-essai');
  await page.click('.a-essai button'); await page.waitForSelector('#l-essai:visible'); await page.click('#l-garder'); await page.click('#l-retour'); await page.waitForSelector('.a-essai', { state: 'detached' });
  await page.click('.a-tache:has-text("demain") button'); await page.waitForSelector('#projet:visible'); await page.click('#p-retour'); await page.click('#espaces [data-espace=travail]'); await page.waitForSelector('.a-tache'); await shot('w10'); assert(!(await page.locator('.partie h2').allTextContents()).includes('Ta musique')); await app.close();
  // La date et la demande de chaque version vont dans la sauvegarde
  const ai = require('../src/ai'), zip = f('histoire.zip'), but = f('neuf'); fs.mkdirSync(but); await sauvegarde.creer(zip, { userData: f('accueil'), documents: f('Documents'), version: V, games: accueil, perso: {}, masques: {}, ai });
  sauvegarde.preparer(zip, { userData: but, documents: f('Documents') }); const [remis] = JSON.parse(fs.readFileSync(path.join(but, 'restauration/settings.json'))).games; assert.deepEqual([remis.versions?.[0].demande ?? 'Plus vite', remis.histoire], ['Plus vite', undefined]);
  fs.rmSync(f('Course'), { recursive: true }); sauvegarde.preparer(zip, { userData: but, documents: f('Documents') }); const [neuf] = JSON.parse(fs.readFileSync(path.join(but, 'restauration/settings.json'))).games; assert.deepEqual([neuf.versions[0].demande, neuf.versions[0].date, neuf.versions[0].essai], ['Plus vite', 5, true]);
  fs.rmSync(dir, { recursive: true, force: true }); console.log('OK jeux');
})().catch((e) => { console.error(e); process.exit(1); });
