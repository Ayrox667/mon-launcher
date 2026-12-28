// Studio Pixel, Créateur de jeux et Cartes de révision, seuls dans un navigateur.
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'inclus-')), b = await chromium.launch(), errors = [];
  const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, n) });
  const open = async (name) => { const c = await b.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => errors.push(e.stack)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('dialog', (d) => d.accept()); await p.goto('file://' + encodeURI(path.join(__dirname, `../src/inclus/${name}.html`))); return p; };
  const save = async (p, sel, n) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); await d.saveAs(path.join(out, n)); return path.join(out, n); };
  const give = async (p, sel, f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]); await c.setFiles(f); };
  const saved = (p) => p.waitForFunction(() => document.getElementById('saved').textContent === 'Enregistré');

  const studio = async () => {
    const p = await open('studio'); await shot(p, 's0.png'); await p.click('text=Nouveau dessin'); await p.click('text=16 × 16'); await p.fill('#title', 'Fusée'); await p.press('#title', 'Enter');
    const at = async (x, y) => { const r = await p.locator('#board').boundingBox(), z = r.width / 16; return [r.x + (x + 0.5) * z, r.y + (y + 0.5) * z]; };
    const drag = async (a, c, o) => { await p.mouse.move(...await at(...a)); await p.mouse.down(o); await p.mouse.move(...await at(...c), { steps: 6 }); await p.mouse.up(o); };
    const px = (x, y) => p.evaluate(([a, c]) => frames[cur][c * W + a] ? hexOf(frames[cur][c * W + a]) : '', [x, y]);
    await p.keyboard.press('r'); await drag([3, 3], [12, 12]); assert.equal(await px(3, 3), '#c8372d'); assert.equal(await px(5, 5), '');
    await p.click('#pal button[title="#2673b8"]'); await p.keyboard.press('g'); await p.mouse.click(...await at(7, 7)); assert.equal(await px(11, 11), '#2673b8'); assert.equal(await px(0, 0), '');
    await p.keyboard.press('b'); await p.check('#mirror'); await drag([0, 0], [0, 4]); assert.equal(await px(15, 2), '#2673b8'); await p.uncheck('#mirror');
    await drag([0, 0], [0, 4], { button: 'right' }); assert.equal(await px(0, 2), '');
    await p.keyboard.press('Control+z'); assert.equal(await px(0, 2), '#2673b8'); await p.keyboard.press('Control+y'); assert.equal(await px(0, 2), '');
    await p.click('text=Copier cette image'); await p.keyboard.press('Control+a'); await p.keyboard.press('ArrowDown'); assert.equal(await px(3, 13), '#c8372d'); assert.equal(await p.evaluate(() => frames[0][3 * W + 3] !== 0 && frames[1][3 * W + 3] === 0), true); await p.keyboard.press('Escape');
    await p.keyboard.press('o'); await p.click('#pal button[title="#f6b73c"]'); await drag([5, 6], [10, 11]); assert.equal(await p.evaluate(() => { for (let y = 0; y < 16; y++) for (let x = 5; x < 8; x++) if ((frames[cur][y * W + x] === rgba('#f6b73c')) !== (frames[cur][y * W + 15 - x] === rgba('#f6b73c'))) return 'de travers'; return ''; }), ''); await p.click('#play'); await p.waitForTimeout(300); await shot(p, 's1.png'); await p.click('#play');
    await p.click('#export'); const png = await save(p, 'dialog >> text=Image PNG', 'f.png'); await p.click('#export'); const gif = await save(p, 'dialog >> text=Animation GIF', 'f.gif');
    execFileSync('python3', ['-c', `from PIL import Image,ImageSequence;import sys
a=Image.open(sys.argv[1]);assert a.size==(128,128);g=Image.open(sys.argv[2]);assert g.size==(128,128) and g.n_frames==2,(g.size,g.n_frames);g.seek(1);f=g.convert('RGBA')
assert f.tobytes()==a.convert('RGBA').tobytes() or all(p==q or p[3]==q[3]==0 for p,q in zip(f.getdata(),a.convert('RGBA').getdata()))`, png, gif]);
    await p.click('#size'); await p.fill('dialog input >> nth=0', '24'); await p.fill('dialog input >> nth=1', '20'); await p.click('dialog .main'); assert.deepEqual(await p.evaluate(() => [W, H, frames.length]), [24, 20, 2]); assert.equal(await px(7, 17), '#c8372d');
    await saved(p); const before = await p.evaluate(() => sheetOf().toDataURL()); await p.reload(); await p.click('.open'); await p.waitForSelector('#edit:visible'); assert.equal(await p.evaluate(() => sheetOf().toDataURL()), before);
    await p.click('#back'); const all = await save(p, '#saveall', 's.sauvegarde'); await p.click('text=Supprimer'); await p.waitForSelector('.empty'); await give(p, 'text=Restaurer', all); await p.waitForSelector('.doc'); await p.click('.open'); await p.waitForSelector('#edit:visible'); assert.equal(await p.evaluate(() => sheetOf().toDataURL()), before);
    await p.click('#back'); await give(p, 'text=Ouvrir une image', path.join(__dirname, '../build/icon.png')); await p.waitForSelector('#edit:visible'); assert.deepEqual(await p.evaluate(() => [W, H]), [128, 128]); await p.waitForTimeout(200); await shot(p, 's2.png'); console.log('ok studio');
  };

  const createur = async () => {
    const p = await open('createur'); await p.click("text=Ouvrir l'exemple"); await p.waitForTimeout(200); await shot(p, 'c1.png');
    // Un robot joue : il avance, et saute devant les trous, les pics et les ennemis.
    const robot = await p.evaluate(() => {
      const g = structuredClone(game), t = (c) => dispatchEvent(new KeyboardEvent('keydown', { code: c })), l = (c) => dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      g.son = false; g.regles.vies = 9; const j = moteur(document.createElement('canvas'), g, {}); t('ArrowRight'); let s = 0;
      for (let i = 0; i < 60 * 40; i++) { const e = j.etat(); if (e.no === 1) { j(); return { no: 1, vies: e.vies, pieces: e.pieces, s: i / 60 }; } const c = Math.floor((e.x + 10) / 16), sol = (n) => '#B='.includes(e.L[10][c + n] || '#'); if (e.sol && e.x < 860 && (!sol(1) || !sol(2) || '^'.includes(e.L[9][c + 1]) || i % 90 === 0)) { t('Space'); s = 22; } if (s && !--s) l('Space'); j.pas(1); }
      const e = j.etat(); j(); return { ...e, L: 0 };
    });
    assert.equal(robot.no, 1, JSON.stringify(robot)); console.log('  robot : niveau 1 fini en', Math.round(robot.s), 's, vies', robot.vies, 'pièces', robot.pieces);
    // La clé du niveau 2 est atteignable et la porte s'ouvre
    assert.equal(await p.evaluate(() => { const g = structuredClone(game); g.son = false; const r = g.niveaux[1].map((l) => l.replace(/[PK]/g, '.')); const d = r[9].indexOf('D'); r[9] = `${r[9].slice(0, d - 4)}P.K.${r[9].slice(d)}`; g.niveaux = [r]; const j = moteur(document.createElement('canvas'), g); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' })); j.pas(240); const e = j.etat(); j(); return e.etat; }), 'gagne');
    // Sans clé, la porte bloque
    assert.equal(await p.evaluate(() => { const g = structuredClone(game); g.son = false; const r = g.niveaux[1].map((l) => l.replace(/[PK]/g, '.')); const d = r[9].indexOf('D'); r[9] = `${r[9].slice(0, d - 2)}P.${r[9].slice(d)}`; g.niveaux = [r]; const j = moteur(document.createElement('canvas'), g); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' })); j.pas(240); const e = j.etat(); j(); return e.etat; }), 'jeu');
    await p.click('#run'); await p.waitForTimeout(300); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(900); await p.keyboard.press('Space'); await p.waitForTimeout(150); await shot(p, 'c2.png'); await p.keyboard.up('ArrowRight'); await p.keyboard.press('Escape'); assert(!(await p.isVisible('#test')));
    await p.click('#back'); await p.click('text=Nouveau jeu'); await p.click('dialog >> text=Aventure'); await p.fill('#title', '<Donjon> "1"'); await p.click('#parts >> text=Sol');
    const m = await p.locator('#map').boundingBox(), z = await p.evaluate(() => TILE); await p.mouse.move(m.x + 8 * z + 9, m.y + 3 * z + 9); await p.mouse.down(); await p.mouse.move(m.x + 8 * z + 9, m.y + 7 * z + 9, { steps: 4 }); await p.mouse.up();
    const col = () => p.evaluate(() => game.niveaux[0].map((l) => l[8]).join('')); assert.equal(await col(), '#..#####...#'); await p.keyboard.press('Control+z'); assert.equal(await col(), '#..........#'); await p.keyboard.press('Control+y'); assert.equal(await col(), '#..#####...#');
    await p.click('#parts >> text=Marcheur'); await p.mouse.click(m.x + 11 * z, m.y + 5 * z + 5); await p.mouse.click(m.x + 8 * z + 9, m.y + 5 * z + 9, { button: 'right' }); assert.equal(await col(), '#..##.##...#');
    await p.click('#parts >> text=Héros'); await p.mouse.click(m.x + 5 * z + 9, m.y + 4 * z + 9); assert.equal(await p.evaluate(() => game.niveaux[0].join('').split('P').length), 2);
    await give2(p); await p.click('#rules'); await p.selectOption('dialog select >> nth=1', 'grotte'); await p.click('dialog .main'); await p.click('text=+ Niveau'); await p.click('text=Taille'); await p.fill('dialog input >> nth=0', '60'); await p.click('dialog .main'); assert.equal(await p.evaluate(() => game.niveaux[1][0].length), 60); await p.click('text=Niveau 1'); await p.waitForTimeout(150); await shot(p, 'c3.png');
    await p.click('#share'); const f = await save(p, 'dialog >> text=Enregistrer le fichier', 'jeu.html'); const q = await (await b.newContext()).newPage(); q.on('pageerror', (e) => errors.push(e.stack)); await q.goto('file://' + f); await q.keyboard.down('ArrowRight'); await q.waitForTimeout(700); await shot(q, 'c4.png'); assert.equal(await q.title(), 'Donjon "1"');
    assert(await q.evaluate(() => { const c = document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, 960, 576).data, s = new Set(); for (let i = 0; i < d.length; i += 400) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; }) > 8);
    // À la manette : bouger, sauter, sans toucher au clavier
    const man = await open('createur'); await man.click("text=Ouvrir l'exemple"); await man.click('#run'); await man.waitForTimeout(300);
    const x0 = await man.evaluate(() => { const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [1, 0] }; window.pad = pad; document.hasFocus = () => true; navigator.getGamepads = () => [pad]; return running.etat().x; });
    await man.waitForFunction((x) => running.etat().x > x + 30, x0); await man.evaluate(() => { pad.axes[0] = 0; pad.buttons[0].pressed = true; }); await man.waitForFunction(() => !running.etat().sol); await man.evaluate(() => { pad.buttons[0].pressed = false; }); await man.waitForFunction(() => running.etat().sol); const x1 = await man.evaluate(() => running.etat().x); await man.waitForTimeout(200); assert.equal(await man.evaluate(() => running.etat().x), x1);
    await saved(p); console.log('ok créateur');
  };
  const give2 = async (p) => { await p.click('#look'); await give(p, 'dialog >> text=Choisir un fichier', path.join(__dirname, '../build/icon.png')); await p.waitForFunction(() => game.images.P); };

  const cartes = async () => {
    const p = await open('cartes'); await p.click('text=Nouveau paquet'); await p.fill('#title', 'Anglais'); await p.fill('.card textarea >> nth=0', 'chat'); await p.fill('.card textarea >> nth=1', 'cat'); await p.keyboard.press('Tab'); await p.keyboard.type('chien'); await p.keyboard.press('Tab'); await p.keyboard.type('dog');
    await p.click('#paste'); await p.fill('dialog textarea', 'oiseau ; bird\n- cheval : : x\n| vache | cow |\ncœur = heart / the heart\nchat ; cat\nrien'); await p.click('dialog .main'); assert.deepEqual(await p.evaluate(() => data.cards.map((c) => `${c.q}>${c.a}`)), ['chat>cat', 'chien>dog', 'oiseau>bird', 'vache>cow', 'cœur>heart / the heart']); await shot(p, 'r1.png');
    await p.click('text=Écrire la réponse'); for (let i = 0; i < 5; i++) { const a = await p.evaluate(() => run.card.a.split(' / ')[0]); await p.fill('#reply', i ? `${a.toUpperCase()}.` : 'faux'); await p.keyboard.press('Enter'); await p.waitForSelector(i ? '#verdict.good' : '#verdict.bad'); if (i === 1) await shot(p, 'r2.png'); await p.keyboard.press('Enter'); }
    const last = await p.evaluate(() => run.card.a.split(' / ')[0]); await p.fill('#reply', last); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForSelector('text=4 sur 5 du premier coup'); await p.click('text=Revenir au paquet');
    await p.waitForSelector("text=C'est fini pour aujourd'hui"); assert.deepEqual(await p.evaluate(() => data.cards.map((c) => [c.box, c.next - today()])), Array(5).fill([1, 1]));
    await p.evaluate(() => { for (const c of data.cards) c.next = today(); drawModes(); }); await p.click('#modes .main'); await p.keyboard.press('Space'); await p.waitForSelector('#answer'); await p.keyboard.press('2'); assert.equal(await p.evaluate(() => data.cards.filter((c) => c.box === 2 && c.next === today() + 3).length), 1); await p.keyboard.press('Escape');
    await p.click('text=Choisir la bonne réponse'); await shot(p, 'r3.png'); const good = await p.evaluate(() => run.card.a); await p.click(`#choices button:text-is("${good}")`); await p.keyboard.press('Enter'); await p.click('#stopstudy');
    // Examen dans l'autre sens, avec une note ; lecture à voix haute
    await p.evaluate(() => { window.lu = []; speechSynthesis.speak = (u) => lu.push(`${u.lang}:${u.text}`); }); await p.click('#options'); await p.check('dialog input[type=checkbox]'); await p.selectOption('dialog select >> nth=0', 'fr'); await p.selectOption('dialog select >> nth=1', 'en'); await p.click('dialog .main'); await p.click('#modes >> text=Examen'); for (let i = 0; i < 5; i++) { const [q, vu] = await p.evaluate(() => [run.card.q, document.getElementById('question').textContent === run.card.a]); assert(vu); await p.fill('#reply', i ? q : 'zzz'); await p.keyboard.press('Enter'); }
    await p.waitForSelector('text=16/20'); assert.equal(await p.locator('#exam li').count(), 5); assert.equal(await p.locator('#exam .bad').count(), 1); assert.equal(await p.evaluate(() => lu.filter((x) => x.startsWith('en:')).length), 5); assert(await p.evaluate(() => lu.includes('en:heart'))); await shot(p, 'r6.png'); await p.click('text=Revenir au paquet'); await p.waitForSelector('text=Dernier examen : 16/20'); await shot(p, 'r7.png'); assert.equal(await p.evaluate(() => due(data).filter((c) => c.box === 0).length), 1);
    await saved(p); await p.reload(); await p.waitForSelector('.doc >> text=Anglais'); await shot(p, 'r4.png');
    await p.click('.open'); await p.click('#claude'); await p.click('text=Copier la demande'); await p.waitForSelector('#toast:has-text("Copié")'); await shot(p, 'r5.png'); console.log('ok cartes');
  };
  await Promise.all([studio(), createur(), cartes()]);
  assert.deepEqual(errors, []); await b.close(); fs.rmSync(out, { recursive: true, force: true }); console.log('OK inclus');
})().catch((e) => { console.error(e); process.exit(1); });
