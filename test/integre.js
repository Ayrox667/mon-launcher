// Applis incluses dans le launcher : dessin partagé, jeu publié, modification par l'IA, retrait et retour.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-i-')), f = (n) => path.join(dir, n), root = process.env.APPLI || path.join(__dirname, '..');
  const start = () => _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${dir}/data`, root] });
  let app = await start(), page = await app.firstWindow(); page.setDefaultTimeout(6000); await page.waitForFunction(() => typeof current !== 'undefined' && current.config);
  const text = (id, t) => page.waitForFunction(([i, v]) => document.getElementById(i).textContent.includes(v), [id, t], { timeout: 8000 });
  const lance = async (name) => { await page.click(`#games button:has(b:text-is("${name}"))`); const [w] = await Promise.all([app.waitForEvent('window'), page.click('#play')]); w.setDefaultTimeout(6000); await w.waitForLoadState(); return w; };
  await page.click('#rail [data-tab=tout]'); await text('games', 'Mon Studio Pixel'); assert.equal(await page.locator('#games li').count(), 3); await page.evaluate(async () => { for (const g of (await launcher.state()).games) await launcher.ranger(g.id, 'deux'); }); // Office et Cartes sont dans Travail
  await text('games', 'Cartes de révision'); assert.equal(await page.locator('#games li').count(), 8);
  // Dessin -> jeu -> launcher
  let w = await lance('Mon Studio Pixel'); await w.click('text=Nouveau dessin'); await w.click('text=16 × 16'); await w.fill('#title', 'Robot'); const r = await w.locator('#board').boundingBox(); await w.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await w.click('#send'); await w.waitForSelector('#toast:has-text("Ajouté")'); await w.close();
  w = await lance('Mon Créateur de jeux'); await w.click("text=Ouvrir l'exemple"); await w.click('#parts >> text=Héros'); await w.click('#look'); await w.click('.pics button:has-text("Robot")'); await w.waitForFunction(() => game.images.P?.frames === 1);
  await w.click('#share'); await w.click('dialog >> text=Mettre dans mon launcher'); await w.waitForSelector('#toast:has-text("maintenant dans ton launcher")'); await text('games', 'La vallée des pièces');
  await w.waitForTimeout(400); await w.click('#share'); await w.click('dialog >> text=Mettre dans mon launcher'); await w.waitForSelector('#toast:has-text("à jour")'); assert.equal(await page.locator('#games li').count(), 9); await w.close();
  w = await lance('La vallée des pièces'); await w.waitForFunction(() => document.querySelector('canvas')); assert.equal(await w.evaluate(() => typeof window.atelier), 'undefined'); await w.close(); // un jeu n'a pas accès au pont
  await text('play', 'Jouer'); assert(fs.existsSync(f('Documents/Mes jeux/La vallée des pièces/index.html')) || fs.existsSync(f('Mes jeux/La vallée des pièces/index.html')));
  // Office : document, puis modification par l'IA
  w = await lance('Mon Office'); await w.click('[data-new=texte]'); await w.fill('#title', 'Lettre'); await w.click('#page'); await w.keyboard.type('Bonjour'); await w.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré'); await w.close();
  await text('play', 'Ouvrir'); await page.click('#ai'); await page.click('#l-reponse'); await text('ai-drag', 'Mon Office.html');
  const orig = fs.readFileSync(path.join(__dirname, '../src/inclus/office.html'), 'utf8'); fs.writeFileSync(f('Mon Office (1).html'), orig.replace('<h1>Mon Office</h1>', '<h1>Mon Bureau</h1>'));
  assert.notEqual(orig, fs.readFileSync(f('Mon Office (1).html'), 'utf8'));
  await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, f('Mon Office (1).html')); await page.click('#ai-drop'); await page.click('#ai-apply'); await page.click('#l-garder'); await page.click('#l-retour'); await page.click('#more'); await page.waitForSelector('#undo:visible'); await page.keyboard.press('Escape');
  w = await lance('Mon Office'); await w.waitForSelector('text=Mon Bureau'); await w.waitForSelector('#docs >> text=Lettre'); await w.close(); await text('play', 'Ouvrir');
  await app.close(); app = await start(); page = await app.firstWindow(); page.setDefaultTimeout(6000); await page.waitForFunction(() => typeof current !== 'undefined' && current.config); await page.click('[data-tab=tout]'); await text('games', 'La vallée'); assert.equal(await page.locator('#games li').count(), 9);
  await page.click('#games button:has(b:text-is("Mon Office"))'); await page.click('#more'); await page.click('#undo'); await page.waitForSelector('#undo', { state: 'hidden' }); await text('games', 'Incluse');
  w = await lance('Mon Office'); await w.waitForSelector('#docs >> text=Lettre'); assert.equal(await w.locator('h1').textContent(), 'Mon Office'); await w.close(); await text('play', 'Ouvrir');
  // Retirer, puis remettre : les documents sont toujours là
  await page.click('#more'); await page.click('#remove'); await page.waitForFunction(() => document.querySelectorAll('#games li').length === 8);
  await app.close(); app = await start(); page = await app.firstWindow(); page.setDefaultTimeout(6000); await page.waitForFunction(() => typeof current !== 'undefined' && current.config); await page.click('[data-tab=tout]'); await text('games', 'La vallée'); assert.equal(await page.locator('#games li').count(), 8);
  await page.click('#add'); await page.click('#add-inclus'); await page.waitForSelector('body[data-espace=travail] .tile:has(b:text-is("Mon Office"))'); // remis à sa place, dans Travail
  w = await lance('Mon Office'); await w.waitForSelector('#docs >> text=Lettre'); await app.close();
  fs.rmSync(dir, { recursive: true, force: true }); console.log('OK intégré');
})().catch((e) => { console.error(e); process.exit(1); });
