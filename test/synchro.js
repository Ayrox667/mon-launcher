// Le même launcher sur deux ordinateurs, par un dossier partagé.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-y-')), f = (n) => path.join(dir, n), root = process.env.APPLI || path.join(__dirname, '..');
  const PNG = path.join(__dirname, '../build/icon.png'), jour = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const id = (n) => `${n}1111111-1111-4111-8111-111111111111`;
  fs.mkdirSync(f('nuage')); for (const n of ['a', 'b']) fs.mkdirSync(f(`${n}/data`), { recursive: true });
  // Mac : un jeu dans Mes jeux, un jeu installé, un site ; Windows : le même site et le même jeu installé, ajoutés à part
  fs.mkdirSync(f('a/Documents/Mes jeux/Pong/img'), { recursive: true }); fs.writeFileSync(f('a/Documents/Mes jeux/Pong/index.html'), '<title>Pong</title>v1'); fs.writeFileSync(f('a/Documents/Mes jeux/Pong/img/a.txt'), 'dessin');
  for (const n of ['a', 'b']) fs.writeFileSync(f(`${n}/minecraft.exe`), 'x');
  const reglages = (n, games, perso) => fs.writeFileSync(f(`${n}/data/settings.json`), JSON.stringify({ games, perso }));
  const temps = (s) => ({ seconds: s, last: 5, jours: { [jour]: s } });
  reglages('a', [{ id: id(1), name: 'Pong', path: f('a/Documents/Mes jeux/Pong/index.html'), type: 'web', category: 'jeux', favori: true, ...temps(600) },
    { id: id(2), name: 'Minecraft', path: f('a/minecraft.exe'), type: 'native', category: 'jeux', ...temps(3600) }, { id: id(3), name: 'Vidéos', path: 'https://a.fr/', type: 'site', category: 'sites', seconds: 0, last: null },
    { id: id(4), name: 'Blender', path: f('a/minecraft.exe'), type: 'native', category: 'applis', seconds: 0, last: null }], { nom: 'Mon coin', theme: 'light', zoom: 1.15 });
  reglages('b', [{ id: id(5), name: 'minecraft', path: f('b/minecraft.exe'), type: 'native', category: 'jeux', favori: true, ...temps(1200) }, { id: id(6), name: 'a.fr', path: 'https://a.fr/', type: 'site', category: 'sites', seconds: 0, last: null },
    { id: id(7), name: 'Que Windows', path: 'https://b.fr/', type: 'site', category: 'sites', seconds: 0, last: null }], { theme: 'dark' });
  const start = async (n) => {
    const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: f(n), SYNCHRO_DEBUG: '1' }, args: ['--no-sandbox', `--user-data-dir=${f(`${n}/data`)}`, root] });
    app.process().stderr.on('data', (d) => { if (/synchro\.js|TypeError|Unhandled/.test(d)) { console.error(n, String(d)); process.exitCode = 1; } });
    let page = await require('./fenetre')(app); for (let i = 0; i < 50 && !page.url().endsWith('index.html'); i++) { await page.waitForTimeout(100); page = app.windows().find((w) => w.url().endsWith('index.html')) || page; }
    page.setDefaultTimeout(8000); page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
    await app.evaluate(({ app: a }, d) => { a.setPath('documents', `${d}/Documents`); a.setPath('pictures', `${d}/Images`); a.relaunch = () => {}; }, f(n)); await page.waitForSelector('.tile'); await page.click('[data-tab=tout]');
    const o = { app, page, n, sync: () => page.evaluate(() => launcher.synchroMaintenant()), jeu: (nom) => page.evaluate(async (x) => (await launcher.state()).games.find((g) => g.name === x), nom), etat: () => page.evaluate(() => launcher.state()),
      lance: async (nom) => { await page.evaluate(async (x) => { const s = await launcher.state(), g = s.games.find((y) => y.name === x); if (g && !['deux', s.config.espace].includes(g.ou)) await launcher.espace(g.ou); }, nom); await page.waitForTimeout(100); await page.click(`.tile:has(b:text-is("${nom}"))`); const attend = (async () => { for (;;) { const w = app.windows().find((x) => /^game:/.test(x.url()) && !x.url().includes('__synchro__') && !x.isClosed()); if (w) return w; await page.waitForTimeout(50); } })(); await page.click('#play'); const w = await attend; w.setDefaultTimeout(8000); await w.waitForLoadState(); return w; },
      ferme: async (w) => { const fin = w.waitForEvent('close'); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => /^game:/.test(x.webContents.getURL()) && x.isVisible()).close()); await fin; // comme la croix
        await page.waitForFunction(() => launcher.state().then((s) => s.games.every((g) => !g.running))); await o.sync(); } };
    return o;
  };
  const choisir = async (o, nuage = 'nuage') => { await o.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, f(nuage)); await o.page.click('#personnaliser'); await o.page.click('[data-page=synchro]'); await o.page.click('#sy-dossier'); await o.page.waitForSelector('#perso-info:has-text("en route")'); };
  const shot = async (o, n) => { if (process.env.SHOTS) { await o.page.waitForTimeout(400); await o.page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  const tour = async (...l) => { for (const o of l) await o.sync(); };
  const nouveauTexte = async (w, titre, texte) => { await w.click('[data-new=texte]'); await w.fill('#title', titre); await w.click('#page'); await w.keyboard.type(texte); await w.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré'); };
  const ouvre = async (w, titre) => { await w.click(`#docs button:has(b:text-is("${titre}"))`); await w.waitForSelector('#page:visible'); };

  let [a, b] = await Promise.all([start('a'), start('b')]);
  let w = await a.lance('Mon Office'); await nouveauTexte(w, 'Lettre', 'Bonjour'); await a.ferme(w);
  await choisir(a); await shot(a, 'y1'); await a.page.click('#perso-close');
  assert.equal(fs.readdirSync(f('a/Documents/Sauvegardes du launcher')).filter((n) => n.includes('avant synchro')).length, 1);
  await choisir(b); await shot(b, 'y2'); await b.page.click('#perso-close'); await tour(a, b);
  // Réunis : les sites et les applis ; les jeux, les favoris, le temps et le style restent chacun chez soi
  let s = await b.etat(); assert.equal(s.config.nom, 'Mon launcher'); assert.equal(s.config.theme, 'dark'); assert.deepEqual(s.synchro.manque, ['Blender']); assert.equal(s.synchro.appareils.length, 1); assert.equal(s.synchro.erreur, null);
  assert.deepEqual(s.games.map((g) => g.name).sort(), ['Cartes de révision', 'Mini-jeux', 'Mon Créateur de jeux', 'Mon Montage', 'Mon Office', 'Mon PDF', 'Mon Studio Pixel', 'Mon Tableau', 'Que Windows', 'Vidéos', 'minecraft']);
  s = await a.etat(); assert.equal(s.games.length, 13); assert.equal((await a.jeu('Minecraft')).seconds, 3600); assert(!(await a.jeu('Minecraft')).favori); assert.equal((await b.jeu('minecraft')).seconds, 1200); assert((await b.jeu('minecraft')).favori);
  await a.page.evaluate((i) => launcher.favori(i), id(3)); await tour(a, b); assert(!(await b.jeu('Vidéos')).favori);
  // Un document voyage, revient modifié
  w = await b.lance('Mon Office'); await ouvre(w, 'Lettre'); assert.match(await w.textContent('#page'), /Bonjour/); await w.click('#page'); await w.keyboard.press('Control+End'); await w.keyboard.type(' de Windows'); await w.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré'); await b.ferme(w);
  await a.sync(); w = await a.lance('Mon Office'); await ouvre(w, 'Lettre'); assert.match(await w.textContent('#page'), /Bonjour de Windows/);
  // Modifié des deux côtés, sans se voir : les deux restent
  await w.click('#page'); await w.keyboard.press('Control+End'); await w.keyboard.type(' A'); await w.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré');
  let v = await b.lance('Mon Office'); await ouvre(v, 'Lettre'); await v.click('#page'); await v.keyboard.press('Control+End'); await v.keyboard.type(' B'); await v.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré');
  await a.ferme(w); await b.ferme(v); await tour(a, b, a);
  for (const o of [a, b]) { w = await o.lance('Mon Office'); await w.waitForSelector('#docs >> text=(version de'); assert.equal(await w.locator('#docs b').count(), 2); const lus = []; for (const t of await w.locator('#docs b').allTextContents()) { await ouvre(w, t); lus.push((await w.textContent('#page')).trim().slice(-1)); await w.click('#back'); await w.waitForSelector('#docs b'); } assert.deepEqual(lus.sort(), ['A', 'B']); await o.ferme(w); }
  // Un document supprimé l'est partout
  w = await a.lance('Mon Office'); w.on('dialog', (d) => d.accept()); await w.locator('#docs li:has-text("version de") .del').click(); await w.waitForFunction(() => document.querySelectorAll('#docs b').length === 1); await a.ferme(w); await b.sync();
  w = await b.lance('Mon Office'); await w.waitForSelector('#docs b'); assert.equal(await w.locator('#docs b').count(), 1); await b.ferme(w);
  // Dessins, cartes et jeux créés restent ici, et rien d'eux n'est écrit dans le dossier partagé
  w = await a.lance('Mon Studio Pixel'); await w.click('text=Nouveau dessin'); await w.click('text=16 × 16'); await w.fill('#title', 'Robot'); const r = await w.locator('#board').boundingBox(); await w.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await w.click('#send'); await w.waitForSelector('#toast:has-text("Ajouté")'); await a.ferme(w);
  w = await a.lance('Mon Créateur de jeux'); await w.click("text=Ouvrir l'exemple"); await w.click('#share'); await w.click('dialog >> text=Mettre dans mon launcher'); await w.waitForSelector('#toast:has-text("maintenant dans ton launcher")'); await a.ferme(w); await tour(a, b);
  assert(await a.jeu('La vallée des pièces')); assert(!(await b.jeu('La vallée des pièces'))); assert(!fs.existsSync(f('b/data/atelier'))); const publie = () => fs.readdirSync(f('nuage/Launcher commun'), { recursive: true }).map((n) => path.join(f('nuage/Launcher commun'), n)).filter((n) => fs.statSync(n).isFile()).map((n) => fs.readFileSync(n, 'latin1')).join('\n');
  assert(!/Pong|Minecraft|Robot|vall|Mon coin|favori|"temps"|#f/i.test(publie()), 'un élément local est parti'); assert(/Blender/.test(publie()));
  // Nom, image, groupes : un groupe de jeux reste ici, un groupe mélangé part sans ses jeux
  await a.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, PNG);
  await a.page.evaluate(async ([p, m, z, v]) => { await launcher.setImage(v); await launcher.rename(v, 'Films'); await launcher.saveGroup({ name: 'Soirée', members: [p, m] }); await launcher.saveGroup({ name: 'Mélange', members: [p, v, z] }); }, [id(1), id(2), id(4), id(3)]); await tour(a, b);
  let p = await b.jeu('Films'); assert(p.image && p.thumb && fs.existsSync(f(`b/data/images/${p.image}`))); assert(!(await b.jeu('Soirée'))); assert.equal((await b.jeu('Mélange')).members.length, 1); await tour(b, a); assert.equal((await a.jeu('Mélange')).members.length, 3); assert.equal((await a.jeu('Soirée')).members.length, 2);
  // Blender installé sur Windows : il retrouve sa place
  await b.app.evaluate(({ dialog }, x) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [x] }); }, (fs.writeFileSync(f('b/blender.sh'), 'x'), f('b/blender.sh'))); await b.page.evaluate(() => launcher.choose('applis')); await tour(b, a); assert.equal((await b.jeu('Mélange')).members.length, 2); assert.equal((await a.jeu('Mélange')).members.length, 3); assert.deepEqual((await b.etat()).synchro.manque, []);
  // Retirer : un site part partout, une appli ou un jeu seulement ici
  await b.page.evaluate(async () => { const g = (await launcher.state()).games; for (const n of ['Que Windows', 'Blender', 'blender', 'minecraft']) { const x = g.find((y) => y.name === n); if (x) await launcher.remove(x.id); } }); await tour(b, a);
  assert(!(await a.jeu('Que Windows'))); assert(await a.jeu('Minecraft')); assert(await a.jeu('Blender')); assert.deepEqual((await b.etat()).synchro.manque, ['Blender']); await b.page.click('#personnaliser'); await b.page.click('[data-page=synchro]'); await shot(b, 'y3'); await b.page.click('#perso-close');
  // Le nuage est lent : un contenu n'est pas encore là, puis il arrive
  const avant = new Set(fs.readdirSync(f('nuage/Launcher commun/contenu'))); w = await a.lance('Mon Office'); await nouveauTexte(w, 'Lent', 'Tard'); await a.ferme(w); const neufs = fs.readdirSync(f('nuage/Launcher commun/contenu')).filter((n) => !avant.has(n)); assert(neufs.length); for (const n of neufs) fs.renameSync(f(`nuage/Launcher commun/contenu/${n}`), f(n));
  await b.sync(); assert((await b.etat()).synchro.attente > 0); for (const n of neufs) fs.renameSync(f(n), f(`nuage/Launcher commun/contenu/${n}`)); await b.sync(); assert.equal((await b.etat()).synchro.attente, 0);
  // Dossier disparu, puis vidé : rien n'est perdu
  fs.renameSync(f('nuage'), f('nuage2')); await a.sync(); assert.match((await a.etat()).synchro.erreur, /introuvable/); await a.page.click('#personnaliser'); await a.page.click('[data-page=synchro]'); await shot(a, 'y4'); await a.page.click('#perso-close'); fs.mkdirSync(f('nuage')); await tour(a, b, a); s = await a.etat(); assert.equal(s.synchro.erreur, null); assert.equal(s.games.length, 15); assert.equal((await b.etat()).games.length, 10);
  // Changement juste avant de fermer
  await a.page.evaluate((i) => launcher.rename(i, 'Films 3'), id(3)); await a.app.close(); await b.sync(); assert(await b.jeu('Films 3'));
  a = await start('a'); await a.sync(); assert.equal((await a.jeu('Minecraft')).seconds, 3600);
  // Une vieille sauvegarde remise n'efface rien ailleurs
  const vieille = fs.readdirSync(f('b/Documents/Sauvegardes du launcher')).find((n) => n.includes('avant synchro')); await b.page.evaluate((n) => launcher.sauveLire(n), vieille); const fin = b.app.waitForEvent('close'); await b.page.evaluate(() => launcher.restaurer()); await fin;
  b = await start('b'); assert.equal((await b.etat()).synchro.actif, false); assert((await b.etat()).synchro.coupee); await a.sync(); assert.equal((await a.etat()).games.length, 15); await choisir(b); await b.page.click('#perso-close'); await tour(a, b); assert.equal((await a.jeu('Minecraft')).seconds, 3600); assert.equal((await b.jeu('minecraft')).seconds, 1200); assert(await b.jeu('Films 3')); assert.equal((await b.etat()).synchro.appareils.length, 1);
  w = await b.lance('Mon Office'); await w.waitForSelector('#docs b'); assert.equal(await w.locator('#docs b').count(), 2); await b.ferme(w);
  await b.page.evaluate(() => launcher.synchroArreter()); assert.equal((await b.etat()).synchro.actif, false);
  await Promise.all([a.app.close(), b.app.close()]);

  // Activés en même temps, avant que le nuage ait suivi ; et un Mon Office modifié avec l'IA d'un seul côté
  for (const n of ['c', 'd', 'n1', 'n2']) fs.mkdirSync(f(`${n}/data`), { recursive: true }); for (const n of ['c', 'd']) { fs.writeFileSync(f(`${n}/mine.sh`), 'x'); fs.mkdirSync(f(`${n}/OneDrive`)); }
  for (const [o, n] of [['c', 'n1'], ['d', 'n2']]) fs.mkdirSync(f(`${n}/Mon Drive`));
  fs.mkdirSync(f('c/Documents/Mes applis/Mon Office'), { recursive: true }); const io = f('c/Documents/Mes applis/Mon Office/Mon Office.html'), office = 'a11c0000-0000-4000-8000-000000000001'; fs.writeFileSync(io, fs.readFileSync(path.join(__dirname, '../src/inclus/office.html'), 'utf8').replace('<h1>Mon Office</h1>', '<h1>Mon Bureau</h1>'));
  const deux = (n) => [{ id: id(n === 'c' ? 1 : 2), name: 'Mine', path: f(`${n}/mine.sh`), type: 'native', category: 'applis', ...temps(100) }, { id: id(n === 'c' ? 3 : 4), name: 'Site', path: 'https://a.fr/', type: 'site', category: 'sites', seconds: 0, last: null }];
  reglages('c', [...deux('c'), { id: office, name: 'Mon Office', type: 'web', category: 'applis', seconds: 0, last: null, origine: 'office', path: io, versions: [{ changes: [] }] }], {}); reglages('d', deux('d'), {});
  const [c, d] = await Promise.all([start('c'), start('d')]); await d.page.click('#personnaliser'); await d.page.click('[data-page=synchro]'); await d.page.waitForSelector('#sy-installer:visible'); assert(!(await d.page.isVisible('#sy-google'))); await shot(d, 'y5'); assert.match((await d.page.evaluate(() => launcher.synchroActiver('Google Drive'))).error, /introuvable/); await d.page.click('#perso-close');
  // Google Drive apparaît une fois installé : « Mon Drive » en français, « My Drive » en anglais
  fs.symlinkSync(f('n1/Mon Drive'), f('c/Mon Drive')); fs.symlinkSync(f('n2/Mon Drive'), f('d/My Drive'));
  await d.page.click('#personnaliser'); await d.page.click('[data-page=synchro]'); await d.page.click('#sy-verifier').catch(() => {}); await d.page.click('#sy-google'); await d.page.waitForSelector('#sy-etat:has-text("avec Google Drive")'); assert(!(await d.page.isVisible('#sy-passer-bloc'))); await shot(d, 'y6'); await d.page.click('#perso-close');
  await choisir(c, 'c/OneDrive'); await c.page.waitForSelector('#sy-passer:visible'); await shot(c, 'y7'); await c.page.click('#sy-passer'); await c.page.waitForSelector('#sy-passer-bloc', { state: 'hidden' }); assert.equal((await c.etat()).synchro.service, 'Google Drive'); assert(fs.existsSync(f('n1/Mon Drive/Launcher commun/contenu'))); await c.page.click('#perso-close');
  // Les deux ont créé le dossier : Google Drive garde les deux, et chaque ordinateur peut les nommer à l'envers de l'autre
  const [un, dx] = [f('n1/Mon Drive'), f('n2/Mon Drive')]; fs.symlinkSync(`${dx}/Launcher commun`, `${un}/Launcher commun (1)`); fs.symlinkSync(`${un}/Launcher commun`, `${dx}/Launcher commun (1)`); await tour(c, d, c, d);
  fs.renameSync(f('d/My Drive'), f('d/Mon Drive')); // le disque change d'adresse
  for (const o of [c, d]) { s = await o.etat(); assert.equal(s.games.length, 10); assert.equal((await o.jeu('Mine')).seconds, 100); assert.deepEqual(s.synchro.manque, []); assert.equal((await o.jeu('Mon Office')).origine, 'office'); }
  await d.page.evaluate(async (i) => launcher.rename(i, 'Mine 2'), id(2)); await tour(d, c); assert.equal((await c.jeu('Mine 2')).id, id(1));
  w = await d.lance('Mon Office'); await w.waitForSelector('h1:text-is("Mon Bureau")'); await d.ferme(w); await c.page.evaluate((i) => launcher.aiUndo(i), office); await tour(c, d); assert.equal((await d.jeu('Mon Office')).inclus, 'office');
  await d.page.evaluate((i) => launcher.remove(i), office); await tour(d, c); assert(!(await c.jeu('Mon Office'))); await c.page.evaluate(() => launcher.remettre()); await tour(c, d); assert((await d.jeu('Mon Office')).found);
  await Promise.all([c.app.close(), d.app.close()]); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK synchro');
})().catch((e) => { console.error(e); process.exit(1); });
