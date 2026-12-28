// Créer un jeu : la demande arrive dans la case de Claude, son fichier devient un jeu, puis une nouvelle version. Claude est remplacé par une fausse page.
const { _electron } = require('playwright'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const FAUX = `<!doctype html><meta charset="utf-8"><title>Claude</title><body style="margin:0;font:16px system-ui;background:#262624;color:#eee;padding:20px"><h2>Fausse page de Claude</h2><textarea autofocus style="width:90%;height:160px"></textarea><p><a id="ext" href="https://exemple.fr/">lien</a>
<script>window.donner = (nom, texte) => { history.pushState({}, '', '/chat/12345678-aaaa'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texte])); a.download = nom; a.click(); };</script>`;
const jeu = (titre, corps) => `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${titre}</title><style>body{margin:0;background:#16324a;color:#fff;font:60px system-ui;display:grid;place-content:center;height:100vh}</style><body>${corps}</body></html>`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-f-')), f = (...n) => path.join(dir, ...n);
  for (const d of ['data', 'Documents', 'Downloads', '.config']) fs.mkdirSync(f(d));
  fs.writeFileSync(f('.config/user-dirs.dirs'), 'XDG_DOCUMENTS_DIR="$HOME/Documents"\nXDG_DOWNLOAD_DIR="$HOME/Downloads"\n');
  fs.writeFileSync(f('data/settings.json'), JSON.stringify({ version: require('../package.json').version, games: [], perso: { espace: 'jeux' } }));
  const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: f('.config') }, args: ['--no-sandbox', `--user-data-dir=${f('data')}`, path.join(__dirname, '..')] });
  const page = await app.firstWindow(), erreurs = []; page.setDefaultTimeout(8000); page.on('pageerror', (e) => { erreurs.push(e.message); console.error(e.stack); }); global.page = page;
  await app.evaluate(({ app: a, session, shell, clipboard }, faux) => {
    globalThis.ouverts = []; shell.openExternal = async (u) => { ouverts.push(u); }; shell.showItemInFolder = () => {}; globalThis.connecte = true;
    session.fromPartition('persist:claude').protocol.handle('https', (r) => (!connecte && new URL(r.url).pathname === '/new' ? Response.redirect('https://claude.ai/login') : new Response(faux, { headers: { 'content-type': 'text/html' } })));
  }, FAUX);
  const shot = async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(700); const b = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64')); fs.writeFileSync(`${process.env.SHOTS}/${n}.png`, Buffer.from(b, 'base64')); } };
  const vue = (debut, code) => app.evaluate(async ({ webContents }, [d, c]) => { const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview' && x.getURL().startsWith(d)); return w ? w.executeJavaScript(c, true) : null; }, [debut, code]);
  const attendre = async (fn, quoi) => { for (let i = 0; i < 60; i++) { if (await fn().catch(() => false)) return; await page.waitForTimeout(150); } throw new Error(`rien : ${quoi}`); };
  const jeux = async () => (await page.evaluate(() => launcher.state())).games.filter((g) => g.category === 'jeux');
  const caseDe = () => vue('https://claude.ai', 'document.querySelector("textarea").value');

  // Nouveau jeu : l'idée, le style et les options sont dans la demande
  await page.click('#fabrique-ouvrir'); await page.waitForSelector('#f-vide:visible'); await page.click('#f-envoyer'); await page.waitForSelector('#f-info:has-text("Écris ton idée")'); await shot('h1');
  await page.fill('#f-texte', 'Un chat qui saute'); await page.click('#f-styles .puce:has-text("Pixel")'); await page.click('#f-options .puce:has-text("Sons")');
  // Pas encore connecté : la demande attend, et n'est pas collée dans la page de connexion
  await app.evaluate(() => { connecte = false; }); await page.click('#f-envoyer'); await page.waitForSelector('#f-consigne:has-text("Connecte-toi")'); assert.equal(await caseDe(), '');
  await app.evaluate(() => { connecte = true; }); await vue('https://claude.ai', 'location.href = "/new"; 0'); await attendre(async () => /Un chat qui saute/.test(await caseDe()), 'demande collée');
  const demande = await caseDe(); assert.match(demande, /en pixels/); assert.match(demande, /des sons/); assert.match(demande, /un seul fichier HTML/); await page.waitForSelector('#f-consigne:has-text("Entrée")'); await shot('h2');
  assert.deepEqual(await app.evaluate(() => ouverts), []);
  await vue('https://claude.ai', `donner('chat.html', ${JSON.stringify(jeu('Le chat sauteur', 'Version un'))}); 0`);
  await attendre(async () => (await jeux()).length === 1, 'jeu créé'); let [g] = await jeux(); assert.equal(g.name, 'Le chat sauteur'); assert(g.path.startsWith(f('Documents')) || g.path.includes('Mes jeux')); assert.match(g.creation, /Un chat qui saute/);
  await attendre(async () => /Version un/.test(await vue(`game://${g.id}`, 'document.body.innerText')), 'jeu affiché'); assert.equal(await page.inputValue('#f-jeu'), g.id); await attendre(async () => !!(await jeux())[0].discussion, 'discussion gardée'); await shot('h3');
  assert.equal(await vue(`game://${g.id}`, 'typeof launcher + typeof require + typeof process'), 'undefinedundefinedundefined'); assert.equal(await vue('https://claude.ai', 'typeof launcher + typeof require'), 'undefinedundefined');
  // Un changement dans la même discussion : le code n'est pas redonné
  await page.click('[data-fvue=demande]'); await page.click('#f-changements .puce:has-text("Un boss")'); await vue('https://claude.ai', 'document.querySelector("textarea").value = ""; document.querySelector("textarea").focus()'); await page.click('#f-envoyer');
  await attendre(async () => /boss/.test(await caseDe()), 'deuxième demande'); assert(!/Version un/.test(await caseDe()));
  await vue('https://claude.ai', `donner('index.html', ${JSON.stringify(jeu('Le chat sauteur', 'Version deux<script>setTimeout(() => boum(), 300)</script>'))}); 0`);
  await attendre(async () => /Version deux/.test(await vue(`game://${g.id}`, 'document.body.innerText')), 'version deux'); [g] = await jeux(); assert.equal(g.versions.length, 1); assert(g.versions[0].essai);
  // Il plante : on demande la réparation
  await page.waitForSelector('#f-erreur:has-text("boum")'); await shot('h4'); await vue('https://claude.ai', 'document.querySelector("textarea").value = ""; document.querySelector("textarea").focus()'); await page.click('#f-reparer'); await attendre(async () => /boum is not defined/.test(await caseDe()), 'erreur donnée');
  await vue('https://claude.ai', `donner('index.html', ${JSON.stringify(jeu('Le chat sauteur', 'Version trois'))}); 0`); await attendre(async () => /Version trois/.test(await vue(`game://${g.id}`, 'document.body.innerText')), 'version trois'); assert(!await page.isVisible('#f-erreur')); await page.waitForSelector('#f-essai:visible');
  await page.click('#f-annuler'); await attendre(async () => /Version deux/.test(await vue(`game://${g.id}`, 'document.body.innerText')), 'retour'); await page.waitForSelector('#f-erreur:visible');
  // Les autres fichiers vont dans les téléchargements ; les liens s'ouvrent dehors ; Google est expliqué
  await vue('https://claude.ai', "donner('notes.md', 'bonjour'); 0"); await attendre(async () => (await app.evaluate(({ app: a }) => a.getPath('downloads'))) && fs.existsSync(path.join(await app.evaluate(({ app: a }) => a.getPath('downloads')), 'notes.md')), 'notes.md'); fs.rmSync(path.join(await app.evaluate(({ app: a }) => a.getPath('downloads')), 'notes.md'), { force: true });
  await vue('https://claude.ai', 'document.getElementById("ext").click(); 0'); await attendre(async () => (await app.evaluate(() => ouverts)).includes('https://exemple.fr/'), 'lien dehors'); await vue('https://claude.ai', 'location.href = "https://accounts.google.com/x"; 0'); await page.waitForSelector('#f-info:has-text("e-mail")');
  // Une page interdite ne peut pas s'ouvrir dans le launcher
  assert.equal(await page.evaluate(async () => { const w = document.createElement('webview'); w.partition = 'persist:claude'; w.src = 'https://exemple.fr/'; document.body.append(w); await new Promise((r) => setTimeout(r, 500)); let u = ''; try { u = w.getURL(); } catch { /* jamais ouverte */ } w.remove(); return u; }), '');
  // Avec son navigateur, et le code copié
  await page.click('[data-fvue=demande]'); await page.click('#f-dehors'); await page.selectOption('#f-jeu', 'new'); await page.click('#f-questions'); await attendre(async () => (await app.evaluate(() => ouverts)).includes('https://claude.ai/new'), 'navigateur'); assert.match(await app.evaluate(({ clipboard }) => clipboard.readText()), /4 questions/); await page.waitForSelector('#f-attente:visible'); await shot('h5');
  await app.evaluate(({ clipboard }, t) => clipboard.writeText(t), `Voilà :\n\`\`\`html\n${jeu('Copié', 'Collé')}\n\`\`\`\n`); await page.click('#f-copie2'); await attendre(async () => (await jeux()).some((x) => x.name === 'Copié'), 'code copié');
  // En quittant la page, plus rien ne tourne
  await page.click('#rail [data-tab=accueil]'); await attendre(async () => !(await app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((x) => x.getType() === 'webview').length)), 'pages fermées');
  await page.click('#fabrique-ouvrir'); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(900, 600)); await page.waitForTimeout(500); assert(await page.evaluate(() => { const e = document.getElementById('fabrique'); return e.scrollWidth <= e.clientWidth + 1 && document.getElementById('f-droite').getBoundingClientRect().bottom <= innerHeight; })); await shot('h6');
  assert.deepEqual(erreurs, []); assert.equal(fs.existsSync(f('data/recus')) ? fs.readdirSync(f('data/recus')).length : 0, 0); await app.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK créer un jeu');
})().catch(async (e) => { console.error(e); if (global.page) console.error(await global.page.evaluate(() => document.body.innerText).catch(() => '')); process.exit(1); });
