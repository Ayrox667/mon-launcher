// Personnalisation, favoris, récents, recherche rapide, sauvegarde et remise en place sur un autre ordinateur.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { openZip, createZip } = require('../src/zip'), sauvegarde = require('../src/sauvegarde');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-p-')), f = (n) => path.join(dir, n), root = process.env.APPLI || path.join(__dirname, '..');
  let app, page;
  const start = async (pc) => {
    fs.mkdirSync(f(`${pc}/Documents`), { recursive: true });
    app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: f(pc) }, args: ['--no-sandbox', `--user-data-dir=${f(`${pc}/data`)}`, root] });
    page = await require('./fenetre')(app); page.setDefaultTimeout(6000);
    await app.evaluate(({ app: a }, d) => { a.setPath('documents', d); a.relaunch = () => {}; }, f(`${pc}/Documents`));
    await page.waitForSelector('.tile'); await page.click('[data-tab=tout]');
  };
  const pick = (p, save) => app.evaluate(({ dialog }, [x, s]) => { if (s) dialog.showSaveDialog = async () => ({ canceled: false, filePath: x }); else dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [x] }); }, [p, save]);
  const shot = async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  const est = (sel, k, v) => page.waitForFunction(([s, p, x]) => getComputedStyle(document.querySelector(s))[p] === x, [sel, k, v]);
  const names = () => page.locator('.tile b').allTextContents();
  const lance = async (name) => { await page.click(`.tile:has(b:text-is("${name}"))`); const [w] = await Promise.all([app.waitForEvent('window'), page.click('#play')]); w.setDefaultTimeout(6000); await w.waitForLoadState(); return w; };
  const radio = (k, v) => page.click(`label:has([name=${k}][value="${v}"])`);

  await start('a');
  await page.evaluate(async () => { for (const g of (await launcher.state()).games) await launcher.ranger(g.id, 'deux'); });
  // Personnaliser
  await page.click('#personnaliser'); await shot('p1');
  await est('body', 'backgroundColor', 'rgb(15, 18, 21)'); await radio('theme', 'light'); await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(243, 245, 247)');
  await est('#play', 'backgroundColor', 'rgb(32, 38, 44)'); // le neutre clair devient foncé pour rester visible
  await page.click('[data-couleur="#4c8df6"]'); await est('#play', 'backgroundColor', 'rgb(76, 141, 246)'); await shot('p2');
  await page.click('[data-page=biblio]'); await radio('forme', 'affiche'); await radio('tuiles', 'grandes'); await radio('tri', 'nom'); await shot('p3');
  assert.deepEqual(await names(), ['Cartes de révision', 'Mini-jeux', 'Mon Créateur de jeux', 'Mon Montage', 'Mon Office', 'Mon PDF', 'Mon Studio Pixel', 'Mon Tableau']);
  await page.click('label:has([data-coche=noms])'); await est('.tile b', 'display', 'none'); await page.click('label:has([data-coche=noms])');
  await page.click('[data-page=accueil]'); await page.click('label:has([data-coche=bandeau])'); await page.waitForFunction(async () => (await launcher.state()).config.bandeau === false); await shot('p4');
  await page.click('[data-page=identite]'); await page.fill('#nom', 'Mon coin'); await page.waitForFunction(() => document.getElementById('library').textContent === 'Mon coin'); await shot('p5');
  await page.click('[data-page=usage]'); assert.equal(await page.locator('#touche option').count(), 4); await shot('p6');
  await page.click('[data-page=sauve]'); await shot('p7'); await page.waitForTimeout(300); await page.click('#perso-close');
  // Favoris
  await page.hover('li:has(b:text-is("Mon Studio Pixel"))'); await page.click('li:has(b:text-is("Mon Studio Pixel")) .star'); await page.waitForSelector('[data-tab=favoris]'); assert.equal((await names())[0], 'Mon Studio Pixel');
  await page.click('[data-tab=favoris]'); assert.deepEqual(await names(), ['Mon Studio Pixel']); await page.click('[data-tab=tout]');
  // Des documents, une carte, un jeu et une image
  let w = await lance('Mon Office'); await w.click('[data-new=texte]'); await w.fill('#title', 'Lettre'); await w.click('#page'); await w.keyboard.type('Bonjour à tous'); await w.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré');
  await page.click('#personnaliser'); await page.click('[data-page=sauve]'); await pick(f('trop-tot.zip'), true); await page.click('#sauver'); await page.waitForSelector('#perso-info:has-text("Ferme d\'abord")'); await page.click('#perso-close'); await w.close();
  w = await lance('Mon Créateur de jeux'); await w.click("text=Ouvrir l'exemple"); await w.click('#share'); await w.click('dialog >> text=Mettre dans mon launcher'); await w.waitForSelector('#toast:has-text("maintenant dans ton launcher")'); await w.close();
  // Fermer juste après avoir écrit ne perd rien
  for (const [name, faire] of [['Mon Créateur de jeux', async () => { await w.click("text=Ouvrir l'exemple"); await w.fill('#title', 'Dernière seconde'); }], ['Mon Office', async () => { await w.click('[data-new=texte]'); await w.fill('#title', 'Dernière seconde'); }]]) {
    w = await lance(name); await faire(); const parti = w.waitForEvent('close'); await app.evaluate(({ BrowserWindow }, n) => { for (const x of BrowserWindow.getAllWindows()) if (x.webContents.getURL().startsWith('game://')) x.close(); }, name); await parti;
    await page.waitForFunction(() => !document.getElementById('play').disabled); w = await lance(name); await w.waitForSelector('#docs >> text=Dernière seconde'); await w.close(); await page.waitForFunction(() => !document.getElementById('play').disabled);
  }
  await page.click('[data-tab=recents]'); assert.deepEqual(await names(), ['Mon Office', 'Mon Créateur de jeux']); await page.click('[data-tab=tout]');
  fs.mkdirSync(f('usb/mini/img'), { recursive: true }); fs.writeFileSync(f('usb/mini/mini.html'), '<title>Mini</title><img src="img/a.txt"><script>localStorage.score ??= 42</script>'); fs.writeFileSync(f('usb/mini/img/a.txt'), 'dessin');
  await pick(f('usb/mini/mini.html')); await page.click('#add'); await page.click('#add-game'); await page.waitForSelector('.tile:has(b:text-is("mini"))');
  await pick(path.join(__dirname, '../build/icon.png')); await page.click('.tile:has(b:text-is("mini"))'); await page.click('#more'); await page.click('#image'); await page.waitForSelector('.tile:has(b:text-is("mini")) img');
  w = await lance('mini'); await w.waitForFunction(() => localStorage.score === '42'); await w.close(); await page.waitForFunction(() => document.getElementById('play').textContent === 'Jouer');
  // Recherche rapide
  const [bar] = await Promise.all([app.waitForEvent('window'), page.evaluate(() => launcher.rapide())]); await bar.waitForSelector('li'); assert.equal(await bar.locator('li b').first().textContent(), 'Mon Studio Pixel');
  await bar.fill('#q', 'off'); await bar.waitForFunction(() => document.querySelector('li b').textContent === 'Mon Office'); if (process.env.SHOTS) await bar.screenshot({ path: `${process.env.SHOTS}/p8.png` });
  await bar.fill('#q', 'z'); assert(await bar.isVisible('#none')); await bar.fill('#q', 'revi');
  [w] = await Promise.all([app.waitForEvent('window'), bar.press('#q', 'Enter')]); await w.waitForSelector('text=Cartes'); await w.close(); await page.waitForFunction(() => document.getElementById('play').textContent === 'Ouvrir' && !document.getElementById('play').disabled);
  // Sauvegarder
  await page.click('#personnaliser'); await page.click('[data-page=sauve]'); await pick(f('tout.zip'), true); await page.click('#sauver'); await page.waitForSelector('#perso-info:has-text("réussie")'); await page.waitForSelector('#sauvee:has-text("Dernière")'); await shot('p9');
  const zip = openZip(f('tout.zip')), noms = zip.entries.map((e) => e.name); for (const e of zip.entries) zip.read(e); zip.close();
  assert(noms.some((n) => n.startsWith('images/')) && noms.some((n) => /^documents\/.*IndexedDB/.test(n)) && noms.some((n) => n.endsWith('/img/a.txt')) && !noms.some((n) => n.endsWith('LOCK')));
  require('child_process').execFileSync('unzip', ['-tq', f('tout.zip')]);
  await app.close();

  // Un autre ordinateur, tout neuf
  fs.rmSync(f('usb'), { recursive: true }); fs.renameSync(f('a'), f('perdu')); await start('b'); assert.equal(await page.textContent('#library'), 'Mon launcher');
  await page.click('#personnaliser'); await page.click('[data-page=sauve]'); await pick(path.join(__dirname, '../package.json')); await page.click('#restaurer'); await page.waitForSelector('#perso-info:has-text("n\'est pas une sauvegarde")');
  await pick(f('tout.zip')); await page.click('#restaurer'); await page.waitForSelector('#confirmer-texte:has-text("10 éléments")'); await shot('p10');
  const closed = app.waitForEvent('close'); await page.click('#restaurer-ok'); await closed;
  assert.equal(fs.readdirSync(f('b/Documents/Sauvegardes du launcher')).length, 1);
  await start('b'); await page.waitForSelector('#update:has-text("remise en place")'); assert.equal(await page.textContent('#library'), 'Mon coin'); await est('body', 'backgroundColor', 'rgb(243, 245, 247)'); await shot('p11'); await page.click('[data-tab=tout]');
  assert.equal(await page.locator('.tile').count(), 10); assert.equal(await page.locator('.missing').count(), 0); assert.equal(await page.locator('.tile:has(b:text-is("mini")) img').evaluate((i) => i.naturalWidth > 0), true); assert.equal((await names())[0], 'Mon Studio Pixel');
  w = await lance('Mon Office'); await w.click('#docs >> text=Lettre'); await w.waitForFunction(() => document.getElementById('page').textContent.includes('Bonjour à tous')); await w.close();
  w = await lance('Mon Créateur de jeux'); await w.waitForSelector('#docs >> text=Dernière seconde'); await w.close();
  w = await lance('La vallée des pièces'); await w.waitForSelector('canvas'); await w.close();
  w = await lance('mini'); assert.equal(await w.evaluate(() => localStorage.score), '42'); assert(w.url().endsWith('mini.html')); await w.close(); assert(fs.existsSync(f('b/Documents/Mes jeux/mini/img/a.txt')));
  // Le style d'origine
  await page.waitForFunction(() => document.getElementById('play').textContent === 'Jouer'); await page.click('#personnaliser'); await page.click('[data-page=style]'); await page.click('#reset'); await page.click('#reset'); await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(15, 18, 21)'); assert.equal(await page.textContent('#library'), 'Mon coin');
  // Mon image en fond
  await pick(path.join(__dirname, '../build/icon.png')); await radio('ambiance', 'image'); await page.click('#fond-set'); await page.waitForSelector('body.plein'); await shot('p12'); await app.close();

  // Fichiers piégés
  const piege = async (entries) => { const z = createZip(f('piege.zip')); for (const [n, d] of entries) await z.add(n, Buffer.from(d)); z.finish(); return f('piege.zip'); };
  const id = '11111111-1111-4111-8111-111111111111', m = (g = {}, plus = {}) => ['sauvegarde.json', JSON.stringify({ format: 1, date: 1, games: [{ id, name: 'x', type: 'web', category: 'jeux', path: '/ailleurs/x.html', fichiers: { dossier: 'x', principal: 'x.html' }, ...g }], ...plus })];
  const ou = { userData: f('u'), documents: f('d') };
  for (const n of [`images/../../evil`, `fichiers/${id}/../../evil`, `images/a\\b`]) assert.throws(() => sauvegarde.preparer(path.join(f(''), 'piege.zip'), ou), undefined, await piege([m(), [n, 'x']]));
  await piege([m({ fichiers: { dossier: '..', principal: '../../evil' } })]); assert.throws(() => sauvegarde.preparer(f('piege.zip'), ou)); assert(!fs.existsSync(f('u/restauration'))); assert(!fs.existsSync(f('evil')));
  await piege([m({}, { format: 2 })]); assert.throws(() => sauvegarde.lire(f('piege.zip')), /plus récente/);
  const moitie = f('moitie.zip'); fs.writeFileSync(moitie, fs.readFileSync(f('tout.zip')).subarray(0, fs.statSync(f('tout.zip')).size >> 1)); assert.throws(() => sauvegarde.lire(moitie), /abîmé/);
  fs.rmSync(dir, { recursive: true, force: true }); console.log('OK personnalisation et sauvegarde');
})().catch((e) => { console.error(e); process.exit(1); });
