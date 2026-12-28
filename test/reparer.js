// Réparer : le launcher cassé propose la version d'avant, les jeux aussi, et le message pour Claude est clair
const { _electron } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const root = path.join(__dirname, '..'), V = require('../package.json').version;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-r-')), f = (...n) => path.join(dir, ...n);
const shot = async (p, n) => { if (process.env.SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
const lire = (n) => { try { return JSON.parse(fs.readFileSync(n, 'utf8')); } catch { return null; } };

// Une copie du launcher, abîmée, avec de fausses réponses aux questions
async function casse(nom, abimer, reponses, demarrage) {
  const c = f(nom, 'appli'), data = f(nom, 'data'), dit = f(nom, 'dit.json');
  fs.mkdirSync(data, { recursive: true });
  for (const n of ['src', 'package.json', 'launcher.config.json']) fs.cpSync(path.join(root, n), path.join(c, n), { recursive: true });
  abimer((file, change) => fs.writeFileSync(path.join(c, file), change(fs.readFileSync(path.join(c, file), 'utf8'))));
  if (demarrage) fs.writeFileSync(path.join(data, 'demarrage.json'), JSON.stringify(demarrage));
  fs.writeFileSync(f(nom, 'faux.js'), `const { dialog, clipboard } = require('electron'), fs = require('fs'), dit = [], rep = ${JSON.stringify(reponses)};
    const garder = () => fs.writeFileSync(${JSON.stringify(dit)}, JSON.stringify(dit));
    dialog.showMessageBox = async (o) => { dit.push({ ...o, signal: undefined }); garder(); return { response: rep.shift() ?? 3 }; };
    clipboard.writeText = async (t) => { dit.push({ copie: t }); garder(); };`);
  const p = spawn(require('electron'), ['-r', f(nom, 'faux.js'), '--no-sandbox', `--user-data-dir=${data}`, c], { env: { ...process.env, LAUNCHER_ATTENTE: '6000' }, stdio: 'ignore' });
  const fini = await Promise.race([new Promise((r) => p.once('exit', () => r(true))), new Promise((r) => setTimeout(() => r(false), 40000))]);
  if (!fini) p.kill('SIGKILL');
  assert(fini, `${nom} ne se ferme pas ${JSON.stringify(lire(dit))}`);
  return { dit: lire(dit) || [], etat: lire(path.join(data, 'demarrage.json')), erreurs: lire(path.join(data, 'erreurs.json')) || [], ouvert: fs.existsSync(path.join(data, 'settings.json')) };
}
async function cassures() {
  const [code, page, deux] = await Promise.all([
    casse('code', (ch) => ch('src/main.js', (t) => t.replace("const chantier = require('./chantier');", "const chantier = require('./chantier'); pasDefini();")), [1, 0, 3]),
    casse('page', (ch) => ch('src/renderer.js', (t) => `${t}\nconst $ = 1;\n`), [1, 3]),
    casse('deux', () => {}, [3], { version: V, rates: 2 }),
  ]);
  // Une erreur dans main.js : la question arrive tout de suite, et revient avec ce qui s'est passé
  assert.equal(code.dit.filter((x) => x.message).length, 3); assert.match(code.dit[0].message, /n'arrive pas à s'ouvrir/); assert.match(code.dit[0].detail, /toujours là/); assert.equal(code.dit[0].buttons.length, 4);
  const m = code.dit[1].copie; assert.match(m, /pasDefini is not defined/); assert.match(m, new RegExp(`Version ${V}`)); assert.match(m, /--- src\/main\.js, lignes \d+ à \d+ ---/); assert.match(m, /pasDefini\(\);/); assert(!m.includes(os.homedir()), 'le nom de la personne'); assert.match(code.dit[2].detail, /copié/); assert.match(code.dit[3].detail, /seulement dans le launcher installé/); assert(!code.ouvert);
  // Une erreur dans l'affichage : la page ne dit jamais qu'elle est prête
  assert.match(page.dit[1].copie, /has already been declared/); assert.match(page.dit[1].copie, /src\/renderer\.js/); assert(!page.etat.bonnes.length);
  // Deux ouvertures ratées de suite : on demande avant de réessayer
  assert.equal(deux.dit.length, 1); assert(!deux.ouvert); assert.equal(deux.etat.rates, 0);
}
async function launcher() {
  const data = f('data'), jeu = f('chat.html'), vieux = (n, t) => { const x = f(`v${n}.html`); fs.writeFileSync(x, t); return x; };
  fs.mkdirSync(data); fs.writeFileSync(jeu, '<title>Chat</title><h1>trois</h1><script>casse()</script>');
  const v = (n, demande, plus) => ({ date: Date.now() - 9e6 + n, demande, changes: [{ file: jeu, copy: vieux(n, `<h1>${['zéro', 'un', 'deux'][n]}</h1>`) }], ...plus });
  fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ version: V, games: [{ id: 'chat', name: 'Le chat', path: jeu, type: 'web', category: 'jeux', seconds: 90, last: 5, versions: [v(0, 'Ajoute un chien'), v(1, 'Plus de couleurs'), v(2, 'Un boss')], marche: 1 }, { id: 'ferme', name: 'Jeu fermé', path: process.execPath, type: 'native', category: 'jeux', seconds: 0, last: 2 }] }));
  fs.writeFileSync(path.join(data, 'demarrage.json'), JSON.stringify({ version: V, rates: 1, bonnes: ['0.3.0', V], evite: '99.0.0' }));
  const c = f('copie'); for (const n of ['src', 'package.json']) fs.cpSync(path.join(root, n), path.join(c, n), { recursive: true }); fs.writeFileSync(path.join(c, 'launcher.config.json'), JSON.stringify({ ...require('../launcher.config.json'), depot: 'a/b' }));
  const pub = (n, plus) => ({ tag_name: `v${n}`, published_at: '2026-01-02T10:00:00Z', assets: [{ name: `Launcher-${n}-Windows.zip`, browser_download_url: `https://github.com/a/b/releases/download/v${n}/Launcher-${n}-Windows.zip` }], ...plus });
  fs.writeFileSync(f('faux.js'), `const { net, shell, clipboard } = require('electron'), u = require(${JSON.stringify(path.join(c, 'src/update.js'))}), vrai = u.checkUpdate; u.checkUpdate = (o) => vrai({ ...o, target: 'win32-x64' }); globalThis.liens = [];
    shell.openExternal = async (x) => { liens.push(x); }; clipboard.writeText = async (t) => { globalThis.copie = t; };
    const reel = net.fetch.bind(net); net.fetch = async (x, o) => (!String(x).startsWith('http') ? reel(x, o) : globalThis.coupe ? Promise.reject(new Error('hors ligne')) : x.endsWith('/latest') ? Response.json(${JSON.stringify(pub('99.0.0'))}) : x.includes('/releases?') ? Response.json(${JSON.stringify([pub('99.0.0'), pub('0.2.0'), pub('0.4.0'), pub('0.5.0', { draft: true }), pub('0.3.0'), pub('0.6.0', { assets: [] })])}) : new Response('non', { status: 404 }));`);
  const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), args: ['-r', f('faux.js'), '--no-sandbox', `--user-data-dir=${data}`, c] }), p = await require('./fenetre')(app); p.setDefaultTimeout(6000);
  await p.waitForTimeout(500); const d = lire(path.join(data, 'demarrage.json')); assert.equal(d.rates, 0); assert.deepEqual(d.bonnes, ['0.3.0', V]); assert(!await p.isVisible('#update'), 'la version mise de côté est proposée');
  // Un jeu : depuis son menu, jusqu'à la version qui marchait
  await p.evaluate(() => { tab = 'tout'; selected = 'chat'; render(); }); await p.evaluate(() => $('reparer-jeu').click()); await p.waitForSelector('#r-un'); assert.equal(await p.inputValue('#r-choix'), 'chat'); assert.match(await p.textContent('#r-avant-texte'), /quelle version marchait.*« Plus de couleurs »/); await shot(p, 'r-jeu');
  await p.click('#r-retour'); await p.waitForSelector('#r-info:has-text("est remise")'); assert.match(fs.readFileSync(jeu, 'utf8'), /un</); assert.equal(await p.textContent('#r-retour'), "Revenir à la version d'avant"); await p.click('#r-retour'); await p.waitForFunction(() => /Ajoute un chien/.test($('r-avant-texte').textContent) === false || $('r-retour').hidden); assert.match(fs.readFileSync(jeu, 'utf8'), /zéro/); await p.waitForFunction(() => $('r-retour').hidden);
  // Le message pour Claude, avec l'erreur notée
  await p.click('#r-form .bouton'); assert.match(await p.textContent('#r-info'), /Choisis ce qui ne va pas/); fs.writeFileSync(jeu, '<title>Chat</title><h1>trois</h1><script>casse()</script>'); await p.click('#r-essayer'); await p.waitForSelector('#r-erreur:has-text("casse is not defined")');
  await p.click('#r-soucis-jeu >> text=Il se bloque'); await p.fill('#r-texte', 'quand je saute'); await p.click('#r-form .bouton'); await p.waitForSelector('#dialog[open]'); const m = await app.evaluate(() => globalThis.copie); assert.match(m, /Il se bloque\. quand je saute/); assert.match(m, /casse is not defined/); assert.match(m, /chat\.html/); await p.keyboard.press('Escape');
  await p.selectOption('#r-choix', 'ferme'); assert(await p.isVisible('#r-ferme')); assert(!await p.isVisible('#r-form'));
  // Le launcher : la version d'avant qui marchait ici, pas une plus récente ni un brouillon
  await app.evaluate(() => { Object.defineProperty(process, 'platform', { value: 'win32' }); Object.defineProperty(process, 'arch', { value: 'x64' }); }); await p.evaluate(() => { setTimeout(() => { throw new Error('petit souci'); }); }); await p.waitForTimeout(300);
  await p.evaluate(() => $('reparer-ouvrir').click()); await p.waitForSelector('#r-l-retour:has-text("0.3.0")'); assert.match(await p.textContent('#r-l-avant'), /marchait sur cet ordinateur/); assert.match(await p.textContent('#r-l-liste'), /petit souci/); await shot(p, 'r-launcher');
  await p.click('#r-l-retour'); await p.waitForSelector('#r-info:has-text("Le téléchargement n\'a pas marché")'); assert(await p.isEnabled('#r-l-retour'));
  await p.click('#r-soucis-launcher >> text=Il est lent'); await p.click('#r-l-form .bouton'); await p.waitForSelector('#r-info:has-text("copié")'); const l = await app.evaluate(() => [globalThis.copie, liens]); assert.match(l[0], /Il est lent/); assert.match(l[0], /petit souci/); assert.match(l[0], new RegExp(`github\\.com/a/b/tree/v${V}`)); assert.equal(l[1].at(-1), 'https://claude.ai/new'); assert(!await p.isVisible('#r-l-code'));
  await p.click('#r-l-reprendre'); await p.waitForSelector('#update:has-text("99.0.0")'); assert(!await p.isVisible('#r-l-evite')); assert.equal(lire(path.join(data, 'demarrage.json')).evite, null);
  await p.click('#r-l-nombre'); await p.click('#r-l-vider'); await p.waitForSelector('#r-l-erreurs', { state: 'hidden' }); await app.evaluate(() => { globalThis.coupe = true; }); await p.click('[data-rvue=launcher]'); await p.waitForSelector('#r-l-avant:has-text("Impossible de joindre GitHub")'); assert(!await p.isVisible('#r-l-retour')); await app.close();
}
(async () => { await Promise.all([cassures(), launcher()]); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK réparer'); process.exit(0); })().catch((e) => { console.error(e); process.exit(1); });
