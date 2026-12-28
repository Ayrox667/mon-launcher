// Centre IA : créer un jeu ou une appli, retrouver ses changements, et changer le launcher lui-même avec un faux GitHub.
const { _electron } = require('playwright');
const { execFileSync } = require('child_process');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const chantier = require('../src/chantier'), ai = require('../src/ai');
const { createZip } = require('../src/zip');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-c-')), f = (...n) => path.join(dir, ...n), root = path.join(__dirname, '..');
  const put = (n, data) => { fs.mkdirSync(path.dirname(f(n)), { recursive: true }); fs.writeFileSync(f(n), data); return f(n); };
  const git = (...a) => execFileSync('git', ['-C', f('Documents/GitHub/mon-launcher'), '-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', ...a]).toString().trim();
  // Le dossier de GitHub Desktop, avec le vrai code
  const la = 'Documents/GitHub/mon-launcher'; fs.mkdirSync(f(la), { recursive: true });
  for (const n of ['src', 'apps', 'office', 'test', 'build', 'package.json', 'launcher.config.json', 'assemble.js']) fs.cpSync(path.join(root, n), f(la, n), { recursive: true });
  put('Documents/GitHub/autre/package.json', '{"name":"autre"}');
  assert(chantier.verifierDossier(f(la)).includes('GitHub')); git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', 'https://github.com/moi/mon-launcher.git'); git('add', '-A'); git('commit', '-qm', 'un');
  assert.equal(chantier.verifierDossier(f(la)), null); assert(chantier.verifierDossier(f('Documents/GitHub/autre'))); assert.equal(chantier.trouver([f('rien'), f('Documents')]), f(la));
  assert.equal(chantier.tete(f(la)), git('rev-parse', 'HEAD')); git('pack-refs', '--all'); assert.equal(chantier.tete(f(la)), git('rev-parse', 'HEAD')); assert.equal(chantier.depotDe(f(la)), 'moi/mon-launcher');
  assert.equal(chantier.prochaine('0.24.3', undefined, '0.24.0'), '0.25.0'); assert.equal(chantier.mettreVersion('{ "version": "0.1.0", "x": { "version": "2" } }', '0.2.0'), '{ "version": "0.2.0", "x": { "version": "2" } }');
  for (const [k, [, noms]] of Object.entries(chantier.SUJETS)) assert.equal(chantier.fichiers(f(la), k).length, noms.length, k); // chaque fichier proposé existe

  // Ce qui ne doit jamais entrer dans le dossier
  const lit = (n) => fs.readFileSync(f(la, n), 'utf8'), pkg = JSON.parse(lit('package.json')), non = (name, data) => chantier.verifier(f(la), [{ name, data: Buffer.from(data) }]);
  assert(non('src/inclus/office.html', 'x')); assert(non('.github/workflows/versions.yml', 'x')); assert(non('perdu.js', 'let a')); assert(non('src/perso.js', lit('src/perso.js').slice(0, 5000)).includes('coupé'));
  assert(non('package.json', JSON.stringify({ ...pkg, name: 'jeu' }))); assert(non('package.json', '{')); assert(non('apps/studio.html', '<script>let a = {</script>')); assert.equal(non('package.json', JSON.stringify({ ...pkg, version: '9.9.9' })), null);
  for (const n of chantier.liste(f(la)).filter((x) => /\.(js|html|json)$/.test(x) && !x.startsWith('src/inclus/'))) assert.equal(non(n, lit(n)), null, n); // le code actuel passe
  assert.deepEqual(chantier.manques(f(la), [{ name: 'src/centre.js', data: Buffer.from(`${lit('src/centre.js')}\n$('pas-la').hidden = launcher.inconnu();`) }]), ['« pas-la » (index.html)', '« inconnu » (preload.js)']);
  const projet = { dir: f(la), connus: chantier.liste(f(la)), envoyes: ['src/perso.js'] };
  assert.equal(ai.receive([put('r/perso (1).js', '1')], null, projet).changes[0].name, 'src/perso.js'); assert(ai.receive([put('r/maj.js', '1')], null, projet).error.includes('2 fichiers')); // aussi dans test/

  put('Jeux/Pong/index.html', '<title>Pong</title>');
  put('data/settings.json', JSON.stringify({ games: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Pong', path: f('Jeux/Pong/index.html'), type: 'web', category: 'jeux', seconds: 0, last: 4, versions: [{ date: 5, demande: 'Balle plus rapide', changes: [] }] }], perso: {} }));
  const app = await _electron.launch({ colorScheme: 'no-override', executablePath: require('electron'), env: { ...process.env, HOME: dir }, args: ['--no-sandbox', `--user-data-dir=${f('data')}`, root] });
  const page = await require('./fenetre')(app), erreurs = []; page.setDefaultTimeout(6000); page.on('pageerror', (e) => erreurs.push(e.message)); global.page = page;
  const shot = async (n) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); } };
  const text = (id, t) => page.waitForFunction(([i, x]) => document.getElementById(i).textContent.includes(x), [id, t]);
  const presse = () => app.evaluate(({ clipboard }) => clipboard.readText()), ouverts = () => app.evaluate(() => global.liens.splice(0));
  fs.mkdirSync(f('Downloads'), { recursive: true });
  await app.evaluate(({ app: a, shell, net }, [d, sha]) => {
    a.setPath('documents', `${d}/Documents`); a.setPath('downloads', `${d}/Downloads`); a.setPath('home', d);
    global.liens = []; shell.openExternal = async (u) => { global.liens.push(u); };
    global.gh = { sha, run: { status: 'completed', conclusion: 'success', head_sha: sha, id: 7, display_title: 'un', updated_at: new Date().toISOString() }, jobs: [] };
    net.fetch = async (u) => { global.vus = [...(global.vus || []), u]; return Response.json(u.includes('/jobs') ? { jobs: gh.jobs } : u.includes('/runs') ? { workflow_runs: [gh.run] } : { commit: { sha: gh.sha } }); };
  }, [dir, git('rev-parse', 'HEAD')]);
  const donner = async (n) => { await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, n); await page.click('#ai-drop'); };

  // Créer une appli, avec une idée et une option
  await page.waitForSelector('.tile'); await page.click('#ai-home'); await page.waitForSelector('#centre:visible'); await page.click('[data-genre=appli]'); await page.click('#i-idees button >> nth=0'); await page.click('#i-options button:text-is("Imprimer")'); await shot('c1');
  await page.click('#i-creer .fort'); await text('dialog-title', 'Demande copiée'); assert(/petite appli[\s\S]*25 minutes[\s\S]*Ajoute aussi : un bouton pour imprimer\.[\s\S]*localStorage/.test(await presse())); await ouverts(); await page.click('#cancel'); await text('i-attente-texte', 'pour ta création');
  put('Downloads/minuteur.html', '<!doctype html><title>Minuteur</title><p>25:00</p>'); await text('dialog-title', 'Ton appli est prête'); await page.fill('#ai-title', 'Minuteur'); await page.click('#ai-apply');
  await page.waitForSelector('.tile:has(b:text-is("Minuteur"))'); assert(fs.existsSync(f('Documents/Mes applis/Minuteur/index.html')) || fs.existsSync(f('Documents/Mes applis/Minuteur/minuteur.html')));
  assert.equal(await page.evaluate(async () => (await launcher.state()).games.find((g) => g.name === 'Minuteur').category), 'applis');

  // Modifier : l'atelier s'ouvre, et Retour ramène au centre
  await page.click('#ai-home'); await page.click('[data-centre=modifier]'); await text('i-recents', 'Balle plus rapide'); await shot('c2'); await page.click('#i-jeux button:has(b:text-is("Pong"))'); await page.waitForSelector('#labo:visible'); await page.click('#l-idees button >> nth=0'); await page.click('#l-idees button >> nth=1'); assert.equal((await page.inputValue('#l-demande')).split('\n').length, 2); await shot('c3');
  await page.click('#l-retour'); await page.waitForSelector('#i-modifier:visible');

  // Changer le launcher
  await page.click('[data-centre=launcher]'); await text('i-suivi-titre', 'Tout est publié'); await text('i-dossier', 'mon-launcher'); assert(!await page.isVisible('#i-envoi')); assert(!await page.isVisible('#i-decale')); await shot('c4');
  assert((await app.evaluate(() => global.vus)).every((u) => u.startsWith('https://api.github.com/repos/moi/mon-launcher/')));
  await page.click('#i-idees-launcher button >> nth=0'); await page.click('#i-form .fort'); await text('ai-drag', 'src/style.css');
  const demande = await presse(); assert(demande.includes('son image grossit') && demande.includes('src/renderer.js') && !demande.includes('src/inclus/office.html')); await page.click('#cancel');
  // Une réponse coupée est refusée, rien ne bouge
  const avant = lit('src/style.css'); await page.click('#i-reponse'); await donner(put('r/renderer.js', lit('src/renderer.js').split('function render(')[0] + 'function render(s) {')); await text('dialog-error', 'erreur dans src/renderer.js'); assert.equal(git('status', '--short'), '');
  // La bonne réponse arrive par les téléchargements
  await page.click('#cancel'); put('Downloads/style.css', `${avant}\n.tile:hover .art { scale: 1.04; }\n`); await text('dialog-title', 'Vérifie'); await text('ai-nouveaute-texte', chantier.prochaine(pkg.version)); await page.click('#ai-nouveaute-row'); await shot('c5'); await page.click('#ai-apply');
  await text('i-envoi-titre', 'rangé'); await shot('c6'); assert(lit('src/style.css').includes('scale: 1.04')); assert.equal(JSON.parse(lit('package.json')).version, chantier.prochaine(pkg.version)); assert.equal(git('status', '--short').split('\n').length, 2);
  await ouverts(); await page.click('#i-bureau'); await page.waitForTimeout(200); assert.deepEqual(await ouverts(), ['x-github-client://openRepo/https://github.com/moi/mon-launcher']); assert((await presse()).startsWith('Quand je passe la souris'));
  // Remettre comme avant, puis recommencer avec un .zip
  await page.click('#i-annuler'); await page.waitForSelector('#i-envoi', { state: 'hidden' }); assert.equal(git('status', '--short'), '');
  const zip = createZip(f('r/reponse.zip')); await zip.add('launcher/src/style.css', Buffer.from(`${avant}\n/* zip */\n`)); await zip.add('launcher/src/heure.js', Buffer.from('const heure = 1;\n')); await zip.add('launcher/src/index.html', Buffer.from(lit('src/index.html').replace('<script src="labo.js">', '<script src="heure.js"></script>\n<script src="labo.js">'))); await zip.finish();
  await page.click('#i-reponse'); await donner(f('r/reponse.zip')); await text('ai-changes', 'src/heure.js : nouveau fichier'); assert.equal(await page.textContent('#dialog-error'), ''); await page.click('#ai-apply'); await text('i-envoi-titre', 'rangé'); assert(fs.existsSync(f(la, 'src/heure.js')));
  // Commit, puis push, puis GitHub
  git('add', '-A'); git('commit', '-qm', 'deux'); await page.click('#i-fait'); await text('i-envoi-titre', "Il reste à l'envoyer"); assert(!await page.isVisible('#i-e1'));
  await app.evaluate((_e, sha) => { gh.sha = sha; gh.run = { ...gh.run, status: 'in_progress', conclusion: null, head_sha: sha }; }, git('rev-parse', 'HEAD')); await page.click('#i-fait'); await page.waitForSelector('#i-envoi', { state: 'hidden' }); await text('i-suivi-titre', 'fabrique');
  // Un test a raté : il part avec la demande
  await app.evaluate(() => { gh.run = { ...gh.run, status: 'completed', conclusion: 'failure' }; gh.jobs = [{ name: 'Tests (perso)', conclusion: 'failure' }, { name: 'Tests (maj)', conclusion: 'success' }]; });
  await page.click('[data-centre=launcher]'); await text('i-suivi-texte', 'raté : perso.'); await shot('c7'); await page.click('#i-reparer'); assert((await page.inputValue('#i-demande')).includes('Tests (perso)')); assert((await ouverts()).some((u) => u.endsWith('/actions/runs/7'))); await page.click('#i-form .fort'); await text('ai-drag', 'test/perso.js'); await text('ai-drag', 'src/heure.js'); await page.click('#cancel');
  // GitHub a un changement que le dossier n'a pas... et retour
  await app.evaluate(() => { gh.sha = 'f'.repeat(40); }); await page.keyboard.press('Escape'); await page.waitForSelector('#centre', { state: 'hidden' }); assert.deepEqual(erreurs, []);
  await app.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log('OK centre');
})().catch(async (e) => { console.error(e); if (global.page) console.error(await global.page.evaluate(() => document.body.innerText).catch(() => '')); process.exit(1); });
