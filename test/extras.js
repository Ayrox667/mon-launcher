// Images, apparence, musique, vidéo et message de mise à jour. Demande ffmpeg.
const { _electron } = require('playwright');
const assert = require('assert');
const { execSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { checkUpdate, newer } = require('../src/update');
(async () => {
  assert(newer('v0.10.0', '0.9.9') && !newer('0.5.0', '0.5.0') && !newer('0.4.9', '0.5.0'));
  const release = { tag_name: 'v0.6.0', html_url: 'https://github.com/a/b/releases/tag/v0.6.0',
    assets: [{ name: 'Launcher-0.6.0-Windows.zip', browser_download_url: 'https://github.com/a/b/releases/download/v0.6.0/Launcher-0.6.0-Windows.zip' }] };
  const check = (o) => checkUpdate({ depot: 'a/b', version: '0.5.0', target: 'win32-x64', fetch: async () => ({ ok: true, json: async () => release }), ...o });
  assert.equal((await check()).url, release.assets[0].browser_download_url);
  assert.equal((await check({ target: 'darwin-arm64' })).url, release.html_url);
  assert.equal(await check({ version: '0.6.0' }), null);
  assert.equal(await check({ depot: '' }), null);
  assert.equal(await check({ depot: 'autre/depot' }), null);
  assert.equal(await check({ fetch: async () => { throw new Error('hors ligne'); } }), null);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-x-'));
  const f = (n) => path.join(dir, n);
  const ff = (a, n) => execSync(`ffmpeg -loglevel error ${a} "${f(n)}"`);
  ff('-f lavfi -i sine=440:d=30', 'Chanson A.mp3'); ff('-f lavfi -i sine=660:d=30', 'Chanson B.wav');
  ff('-f lavfi -i testsrc=s=1280x720:d=20 -pix_fmt yuv420p', 'Film.mp4');
  ff('-f lavfi -i "gradients=s=4000x3000:c0=0x20435c:c1=0xe8a05c:x0=0:y0=0:x1=4000:y1=3000:d=1" -frames:v 1', 'photo.jpg');
  fs.writeFileSync(f('Aventure.html'), '<title>a</title>'); fs.writeFileSync(f('faux.png'), 'pas une image');
  const start = () => _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${dir}/data`, path.join(__dirname, '..')] });
  const text = (p, id, t) => p.waitForFunction(([i, v]) => document.getElementById(i).textContent.includes(v), [id, t], { timeout: 6000 });
  const menu = async (id) => { await page.click('#more'); await page.click(`#${id}`); };
  const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, n) });
  let app = await start(), page = await app.firstWindow(); page.setDefaultTimeout(6000);
  const pick = (...names) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: p }); }, names.map(f));
  await text(page, 'play', 'Ouvrir');

  // Images
  await pick('Aventure.html'); await page.click(await page.isVisible('#add') ? '#add' : '#play'); await page.click('#add-game'); await text(page, 'play', 'Jouer');
  await pick('faux.png'); await menu('image'); await text(page, 'status', 'ne peut pas être lue');
  await pick('photo.jpg'); await menu('image');
  await page.waitForFunction(() => document.getElementById('cover').naturalWidth === 1920);
  await page.waitForFunction(() => document.querySelector('#games img').naturalWidth === 480); await shot(page, 'x1.png');

  // Musique et vidéo
  await pick('Chanson A.mp3', 'Chanson B.wav', 'Film.mp4'); await page.click('#add'); await shot(page, 'x5.png'); await page.click('#add-media');
  await text(page, 'play', 'Lire'); await page.click('#play');
  await page.waitForFunction(() => document.getElementById('player').currentTime > 0.3); await text(page, 'play', 'Pause'); await shot(page, 'x2.png');
  await page.click('#games button:has-text("Aventure")');
  const t = await page.evaluate(() => document.getElementById('player').currentTime);
  await page.waitForFunction((x) => document.getElementById('player').currentTime > x + 0.3, t); // continue sur une autre page
  await page.click('#mini-pause'); await text(page, 'mini-pause', 'Reprendre'); await page.click('#mini-pause');
  await page.click('#mini-next'); await text(page, 'mini-name', 'Chanson B');
  await page.click('#games button:has-text("Film")'); await page.click('#play');
  await page.waitForFunction(() => document.getElementById('player').videoWidth === 1280);
  await page.evaluate(() => { document.getElementById('player').currentTime = 15; });
  await page.waitForFunction(() => document.getElementById('player').currentTime > 15.2); await shot(page, 'x3.png');
  await page.click('#mini-stop'); await page.waitForSelector('#mini', { state: 'hidden' });

  // Un groupe peut aussi lancer de la musique
  await page.click('#add'); await page.click('#add-group'); await page.check('#group-list label:has-text("Chanson A") input');
  await page.click('#step-group .primary'); await page.click('#play'); await text(page, 'mini-name', 'Chanson A');
  await page.click('#games button:has-text("Chanson A")'); await menu('remove'); await page.waitForSelector('#mini', { state: 'hidden' });

  // Apparence
  await page.click('#look'); await page.fill('#couleur', '#5b2bd9'); await page.click('label:has([value=image])');
  await pick('photo.jpg'); await page.click('#fond-set'); await page.waitForFunction(() => document.getElementById('cover').src);
  await shot(page, 'x4.png'); await page.click('[data-page=identite]'); await page.fill('#nom', 'Le Donjon'); await text(page, 'library', 'Le Donjon'); await page.waitForTimeout(400); await page.click('#perso-close');
  await page.click('#games button:has-text("Aventure")'); await menu('no-image');
  await page.waitForFunction(() => !document.querySelector('#games img:not(.icon)'));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('update', { version: '0.6.0' }));
  await text(page, 'update-text', '0.6.0'); await shot(page, 'x6.png');
  const mem = await app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => [m.type, Math.round((m.memory.privateBytes || m.memory.workingSetSize) / 1024)]));
  console.log('mémoire (Mo)', JSON.stringify(mem));
  await app.close();
  app = await start(); page = await app.firstWindow(); await text(page, 'library', 'Le Donjon');
  assert.equal(fs.readdirSync(f('data/images')).length, 1); // seul le fond reste
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('OK extras');
})().catch(async (e) => { console.error(e); process.exit(1); });
