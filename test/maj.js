// Mise à jour du launcher avec un fichier. VRAIS=<dossier> teste aussi de vrais fichiers de version.
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const maj = require('../src/maj');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-m-')), f = (n) => path.join(dir, n);
const win = { platform: 'win32', arch: 'x64', version: '0.10.0' }, mac = { platform: 'darwin', arch: 'arm64', version: '0.10.0' };

function exe(version, { nom = 'Launcher', coupe = 0 } = {}) {
  const w = (s) => Buffer.from(`${s}\0`, 'utf16le'), head = Buffer.alloc(28);
  Buffer.from('\xef\xbe\xad\xdeNullsoftInst', 'latin1').copy(head, 4); head.writeUInt32LE(1000, 24);
  const b = Buffer.concat([Buffer.from('MZ'), w('FileDescription'), w('Launcher de jeu'), w('ProductName'), w(nom), w('ProductVersion'), Buffer.alloc(2), w(version), head, Buffer.alloc(972)]);
  return b.subarray(0, b.length - coupe);
}
function app(root, version, { id = 'com.game.launcher', cpu = 0x0100000c } = {}) {
  const c = path.join(root, 'Launcher.app/Contents'); fs.mkdirSync(path.join(c, 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(c, 'Info.plist'), `<dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleShortVersionString</key>\n<string>${version}</string></dict>`);
  const b = Buffer.alloc(5000, 'a'); b.writeUInt32LE(0xfeedfacf, 0); b.writeUInt32LE(cpu, 4); fs.writeFileSync(path.join(c, 'MacOS/Launcher'), b);
  return path.join(root, 'Launcher.app');
}
const zip = (cwd, name, what, ...o) => { execFileSync('zip', ['-qry', ...o, f(name), what], { cwd }); return f(name); };
const refuse = (file, on, re) => assert.throws(() => maj.verifier(file, on), (e) => e.clair && re.test(e.message), `${file} ${re}`);

(async () => {
  // Reconnaître le fichier
  const w = (n, b) => { fs.writeFileSync(f(n), b); return f(n); };
  const bon = w('Installer-Launcher.exe', exe('0.11.0')), wz = zip(dir, 'win (1).zip', 'Installer-Launcher.exe'), wz0 = zip(dir, 'win0.zip', 'Installer-Launcher.exe', '-0');
  for (const x of [bon, wz, wz0]) assert.equal(maj.verifier(x, win).version, '0.11.0');
  const a = app(f('n'), '0.11.0'), mz = zip(f('n'), 'mac.zip', 'Launcher.app');
  for (const x of [a, mz]) assert.equal(maj.verifier(x, mac).version, '0.11.0');
  w('n/Version 0.11.0.txt', 'x'); const mzv = f('macv.zip'); execFileSync('zip', ['-qry', mzv, 'Launcher.app', 'Version 0.11.0.txt'], { cwd: f('n') }); assert.equal(maj.verifier(mzv, mac).version, '0.11.0'); // comme build/zip.sh
  refuse(bon, mac, /pour Windows/); refuse(mz, win, /pour Mac/); refuse(mz, { ...mac, arch: 'x64' }, /autre modèle/);
  refuse(bon, { ...win, version: '0.11.0' }, /déjà la version/); refuse(bon, { ...win, version: '0.12.0' }, /plus ancienne/); refuse(mz, { ...mac, version: '1.0.0' }, /plus ancienne/);
  refuse(w('autre.exe', exe('0.11.0', { nom: 'Virus' })), win, /n'est pas une mise à jour/); refuse(w('coupe.exe', exe('0.11.0', { coupe: 10 })), win, /abîmé/);
  refuse(app(f('x'), '0.11.0', { id: 'com.autre' }), mac, /n'est pas une mise à jour/); refuse(w('jeu.html', '<html>'), win, /n'est pas une mise à jour/); refuse(zip(dir, 'jeu.zip', 'jeu.html'), win, /n'est pas une mise à jour/);
  refuse(w('demi.zip', fs.readFileSync(wz).subarray(0, 300)), win, /abîmé/); const mal = fs.readFileSync(wz0); mal[200] ^= 1; refuse(w('mal.zip', mal), win, /abîmé/); refuse(w('vide.zip', ''), win, /abîmé/);
  if (process.env.VRAIS) {
    const V = require("../package.json").version, d = process.env.VRAIS, v = { version: '0.0.1' };
    for (const n of [`Installer-Launcher-${V}-Windows.exe`, `Launcher-${V}-Windows.zip`]) console.log(n, maj.verifier(path.join(d, n), { ...win, ...v }).version);
    console.log('Mac', maj.verifier(path.join(d, `Launcher-${V}-Mac-Neo.zip`), { ...mac, ...v }).version);
  }
  // Remplacement sur Mac, avec de faux outils macOS
  const faits = [], outils = { start: async (c, args) => { faits.push(args); }, run: async (_c, args) => { if (args[0] === '-x') execFileSync('unzip', ['-q', args[3], '-d', args[4]]); else fs.cpSync(args[1], args[2], { recursive: true }); } };
  const version = (p) => /String<\/key>\s*<string>([^<]*)/.exec(fs.readFileSync(path.join(p, 'Contents/Info.plist'), 'utf8'))[1];
  for (const source of [mz, mzv, a]) {
    fs.rmSync(f('Applications'), { recursive: true, force: true }); const cible = app(f('Applications'), '0.10.0');
    await maj.installer({ file: source, found: maj.verifier(source, mac), dir: f('maj'), platform: 'darwin', exe: `${cible}/Contents/MacOS/Launcher`, outils });
    assert.equal(version(cible), '0.11.0'); assert.equal(version(f('maj/ancien.app')), '0.10.0'); assert.equal(faits.pop().at(-1), cible); assert(fs.existsSync(a));
  }
  // L'appli porte le nom de la mise à jour, dans le .zip ou déjà dans Applications
  const N = (v) => `Launcher-${v}-Mac-Neo.app`; fs.cpSync(a, f(`nn/${N('0.11.0')}`), { recursive: true }); const mzn = zip(f('nn'), 'macn.zip', N('0.11.0')); assert.equal(maj.verifier(mzn, mac).version, '0.11.0');
  for (const [avant, apres] of [['Launcher.app', 'Launcher.app'], [N('0.10.0'), N('0.11.0')], ['Mon appli.app', 'Mon appli.app']]) for (const source of [mzn, mz, f(`nn/${N('0.11.0')}`)]) {
    fs.rmSync(f('Applications'), { recursive: true, force: true }); const c = app(f('Applications'), '0.10.0'), cible = f(`Applications/${avant}`); if (cible !== c) fs.renameSync(c, cible);
    await maj.installer({ file: source, found: maj.verifier(source, mac), dir: f('maj'), platform: 'darwin', exe: `${cible}/Contents/MacOS/Launcher`, outils });
    assert.deepEqual(fs.readdirSync(f('Applications')), [apres]); assert.equal(version(f(`Applications/${apres}`)), '0.11.0'); assert.equal(faits.pop().at(-1), f(`Applications/${apres}`));
  }
  maj.nettoyer(f('maj')); await new Promise((r) => setTimeout(r, 200)); assert(!fs.existsSync(f('maj')));
  const depuis = (exe, plus) => maj.installer({ file: mz, found: maj.verifier(mz, mac), dir: f('maj'), platform: 'darwin', exe, outils, ...plus });
  await assert.rejects(depuis('/private/var/AppTranslocation/1/Launcher.app/Contents/MacOS/Launcher'), /Applications/);
  let montre; await assert.rejects(depuis(f('absent/Launcher.app/Contents/MacOS/Launcher'), { montrer: (p) => { montre = p; } }), /Finder/); assert(fs.existsSync(montre));

  // Dans le launcher, jusqu'au bouton Installer
  const root = path.join(__dirname, '..');
  const actuelle = require('../package.json').version, data = f('data');
  fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ games: [], version: '0.1.0' }));
  const e = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: ['--no-sandbox', `--user-data-dir=${data}`, root] }), page = await require('./fenetre')(e); page.setDefaultTimeout(6000);
  await page.waitForSelector('#neuf[open]'); assert(!(await page.isVisible('#download'))); await page.click('#neuf-fermer');
  if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/j0.png` }); }
  await page.click('#personnaliser'); await page.click('#maj'); await page.waitForSelector(`#maj-text:has-text("${actuelle}")`); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/j1.png` });
  await e.evaluate(({ dialog }, p) => { Object.defineProperty(process, 'platform', { value: 'win32' }); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p.shift()] }); globalThis.p = p; }, [mz, w('neuf.exe', exe('99.0.0'))]);
  await page.click('#maj-drop'); await page.waitForSelector('#dialog-error:has-text("pour Mac")'); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/j2.png` });
  await page.click('#maj-drop'); await page.waitForSelector('#maj-text:has-text("version 99.0.0")'); assert.equal(await page.textContent('#dialog-error'), ''); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/j3.png` });
  await page.click('#maj-install'); await page.waitForSelector('#dialog-error:has-text("launcher installé")'); await e.close();
  const again = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: ['--no-sandbox', `--user-data-dir=${data}`, root] }), p2 = await require('./fenetre')(again); await p2.waitForTimeout(1200); assert(!(await p2.isVisible('#update'))); await again.close();
  // Nouvelle version publiée sur GitHub : numéro, téléchargement, puis installation dans le launcher
  const copie = f('copie'); fs.mkdirSync(copie); for (const n of ['src', 'build', 'package.json', 'launcher.config.json']) fs.cpSync(path.join(root, n), path.join(copie, n), { recursive: true });
  const numero = (...x) => execFileSync('node', [path.join(copie, 'build/version.js'), ...x]).toString().trim();
  assert.equal(numero('', 'a/b'), actuelle); assert.equal(numero('v0.1.0', 'a/b'), actuelle); assert.equal(JSON.parse(fs.readFileSync(path.join(copie, 'launcher.config.json'))).depot, 'a/b'); assert.equal(numero('v98.2.9'), '98.2.10'); fs.cpSync(path.join(root, 'package.json'), path.join(copie, 'package.json'));
  w('Installer-Launcher-99.0.0-Windows.exe', exe('99.0.0')); const publie = zip(dir, 'Launcher-99.0.0-Windows.zip', 'Installer-Launcher-99.0.0-Windows.exe');
  fs.writeFileSync(f('faux.js'), `const { net } = require('electron'), u = require(${JSON.stringify(path.join(copie, 'src/update.js'))}), vrai = u.checkUpdate, fs = require('fs');
    u.checkUpdate = (o) => vrai({ ...o, target: 'win32-x64' }); const url = 'https://github.com/a/b/releases/download/v99.0.0/Launcher-99.0.0-Windows.zip';
    net.fetch = async (x) => { if (x !== url) return Response.json({ tag_name: 'v99.0.0', html_url: 'https://github.com/a/b/x', assets: [{ name: 'Launcher-99.0.0-Windows.zip', browser_download_url: url }] }); const b = fs.readFileSync(${JSON.stringify(publie)}); return new Response(globalThis.coupe ? b.subarray(0, 50) : b, { headers: { 'content-length': b.length } }); };`);
  const g = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: ['-r', f('faux.js'), '--no-sandbox', `--user-data-dir=${f('data2')}`, copie] }), p3 = await require('./fenetre')(g); p3.setDefaultTimeout(6000);
  await p3.waitForSelector('#update:has-text("Version 99.0.0 disponible")'); assert.equal(await p3.textContent('#download'), 'Mettre à jour'); if (process.env.SHOTS) await p3.screenshot({ path: `${process.env.SHOTS}/j4.png` });
  await g.evaluate(() => { Object.defineProperty(process, 'platform', { value: 'win32' }); globalThis.coupe = true; }); await p3.click('#download'); await p3.waitForSelector('#dialog-error:has-text("coupé")'); assert(!(await p3.isVisible('#maj-install'))); await p3.keyboard.press('Escape');
  await g.evaluate(() => { globalThis.coupe = false; }); await p3.click('#download'); await p3.waitForSelector('#maj-text:has-text("version 99.0.0")'); assert(await p3.isVisible('#maj-install')); assert.equal(await p3.textContent('#dialog-error'), ''); if (process.env.SHOTS) await p3.screenshot({ path: `${process.env.SHOTS}/j5.png` }); await g.close();
  fs.rmSync(dir, { recursive: true, force: true }); console.log('OK mise à jour');
})().catch((e) => { console.error(e); process.exit(1); });
