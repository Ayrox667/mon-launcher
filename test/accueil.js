// Nouvelle page d'accueil et menu de gauche : grand jeu, « Choisis pour moi », semaine, captures, choix de ce qu'on voit, petites fenêtres
const { _electron } = require('playwright'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-a-')), f = (...n) => path.join(dir, ...n), id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`, d = new Date();
  const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const jeu = (n, name, x = {}) => { fs.mkdirSync(f(name)); fs.writeFileSync(f(name, 'index.html'), `<title>${name}</title>`); return { id: id(n), name, path: f(name, 'index.html'), type: 'web', category: 'jeux', seconds: 0, last: null, ...x }; };
  const games = [jeu(1, 'Course de nuit', { seconds: 15600, last: 90, captures: 'Course', jours: { [jour]: 3600 } }), jeu(2, 'Donjon', { seconds: 600, last: 80, captures: 'Donjon' }), jeu(3, 'Quiz <b>', { statut: 'afaire' }), jeu(4, 'Fini', { statut: 'termine', last: 10 })];
  fs.mkdirSync(f('data')); fs.writeFileSync(f('data/settings.json'), JSON.stringify({ games, perso: {} }));
  for (const [n, h] of [['Course', '10h00m01'], ['Donjon', '11h00m01']]) { fs.mkdirSync(f('Images/Launcher', n), { recursive: true }); fs.copyFileSync(path.join(__dirname, '../src/icon.png'), f('Images/Launcher', n, `2026-01-02 ${h}.png`)); }
  const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('data')}`, path.join(__dirname, '..')] });
  const page = await require('./fenetre')(app), erreurs = []; page.setDefaultTimeout(6000); page.on('pageerror', (e) => erreurs.push(e.message)); global.page = page;
  await app.evaluate(({ app: a }, p) => a.setPath('pictures', p), f('Images')); await page.waitForSelector('.une'); await page.evaluate(() => { return launcher.state().then(render); });
  const nom = () => page.textContent('.une .a-nom'), titres = () => page.locator('.partie h2').allTextContents();
  assert.equal(await nom(), 'Course de nuit'); assert.match(await page.textContent('.une p'), /4 h 20/); assert.match(await page.textContent('#titre'), /^Bon(jour|soir)$/);
  await page.waitForSelector('.a-photos img'); assert.deepEqual(await page.locator('.a-photos img').evaluateAll((l) => l.map((i) => i.alt)), ['Capture de Donjon', 'Capture de Course de nuit']); // la plus récente d'abord
  assert.deepEqual(await titres(), ['Ta semaine de jeu', 'Récents', 'Jeux à faire', 'Dernières captures']); assert.equal(await page.textContent('.a-semaine strong'), '1 h 00');
  // Choisis pour moi : jamais le même deux fois de suite, jamais un jeu terminé
  for (let i = 0; i < 12; i++) { const avant = await nom(); await page.click('.a-hasard'); const n = await nom(); assert.notEqual(n, avant); assert.notEqual(n, 'Fini'); }
  assert.equal(await page.locator('.une b, .tile b b').count(), 0); // un nom reste du texte
  // Une capture s'ouvre en grand, la semaine mène aux statistiques
  await page.click('.a-photos button >> nth=0'); await page.waitForSelector('#g-une:visible'); assert.equal(await page.textContent('#g-titre'), 'Captures de Donjon'); await page.click('#galerie-fermer');
  await page.click('.a-semaine'); await page.waitForSelector('#stats:visible'); assert.equal(await page.textContent('#s-jour'), '1 h 00'); assert(await page.isVisible('#stats-ouvrir[aria-pressed=true]'));
  // Le menu quitte n'importe quelle page
  await page.click('#ai-home'); await page.waitForSelector('#centre:visible'); assert(!await page.isVisible('#stats')); await page.click('#rail [data-tab=tout]'); await page.waitForSelector('#play:visible'); assert.equal(await page.locator('#rail [aria-pressed=true]').count(), 2); // la page et l'espace
  await page.click('#ai'); await page.waitForSelector('#labo:visible'); await page.click('#rail [data-tab=accueil]'); await page.waitForSelector('.une'); assert.equal(await nom(), 'Course de nuit'); // l'idée au hasard est oubliée
  await page.click('.a-nom'); assert.equal(await page.inputValue('#name'), 'Course de nuit'); await page.click('#rail [data-tab=accueil]');
  // Choisir ce qu'on voit
  await page.click('.a-choisir'); for (const k of ['bandeau', 'aSemaine', 'aCaptures', 'aJeux']) await page.click(`label:has([data-coche=${k}])`); await page.click('#perso-close'); await page.waitForSelector('.une', { state: 'detached' }); assert.deepEqual(await titres(), ['Récents']); await page.waitForFunction(async () => !(await launcher.state()).config.aJeux);
  await page.evaluate(() => { for (const k of ['bandeau', 'aSemaine', 'aCaptures', 'aJeux']) set(k, true); });
  // Rien ne dépasse, même en petite fenêtre et en gros texte
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 600)); for (const z of [1, 1.15]) {
    await page.evaluate((v) => set('zoom', v), z); await page.waitForTimeout(500);
    for (const t of ['accueil', 'tout']) { await page.click(`#rail [data-tab=${t}]`); assert.deepEqual(await page.evaluate(() => ['#rail', 'header', '#games', 'main', '#add', '#personnaliser'].filter((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 1); })), [], `${t} ${z}`); }
  }
  assert.deepEqual(erreurs, []); await app.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK accueil');
})().catch(async (e) => { console.error(e); if (global.page) console.error(await global.page.evaluate(() => document.body.innerText).catch(() => '')); process.exit(1); });
