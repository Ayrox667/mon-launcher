const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; }
let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500); }
function dialogue(title, ...kids) {
  const d = $('dialog'); d.replaceChildren(el('h2', { textContent: title }), ...kids); d.showModal(); return d;
}
const fermer = () => $('dialog').close();
function pickFile(accept) {
  return new Promise((ok) => { const f = $('file'); f.accept = accept; f.value = ''; f.onchange = () => ok(f.files[0]); f.oncancel = () => ok(null); f.click(); });
}
function download(data, name, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name.replace(/[\\/:*?"<>|]/g, ' ') });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const toDataURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
// canvas.toBlob ne répond parfois jamais : on passe par toDataURL
const imageBlob = (c, type = 'image/png', q) => { const [t, s] = c.toDataURL(type, q).split(','); return s ? new Blob([Uint8Array.from(atob(s), (x) => x.charCodeAt(0))], { type: t.slice(5).split(';')[0] }) : null; };
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = src; });
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const PNG = /^data:image\/png;base64,[\w+/=]+$/;

// Documents : gardés sur l'ordinateur, enregistrés tout seuls
let dbReady;
function store(mode, fn) {
  dbReady ??= new Promise((ok, no) => { const r = indexedDB.open(APP.key, 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  return dbReady.then((db) => new Promise((ok, no) => { const t = db.transaction('docs', mode), q = fn(t.objectStore('docs')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }));
}
let doc = null, timer, dirty = false;
async function flush() {
  clearTimeout(timer); if (!doc || !dirty) return; dirty = false;
  APP.save?.(); doc.date = Date.now();
  try { await store('readwrite', (s) => s.put(doc)); $('saved').textContent = 'Enregistré'; }
  catch { dirty = true; $('saved').textContent = ''; toast("L'enregistrement n'a pas marché. L'ordinateur est peut-être plein."); }
}
function changed() { dirty = true; $('saved').textContent = 'Enregistrement…'; clearTimeout(timer); timer = setTimeout(flush, 300); }
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
// Appelé par le launcher juste avant de fermer la fenêtre : rien n'est perdu
window.terminer = async () => { if ($('saved').textContent === 'Enregistrement…') { await flush(); await store('readonly', (s) => s.count()); } };
async function home() {
  await flush(); if (doc) APP.close?.(); doc = null; document.title = APP.nom; $('edit').hidden = true; $('home').hidden = false;
  const docs = (await store('readonly', (s) => s.getAll())).sort((a, b) => b.date - a.date);
  $('saveall').disabled = !docs.length;
  $('docs').replaceChildren(...docs.map((d) => {
    const open = el('button', { className: 'open' }, el('div', { className: 'view' }, APP.view(d)), el('b', { textContent: d.name }), el('small', { textContent: APP.meta(d) }));
    open.onclick = () => openDoc(d);
    return el('div', { className: 'doc' }, open, el('div', { className: 'acts' },
      el('button', { className: 'flat', textContent: 'Copier', onclick: async () => { await store('readwrite', (s) => s.put({ ...d, id: crypto.randomUUID(), name: `${d.name} (copie)`, date: Date.now() })); home(); } }),
      el('button', { className: 'flat', textContent: 'Supprimer', onclick: async () => { if (!confirm(`Supprimer « ${d.name} » ? Tu ne pourras pas le récupérer.`)) return; await store('readwrite', (s) => s.delete(d.id)); home(); } })));
  }), ...(docs.length ? [] : [el('p', { className: 'empty', textContent: APP.vide })]));
}
async function openDoc(d) {
  try { await APP.open(d); } catch (e) { console.warn(e); return toast('Ce document ne peut pas être ouvert.'); }
  doc = d; dirty = false; $('home').hidden = true; $('edit').hidden = false; $('title').value = document.title = d.name; $('saved').textContent = ''; APP.show?.();
}
const create = async (name, data) => { await openDoc({ id: crypto.randomUUID(), name, date: Date.now(), data }); changed(); };
async function restore(file) {
  try {
    const b = JSON.parse(await file.text()); if (b.app !== APP.key || !Array.isArray(b.docs)) throw 0;
    const have = new Map((await store('readonly', (s) => s.getAll())).map((d) => [d.id, JSON.stringify(d.data)])); let n = 0;
    for (const d of b.docs) {
      if (!d.data || !APP.valid(d.data)) continue;
      const c = { id: String(d.id), name: String(d.name).slice(0, 60), date: Number(d.date) || Date.now(), data: d.data }, same = have.get(c.id);
      if (same === JSON.stringify(c.data)) continue; if (same) { c.id = crypto.randomUUID(); c.name += ' (sauvegarde)'; }
      await store('readwrite', (s) => s.put(c)); n++;
    }
    await home(); toast(n ? `Récupéré : ${n}` : 'Tout est déjà là.');
  } catch { toast("Ce fichier n'est pas une sauvegarde de cette appli."); }
}
function startApp() {
  $('home').prepend(el('div', { className: 'top' }, el('h1', { textContent: APP.nom }),
    el('button', { className: 'flat', textContent: 'Restaurer', onclick: async () => { const f = await pickFile('.sauvegarde'); if (f) restore(f); } }),
    el('button', { id: 'saveall', className: 'flat', textContent: 'Tout sauvegarder', onclick: async () => { download(JSON.stringify({ app: APP.key, docs: await store('readonly', (s) => s.getAll()) }), `${APP.nom} ${new Date().toISOString().slice(0, 10)}.sauvegarde`, 'application/json'); } }),
    ...APP.boutons()));
  $('back').onclick = home;
  $('title').oninput = () => { doc.name = $('title').value.trim() || 'Sans nom'; document.title = doc.name; changed(); };
  $('title').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('title').blur(); };
  home();
}
