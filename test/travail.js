// Espaces Jeux et Travail, documents, projets ; puis la même chose sur deux ordinateurs.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-t-')), f = (n) => path.join(dir, n), root = process.env.APPLI || path.join(__dirname, '..'), id = (n) => `${n}1111111-1111-4111-8111-111111111111`;
  for (const n of ['a', 'b']) { fs.mkdirSync(f(`${n}/data`), { recursive: true }); fs.mkdirSync(f(`${n}/Documents`)); }
  fs.mkdirSync(f('nuage/Cours'), { recursive: true }); for (const n of ['a', 'b']) fs.symlinkSync(f('nuage'), f(`${n}/OneDrive`)); // le même OneDrive sur les deux
  fs.writeFileSync(f('a/jeu.html'), '<title>j</title>'); fs.writeFileSync(f('nuage/Cours/Sujet.pdf'), 'x'); fs.writeFileSync(f('a/Documents/Perso.docx'), 'x'); fs.writeFileSync(f('a/virus.exe'), 'x'); fs.writeFileSync(f('a/appli'), 'x');
  fs.writeFileSync(f('a/data/settings.json'), JSON.stringify({ games: [{ id: id(1), name: 'Course', path: f('a/jeu.html'), type: 'web', category: 'jeux', seconds: 0, last: null }, { id: id(2), name: 'Encyclopédie', path: 'https://a.fr/', type: 'site', category: 'sites', seconds: 0, last: null }, ...['Steam', 'Word'].map((n, i) => ({ id: id(i + 3), name: n, path: f('a/appli'), type: 'native', category: 'applis', seconds: 0, last: null }))], perso: { couleur: '#f0a03c' } }));
  const start = async (n) => {
    const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: f(n), SYNCHRO_DEBUG: '1' }, args: ['--no-sandbox', `--user-data-dir=${f(`${n}/data`)}`, root] });
    app.process().stderr.on('data', (d) => { if (/synchro\.js|TypeError|Unhandled/.test(d)) { console.error(n, String(d)); process.exitCode = 1; } });
    const page = await app.firstWindow(); page.setDefaultTimeout(6000); page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
    await app.evaluate(({ app: a, shell }, d) => { a.setPath('documents', `${d}/Documents`); a.relaunch = () => {}; globalThis.lances = []; shell.openPath = async (p) => { lances.push(p); return ''; }; shell.openExternal = async (u) => { lances.push(u); }; }, f(n)); await page.waitForSelector('.tile');
    return { app, page, sync: () => page.evaluate(() => launcher.synchroMaintenant()), jeu: (nom) => page.evaluate(async (x) => (await launcher.state()).games.find((g) => g.name === x), nom), lances: () => app.evaluate(() => lances.splice(0)),
      choix: (...p) => app.evaluate(({ dialog }, l) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: l }); }, p), noms: () => page.locator('.tile b').allTextContents() };
  };
  const shot = async (o, n) => { if (process.env.SHOTS) { await o.page.waitForTimeout(400); await o.page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  let a = await start('a'), p = a.page; const accent = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  // Espaces
  await p.click('#rail [data-tab=tout]'); assert((await a.noms()).includes('Course')); assert.equal(await accent(), '#f0a03c'); await shot(a, 't1');
  let n = await a.noms(); assert(!['Encyclopédie', 'Mon Office', 'Cartes de révision', 'Word'].some((x) => n.includes(x)) && n.includes('Steam') && n.includes('Mon Créateur de jeux'), String(n)); // rien du travail dans Jeux
  await p.click('[data-espace=travail]'); await p.waitForSelector('body[data-espace=travail]'); n = await a.noms(); assert.deepEqual(n.sort(), ['Cartes de révision', 'Encyclopédie', 'Mon Office', 'Mon PDF', 'Word']); assert.equal(await accent(), '#4c8df6'); assert(!(await p.isVisible('#mode-console')));
  await p.fill('#search', 'cour'); assert.deepEqual(await a.noms(), ['Course']); await p.fill('#search', ''); // la recherche voit tout
  await p.click('#personnaliser'); await p.click('[data-couleur="#5bbf7a"]'); await a.choix(path.join(__dirname, '../build/icon.png')); await p.check('[name=ambiance][value=image]', { force: true }); await p.click('#fond-set'); await p.waitForSelector('body.plein'); await shot(a, 't2'); await p.click('#perso-close');
  await p.click('#espaces [data-espace=jeux]'); await p.waitForSelector('body[data-espace=jeux]:not(.plein)'); assert.equal(await accent(), '#f0a03c'); await p.click('#espaces [data-espace=travail]'); await p.waitForSelector('body.plein'); assert.equal(await accent(), '#5bbf7a'); await p.evaluate(() => launcher.setPerso({ ambiance: 'auto' }));
  // Ranger ailleurs
  await p.click('.tile:has(b:text-is("Encyclopédie"))'); await p.click('#more'); await p.selectOption('#ou', 'jeux'); await p.waitForFunction(() => ![...document.querySelectorAll('.tile b')].some((b) => b.textContent === 'Encyclopédie')); await p.keyboard.press('Escape'); await p.evaluate((i) => launcher.ranger(i, 'travail'), id(2)); await p.waitForSelector('.tile:has(b:text-is("Encyclopédie"))'); assert.equal((await a.jeu('Encyclopédie')).espace, undefined);
  // Documents
  await a.choix(f('a/virus.exe')); await p.click('#add'); await p.click('#add-fichier'); await p.waitForSelector('#dialog-error:has-text("programme")'); await a.choix(f('a/Documents/Perso.docx')); await p.click('#add-fichier'); await p.waitForSelector('.tile:has(b:text-is("Perso")):has-text("Word")'); await p.click('#play'); await p.waitForTimeout(200); assert.deepEqual(await a.lances(), [f('a/Documents/Perso.docx')]);
  // Projet
  await p.click('#nouveau-projet'); await p.fill('#projet-nom', "Exposé d'histoire"); await p.keyboard.press('Enter'); await p.waitForSelector('#projet:visible'); assert(!(await p.isVisible('#games'))); assert(await p.isDisabled('#p-tout'));
  const plusTard = '2099-01-03'; await p.fill('#p-tache', 'Faire le plan'); await p.fill('#p-date', plusTard); await p.keyboard.press('Enter'); await p.waitForSelector('#p-taches li'); await p.fill('#p-tache', 'Trouver un sujet'); await p.press('#p-tache', 'Enter'); await p.waitForFunction(() => document.querySelectorAll('#p-taches li').length === 2);
  assert.match(await p.textContent('#p-resume'), /2 tâches à faire\. Pour le 3 janvier : Faire le plan/); await p.check('#p-taches li:has-text("Trouver") input'); await p.waitForSelector('#p-taches li.fait:has-text("Trouver")');
  await p.fill('#p-notes', 'Page 42'); await a.choix(f('a/OneDrive/Cours/Sujet.pdf')); await p.click('#p-ajouter'); await p.click('#add-fichier'); await p.waitForSelector('#p-membres li:has-text("PDF")'); await a.choix(f('a/OneDrive/Cours')); await p.click('#p-ajouter'); await p.click('#add-dossier'); await p.waitForSelector('#p-membres li:has-text("Dossier")');
  await p.click('#p-ajouter'); await shot(a, 't3'); await p.click('#add-biblio'); await p.click('#group-list label:has-text("Encyclopédie")'); await p.click('#group-list label:has-text("Perso")'); await p.click('#group-ok'); await p.waitForFunction(() => document.querySelectorAll('#p-membres li').length === 4); await shot(a, 't4');
  await p.click('#p-tout'); await p.waitForTimeout(400); assert.deepEqual((await a.lances()).sort(), [f('a/OneDrive/Cours'), f('a/OneDrive/Cours/Sujet.pdf'), f('a/Documents/Perso.docx'), 'https://a.fr/'].sort());
  await p.keyboard.press('Escape'); await p.waitForSelector('#games:visible'); assert.equal(await p.textContent('.tile:has(b:text-is("Exposé d\'histoire")) > span'), '1 tâche à faire'); assert.equal(await p.textContent('#play'), 'Ouvrir le projet'); await shot(a, 't5');
  assert.equal((await a.jeu("Exposé d'histoire")).notes, 'Page 42'); await p.click('#play'); await p.fill('#p-notes', 'Page 42 et 43'); await a.app.close(); // fermé en pleine frappe
  a = await start('a'); p = a.page; assert.equal((await a.jeu("Exposé d'histoire")).notes, 'Page 42 et 43'); await p.waitForSelector('body[data-espace=travail]');
  await p.evaluate(() => { document.body.style.width = ''; }); await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 600)); await p.waitForTimeout(400); await p.click('#espaces [data-espace=jeux]'); await p.waitForTimeout(300); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('header').scrollWidth <= innerWidth)); await shot(a, 't6');

  // Deux ordinateurs
  const b = await start('b'); for (const o of [a, b]) { await o.page.evaluate(() => launcher.synchroServices()); const r = await o.page.evaluate(() => launcher.synchroActiver('OneDrive')); assert(r.ok && !r.error, JSON.stringify(r)); } await a.sync();
  const E = "Exposé d'histoire"; let x = await b.jeu(E); assert.equal(x.notes, 'Page 42 et 43'); assert.deepEqual(x.taches.map((t) => t.texte).sort(), ['Faire le plan', 'Trouver un sujet']); assert.equal(x.members.length, 3); assert.equal((await b.jeu('Sujet')).path, f('b/OneDrive/Cours/Sujet.pdf')); assert((await b.jeu('Sujet')).found); assert(!(await b.jeu('Perso'))); assert.equal((await b.page.evaluate(() => launcher.state())).config.couleurT, '#4c8df6'); assert(!(await b.jeu('Course')));
  assert.equal((await a.jeu(E)).members.length, 4); // le document hors du nuage reste ici
  const pid = async (o) => (await o.jeu(E)).id, tache = async (o, t) => o.page.evaluate(([i, v]) => launcher.projetTache(i, v), [await pid(o), t]), notes = async (o, t) => { const j = await o.jeu(E); await o.page.evaluate(([i, v, w]) => launcher.projetNotes(i, v, w), [j.id, t, j.notes]); };
  const plan = x.taches.find((t) => t.date).id; await tache(a, { id: plan, fait: true }); await tache(a, { texte: 'Sur Mac' }); await tache(b, { texte: 'Sur Windows' }); await tache(b, { id: x.taches.find((t) => !t.date).id, enlever: true }); await notes(a, 'Notes du Mac'); await notes(b, 'Notes de Windows');
  for (const o of [a, b, a, b]) await o.sync();
  for (const o of [a, b]) { const j = await o.jeu(E); assert.deepEqual(j.taches.map((t) => [t.texte, t.fait]).sort(), [['Faire le plan', true], ['Sur Mac', false], ['Sur Windows', false]]); assert(j.notes.includes('Notes du Mac') && j.notes.includes('Notes de Windows'), j.notes); assert.equal(j.notes.split('Notes du Mac').length, 2); } assert.equal((await a.jeu(E)).notes, (await b.jeu(E)).notes);
  // Sauvegarde et remise : le projet et les documents sont dedans
  const s = await a.page.evaluate(async () => (await launcher.sauveListe())[0].nom); assert.equal((await a.page.evaluate((v) => launcher.sauveLire(v), s)).elements, 13);
  // Supprimer un projet demande confirmation, et part partout ; ses documents restent
  await b.page.evaluate(() => launcher.espace('travail')); await b.page.click('#rail [data-tab=tout]'); await b.page.click(`.tile:has(b:text-is("${E}"))`); await b.page.click('#more'); await b.page.click('#remove'); assert(await b.jeu(E)); await b.page.click('#remove'); await b.page.waitForFunction((v) => ![...document.querySelectorAll('.tile b')].some((q) => q.textContent === v), E); await b.sync(); await a.sync(); assert(!(await a.jeu(E))); assert(await a.jeu('Sujet')); assert(await a.jeu('Perso'));
  await a.page.evaluate(() => launcher.resetPerso()); assert.equal((await a.page.evaluate(() => launcher.state())).config.espace, 'jeux');
  await Promise.all([a.app.close(), b.app.close()]); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK travail');
})().catch((e) => { console.error(e); process.exit(1); });
