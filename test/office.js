// Mon Office : édition, formules, import et export. Les fichiers exportés sont relus par LibreOffice ailleurs.
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path'), fs = require('fs');
const out = process.argv[2]; // dossier avec in.docx et in.xlsx
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, permissions: [] });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); global.pg = p; const errors = []; p.on('pageerror', (e) => { errors.push(e.stack); if (process.env.DEBUG) console.log(e.stack); }); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('dialog', (d) => d.accept());
  await p.goto('file://' + encodeURI(path.join(__dirname, '../office/Mon Office.html')));
  const save = async (btn, name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(btn)]); await d.saveAs(path.join(out, name)); };
  const open = async (f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('#open')]); await c.setFiles(path.join(out, f)); };
  const shot = (n) => p.screenshot({ path: path.join(out, n) });
  // Texte
  await p.click('[data-new=texte]'); await p.fill('#title', 'Ma lettre');
  await p.click('#page'); await p.selectOption('#block', 'h1'); await p.keyboard.type('Le château'); await p.keyboard.press('Enter');
  await p.selectOption('#block', 'p'); await p.keyboard.type('Il était '); await p.click('[data-cmd=bold]'); await p.keyboard.type('une fois'); await p.click('[data-cmd=bold]'); await p.keyboard.type(' & <fin>'); await p.keyboard.press('Enter');
  await p.click('[data-cmd=insertUnorderedList]'); await p.keyboard.type('épée'); await p.keyboard.press('Enter'); await p.keyboard.type('bouclier'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await p.selectOption('#fsize', '24'); await p.keyboard.type('Grand'); await p.keyboard.press('Enter');
  await p.selectOption('#tablemenu', 'new'); await p.click('#page td'); await p.keyboard.type('case'); await p.selectOption('#tablemenu', 'row'); assert.equal(await p.locator('#page > table > tbody > tr').count(), 4);
  const [img] = await Promise.all([p.waitForEvent('filechooser'), p.click('#addimg')]); await img.setFiles(path.join(__dirname, '../src/icon.png')); await p.waitForSelector('#page img');
  assert.match(await p.textContent('#count'), /mots/); await shot('1.png'); await save('#export', 'out.docx');
  await p.click('#back'); await p.click('text=Ma lettre'); assert.equal(await p.textContent('#page h1'), 'Le château'); const saved = await p.innerHTML('#page');
  assert(/font-size: 24pt[^>]*>Grand/.test(saved) && saved.includes('<li>bouclier</li></ul>') && !saved.includes('<p></p>'), saved.slice(0, 700)); await p.click('#back');
  await open('in.docx'); await p.waitForSelector('#page h1'); const h = await p.innerHTML('#page');
  assert(/<h1>.*Voyage/.test(h) && /bold[^>]*>gras/.test(h) && /<ul><li>.*pomme/.test(h) && /<ol><li>.*un</.test(h) && h.includes('B2') && h.includes('data:image/png'), h.slice(0, 900));
  await save('#export', 'round.docx'); await p.click('#back');
  // Tableur
  await p.click('[data-new=tableur]'); await p.fill('#title', 'Budget'); await p.click('#grid');
  const cell = (k) => p.locator(`td[data-k=${k}]`), type = async (k, v) => { await cell(k).click(); await p.keyboard.type(v); await p.keyboard.press('Enter'); }, get = (k) => cell(k).textContent();
  for (const [k, v] of Object.entries({ A1: 'Jeu', B1: 'Prix', A2: 'Pong', B2: '10', A3: 'Snake', B3: '12,5', B4: '=somme(B2:B3)', B5: '=SI(B4>20;"cher";1/0)', B6: '=moyenne(B2:B3)', C2: '=B2*2', D1: '=1/0', D2: '=D2+1', D3: '=BIDON(1)', D4: '25/12/2026', D5: '=D4+1', E1: '=-2^2+10%', E2: '="a"&"b;c"', E3: '=NB.SI(B2:B3;">11")', E4: '=SOMME.SI(A2:A3;"snake";B2:B3)', E5: '=ARRONDI(2,345;2)', E6: '=SOMME(A1:B3)', F1: '30 €', F2: '20%', F3: '=2+', F4: '=SI(1=2;1;"non")' })) await type(k, v);
  const want = { B4: '22,5', B5: 'cher', B6: '11,25', C2: '20', D1: '#DIV/0!', D2: '#CYCLE!', D3: '#NOM?', D4: '25/12/2026', D5: '26/12/2026', E1: '4,1', E2: 'ab;c', E3: '1', E4: '12,5', E5: '2,35', E6: '22,5', F2: '20\u202f%', F3: '#ERREUR!', F4: 'non' };
  for (const [k, v] of Object.entries(want)) assert.equal((await get(k)).replace(/\u00a0/g, '\u202f'), v, k);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await cell('C2').click(); await p.keyboard.press('Control+c'); await cell('C3').click(); await p.keyboard.press('Control+v'); assert.equal(await get('C3'), '25');
  await p.keyboard.press('Control+z'); assert.equal(await get('C3'), ''); await p.keyboard.press('Control+y'); assert.equal(await get('C3'), '25');
  await cell('A1').click(); await cell('B1').click({ modifiers: ['Shift'] }); await p.click('[data-s=bold]'); await p.evaluate(() => { const c = document.getElementById('cellbg'); c.value = '#ffe08a'; c.onchange(); });
  await cell('B2').click(); await cell('B4').click({ modifiers: ['Shift'] }); await p.selectOption('#format', 'eur'); assert.match(await get('B4'), /22,50.€/); assert.match(await p.textContent('#stats'), /Somme : 45/);
  await cell('C4').click(); await p.click('[data-s=sum]'); assert.equal(await get('C4'), '45'); await shot('2.png');
  await save('#export', 'out.xlsx'); await save('#csv', 'out.csv'); await p.click('#back');
  await open('in.xlsx'); await p.waitForSelector('td[data-k=B4]');
  assert.deepEqual([await get('A1'), await get('B4'), await get('B5'), await get('C1')], ['Jeu', '3,5', 'oui', '25/12/2026']); assert.equal(await p.evaluate(() => sh().cells.D1.v), '=RECHERCHEV(1;A1:B2;2)'); assert.equal(await p.locator('#tabs button').count(), 4); await p.click('#back');
  await open('out.xlsx'); await p.waitForSelector('td[data-k=B4]'); assert.match(await get('B4'), /22,50/); assert.equal(await get('E4'), '12,5'); await p.click('#back');
  await open('out.csv'); await p.waitForSelector('td[data-k=B4]'); assert.match(await get('B4'), /22,50/); await p.click('#back');
  await p.click('[data-new=tableur]'); await type('A1', '10 €'); await type('A2', '5 €'); await type('A3', '=SOMME(A1:A2)'); assert.match(await get('A3'), /15,00.€/); await p.click('#back');
  // Diaporama
  await p.click('[data-new=diapo]'); await p.fill('#title', 'Exposé'); const el0 = p.locator('#stage .el').first();
  await el0.dblclick(); await p.keyboard.type('Les volcans'); await p.locator('#stage').click({ position: { x: 5, y: 5 } }); assert.equal(await el0.textContent(), 'Les volcans');
  await p.click('[data-d=add]'); const [c2] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-d=img]')]); await c2.setFiles(path.join(__dirname, '../src/icon.png')); await p.waitForSelector('#stage img');
  const i = p.locator('#stage .el').last(), a = await i.boundingBox(); await p.mouse.move(a.x + 40, a.y + 40); await p.mouse.down(); await p.mouse.move(a.x + 160, a.y + 90, { steps: 5 }); await p.mouse.up();
  assert(Math.abs((await i.boundingBox()).x - a.x - 120) < 3); await shot('3.png'); await save('#export', 'out.pptx');
  await p.click('.thumb'); await p.click('#present'); await p.waitForSelector('#show .slide'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForSelector('#show', { state: 'hidden' });
  await p.evaluate(() => preparePrint()); await p.pdf({ path: path.join(out, 'diapo.pdf'), preferCSSPageSize: true }); await p.click('#back');
  await p.click('text=Ma lettre'); await p.evaluate(() => preparePrint()); await p.pdf({ path: path.join(out, 'texte.pdf'), preferCSSPageSize: true }); await p.click('#back');
  // Nouveautés : texte
  await p.click('[data-new=texte]'); await p.fill('#title', 'Version deux'); await p.click('#page'); await p.keyboard.type('Le chat dort. Le Chat mange.'); await p.keyboard.press('Enter'); await p.keyboard.type('Fin du chat');
  await p.keyboard.press('Control+f'); await p.fill('#ftext', 'chat'); await p.keyboard.press('Enter'); assert.equal(await p.textContent('#fcount'), '1 sur 3');
  await p.fill('#frep', 'chien'); await p.click('#rone'); assert.equal(await p.textContent('#fcount'), '1 sur 2'); assert.match(await p.textContent('#page'), /Le chien dort. Le Chat/); await p.click('#rall'); assert.equal(await p.textContent('#fcount'), '2 remplacements'); assert.match(await p.textContent('#page'), /Le chien mange.*Fin du chien/); await p.click('[data-close=findbar]');
  await p.keyboard.press('Control+End'); await p.click('#pagebreak'); await p.keyboard.type('Page deux '); await p.click('#link'); await p.fill('#lurl', 'exemple.fr'); await p.keyboard.press('Enter'); assert.equal(await p.locator('#page a').getAttribute('href'), 'https://exemple.fr');
  await p.keyboard.press('Control+Home'); await p.keyboard.press('Shift+End'); await p.evaluate(() => { const c = document.getElementById('hcolor'); c.onchange(); });
  await p.keyboard.press('Control+End'); await p.selectOption('#tablemenu', 'new'); await p.click('#page td'); await p.selectOption('#tablemenu', 'col'); assert.equal(await p.locator('#page tr').first().locator('td').count(), 4); await p.selectOption('#tablemenu', 'norow'); assert.equal(await p.locator('#page tr').count(), 2);
  await shot('5.png'); await save('#export', 'v2.docx'); await p.click('#back'); await open('v2.docx'); await p.waitForSelector('#page .pagebreak'); const v2 = await p.innerHTML('#page'); assert(v2.includes('href="https://exemple.fr"') && /background-color: rgb\(255, 230, 102\)/.test(v2), v2.slice(0, 600)); await p.click('#back');
  // Nouveautés : tableur
  await p.click('[data-new=tableur]'); await p.fill('#title', 'Ventes');
  for (const [k, v] of Object.entries({ A1: 'Mois', B1: 'Jeux', C1: 'Applis', A2: 'Mars', B2: '120', C2: '80', A3: 'Avril', B3: '90', C3: '140', A4: 'Mai', B4: '210', C4: '60', B6: '=SOMME(B2:B4)', B7: '=RECHERCHEV("avril";A2:C4;3;FAUX)', B8: '=SIERREUR(1/0;"raté")', B9: '=MEDIANE(B2:B4)', B10: '=ANNEE(AUJOURDHUI())-ANNEE(AUJOURDHUI())+2026' })) await type(k, v);
  assert.deepEqual([await get('B6'), await get('B7'), await get('B8'), await get('B9'), await get('B10')], ['420', '140', 'raté', '120', '2026']);
  await cell('A3').click(); await p.selectOption('#rowmenu', 'r1'); assert.equal(await p.evaluate(() => sh().cells.B7.v), '=SOMME(B2:B5)'); assert.equal(await get('B7'), '420'); await p.selectOption('#rowmenu', 'r-1'); assert.equal(await p.evaluate(() => sh().cells.B6.v), '=SOMME(B2:B4)');
  await cell('A1').click(); await cell('C4').click({ modifiers: ['Shift'] }); for (const g of ['bar', 'line', 'part']) await p.selectOption('#chartmenu', g); assert.equal(await p.locator('.chart').count(), 3);
  await p.evaluate(() => { sh().charts.forEach((g, i) => { g.x = 360 + (i % 2) * 475; g.y = 26 + (i >> 1) * 310; }); drawCharts(); }); const gb = await p.locator('.chart .plot svg').first().boundingBox(); await p.mouse.move(gb.x + 200, gb.y + 100); assert.match(await p.textContent('#tip'), /Jeux.*Applis/); await shot('6.png');
  await cell('B1').click(); await cell('A1').click(); await cell('C4').click({ modifiers: ['Shift'] }); await p.selectOption('#sortmenu', '1'); assert.deepEqual([await get('A1'), await get('A2'), await get('B2'), await get('A4')], ['Mois', 'Avril', '90', 'Mars']);
  await p.click('text=+ Feuille'); await type('A1', "='Feuille 1'!B6*2"); assert.equal(await get('A1'), '840'); await p.locator('#tabs button').first().dblclick(); await p.keyboard.type("L'an"); await p.keyboard.press('Enter'); await p.locator('#tabs button').nth(1).click(); assert.equal(await p.evaluate(() => sh().cells.A1.v), "='L''an'!B6*2"); assert.equal(await get('A1'), '840'); await type('A2', '=Rien!A1'); assert.equal(await get('A2'), '#REF!');
  await save('#export', 'v2.xlsx'); await p.click('#back'); await open('v2.xlsx'); await p.waitForSelector('td[data-k=B6]'); assert.equal(await get('B6'), '420'); await p.locator('#tabs button').nth(1).click(); assert.equal(await get('A1'), '840'); await p.click('text=Supprimer la feuille'); assert.equal(await p.locator('#tabs button').count(), 2); await p.click('#back');
  // Nouveautés : diaporama
  await p.click('[data-new=diapo]'); await p.fill('#title', 'Formes'); await p.click('[data-d=rect]'); await p.click('[data-d=behind]'); await p.click('[data-d=ellipse]'); await p.selectOption('#theme', '1'); await p.click('[data-d=add]'); await shot('7.png'); const model = await p.evaluate(() => doc.data);
  await save('#export', 'v2.pptx'); await p.click('#back'); await open('v2.pptx'); await p.waitForSelector('#stage .el'); assert.deepEqual(await p.evaluate(() => doc.data), model); await p.click('#back');
  if (fs.existsSync(path.join(out, 'in.pptx'))) { await open('in.pptx'); await p.waitForSelector('#stage .el'); await shot('8.png'); await p.click('#back'); }
  // Nouveautés : sauvegarde et anciens documents
  await p.waitForTimeout(500); const total = await p.locator('#docs li').count(); await save('#saveall', 'tout.monoffice'); await open('tout.monoffice'); await p.waitForFunction(() => document.getElementById('toast').textContent.includes('déjà là')); assert.equal(await p.locator('#docs li').count(), total);
  const other = await b.newContext({ acceptDownloads: true }), q = await other.newPage(); await q.goto(p.url()); const [oc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#open')]); await oc.setFiles(path.join(out, 'tout.monoffice')); await q.waitForFunction((k) => document.querySelectorAll('#docs li').length === k, total); await other.close();
  fs.writeFileSync(path.join(out, 'mal.monoffice'), JSON.stringify({ app: 'mon-office', docs: [{ id: 'v1', kind: 'tableur', name: 'Vieux', data: { cells: { A1: { v: '7' } }, widths: {}, rows: 100, cols: 26 } }, { id: 'x', kind: 'texte', name: 'Piège', data: { html: '<p onclick="1">ok<img src="x" onerror="window.bad=1"><script>window.bad=1</' + 'script></p>' } }] }));
  await open('mal.monoffice'); await p.click('text=Vieux'); assert.equal(await get('A1'), '7'); await p.click('#back'); await p.click('text=Piège'); assert.equal(await p.innerHTML('#page'), '<p>ok<img></p>'); assert.equal(await p.evaluate(() => window.bad), undefined); await p.click('#back');
  await p.locator('.copy').first().click(); await p.waitForFunction((k) => document.querySelectorAll('#docs li').length === k, total + 3); await shot('9.png');
  fs.writeFileSync(path.join(out, 'x.docx'), 'abc'); await open('x.docx'); await p.waitForFunction(() => document.getElementById('toast').textContent.includes('ne peut pas être lu')); await shot('4.png');
  const n = await p.locator('#docs li').count(); await p.locator('.del').first().click(); await p.waitForFunction((k) => document.querySelectorAll('#docs li').length === k - 1, n);
  assert.deepEqual(errors.filter((e) => !/invalid|zip|Error: /.test(e)), []); console.log('OK office'); await b.close();
})().catch(async (e) => { console.error(e); if (global.pg) console.log(await pg.evaluate(() => JSON.stringify({ doc: doc && { ...doc, data: JSON.stringify(doc.data).slice(0, 300) }, page: document.getElementById('page').innerHTML.slice(0, 300), toast: document.getElementById('toast').textContent, home: document.getElementById('home').hidden }))); process.exit(1); });
