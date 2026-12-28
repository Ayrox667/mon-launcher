// Raccourcis bureau : fichiers créés pour Windows et Mac, puis lancement par raccourci.
const { _electron } = require('playwright');
const assert = require('assert');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { fromArgs, fromUrl } = require('../src/shortcut');
(async () => {
  const uuid = '01234567-89ab-cdef-0123-456789abcdef';
  assert.equal(fromArgs(['x', `--play=${uuid}`]), uuid); assert.equal(fromArgs(['--play=../x']), null);
  assert.equal(fromUrl(`mon-launcher://play/${uuid}`), uuid); assert.equal(fromUrl('mon-launcher://open'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-r-')), desk = path.join(dir, 'Bureau'); fs.mkdirSync(desk);
  const f = (n) => path.join(dir, n), root = path.join(__dirname, '..');
  fs.writeFileSync(f("L'été.html"), '<title>jeu ouvert</title>');
  fs.writeFileSync(f('Outil.sh'), `#!/bin/sh\necho x >> "${dir}/lance"\nsleep 1\n`, { mode: 0o755 });
  const args = (...more) => ['--no-sandbox', `--user-data-dir=${dir}/data`, root, ...more];
  const start = (...more) => _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: args(...more) });
  let app = await start(), page = await app.firstWindow(); page.setDefaultTimeout(6000); await page.waitForFunction(() => typeof current !== 'undefined' && current.config);
  const text = (id, t) => page.waitForFunction(([i, v]) => document.getElementById(i).textContent.includes(v), [id, t], { timeout: 8000 });
  await page.click('[data-tab=tout]'); await text('play', 'Ouvrir');
  for (const n of ["L'été.html", 'Outil.sh']) {
    await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, f(n));
    await page.click(await page.isVisible('#add') ? '#add' : '#play'); await page.click('#add-game'); await text('play', 'Jouer');
  }
  const { games } = JSON.parse(fs.readFileSync(f('data/settings.json'))), [web, tool] = games.filter((g) => !g.inclus).map((g) => g.id);
  await page.fill('#search', 'ÉTÉ'); assert.equal(await page.locator('#games li').count(), 1); await page.press('#search', 'Enter');
  await page.fill('#search', 'zzz'); await text('games', 'Rien ne correspond'); await page.fill('#search', ''); await text('status', 'Prêt à jouer'); assert.equal(app.windows().length, 1);
  await page.click('#more'); await page.click('#shortcut'); await text('status', 'Windows et sur Mac');
  const as = (platform) => app.evaluate(({ app: a, shell }, [p, d]) => {
    Object.defineProperty(process, 'platform', { value: p }); a.setPath('desktop', d); global.links = {};
    shell.writeShortcutLink = (file, _op, o) => { require_fs().writeFileSync(file, 'lnk'); global.links[file] = o; return true; };
    shell.readShortcutLink = (file) => global.links[file];
    function require_fs() { return process.getBuiltinModule('fs'); }
  }, [platform, desk]);
  // Windows
  await as('win32'); process.env.PORTABLE_EXECUTABLE_FILE = '';
  await app.evaluate(() => { process.env.PORTABLE_EXECUTABLE_FILE = 'D:/Jeux/Launcher.exe'; });
  await page.click("#games button:has-text(\"L'été\")"); await page.click('#more'); await page.click('#shortcut'); await text('status', 'sur ton bureau');
  await page.click('#more'); await page.click('#shortcut'); await page.waitForTimeout(300); // refaire le raccourci ne crée pas de doublon
  let links = await app.evaluate(() => global.links); const lnk = path.join(desk, "L'été.lnk");
  assert.deepEqual(Object.keys(links), [lnk]); assert.equal(links[lnk].target, 'D:/Jeux/Launcher.exe'); assert.equal(links[lnk].args, `--play=${web}`);
  assert.equal(fs.readdirSync(f('data/raccourcis')).length, 1); fs.copyFileSync(links[lnk].icon, f('i.ico'));
  await page.click('#personnaliser'); await page.click('[data-page=identite]'); await page.click('#launcher-shortcut'); await text('launcher-shortcut', 'sur ton bureau'); await page.click('#perso-close');
  links = await app.evaluate(() => global.links); assert.equal(links[path.join(desk, 'Mon launcher.lnk')].args, '');
  // Mac ; un dossier qui n'est pas à nous garde sa place
  await as('darwin'); fs.mkdirSync(path.join(desk, 'Outil.app'));
  await page.click('#more'); await page.click('#shortcut'); await page.waitForTimeout(300); await page.click('#games button:has-text("Outil")'); await page.click('#more'); await page.click('#shortcut'); await text('status', 'sur ton bureau');
  assert.deepEqual(fs.readdirSync(path.join(desk, 'Outil.app')), []);
  const bundle = path.join(desk, 'Outil 2.app/Contents'), script = fs.readFileSync(path.join(bundle, 'MacOS/lancer'), 'utf8');
  assert(script.includes(`'mon-launcher://play/${tool}'`)); assert(fs.statSync(path.join(bundle, 'MacOS/lancer')).mode & 0o100);
  for (const a of ['Outil 2.app', "L'été.app"]) { execFileSync('sh', ['-n', path.join(desk, a, 'Contents/MacOS/lancer')]); execFileSync('python3', ['-c', 'import plistlib,sys;p=plistlib.load(open(sys.argv[1],"rb"));assert p["CFBundleExecutable"]=="lancer"', path.join(desk, a, 'Contents/Info.plist')]); }
  fs.copyFileSync(path.join(bundle, 'Resources/icone.icns'), f('i.icns'));
  if (process.env.SHOTS) for (const n of ['i.ico', 'i.icns']) fs.copyFileSync(f(n), path.join(process.env.SHOTS, n));
  // Raccourci pendant que le launcher tourne : par argument (Windows) puis par adresse (Mac)
  const count = () => { try { return fs.readFileSync(f('lance'), 'utf8').length / 2; } catch { return 0; } };
  const until = async (fn) => { for (let i = 0; i < 80 && !fn(); i++) await new Promise((r) => setTimeout(r, 100)); assert(fn()); };
  await app.evaluate(() => Object.defineProperty(process, 'platform', { value: 'linux' }));
  spawn(require('electron'), args(`--play=${tool}`), { stdio: 'ignore' }); await until(() => count() === 1); await text('play', 'Jouer');
  await app.evaluate(({ app: a }, id) => a.emit('open-url', { preventDefault() {} }, `mon-launcher://play/${id}`), tool); await until(() => count() === 2); await text('play', 'Jouer');
  await app.evaluate(({ app: a }, id) => a.emit('open-url', { preventDefault() {} }, `mon-launcher://play/${id}`), uuid); await text('status', 'ne correspond plus');
  await app.close();
  // Raccourci alors que le launcher est fermé
  app = await start(`--play=${web}`); let ok = false;
  for (let i = 0; i < 80 && !ok; i++) { for (const w of app.windows()) ok ||= (await w.title().catch(() => '')) === 'jeu ouvert'; await new Promise((r) => setTimeout(r, 100)); }
  assert(ok); await app.close();
  fs.rmSync(dir, { recursive: true, force: true }); console.log('OK raccourcis');
})().catch((e) => { console.error(e); process.exit(1); });
