let games = [], shown = [], at = 0;
const icons = new Map(); // vraies icônes des applis
async function loadIcons() {
  for (const g of shown.filter((x) => x.type === 'native' && !x.thumb && !icons.has(x.id))) { icons.set(g.id, null); const src = await launcher.icon(g.id); if (src) { icons.set(g.id, src); draw(); } }
}
function rows() {
  const query = plain($('q').value.trim()), score = (g) => { const n = plain(g.name); return n.startsWith(query) ? 0 : n.includes(` ${query}`) ? 1 : n.includes(query) ? 2 : 9; };
  shown = games.filter((g) => score(g) < 9).sort((a, b) => (query ? score(a) - score(b) : 0) || !!b.favori - !!a.favori || (b.last || 0) - (a.last || 0)).slice(0, 7);
  at = 0;
  draw();
  loadIcons();
}
function draw() {
  $('none').hidden = shown.length > 0;
  $('rows').replaceChildren(...shown.map((g, i) => {
    const li = document.createElement('li'), name = document.createElement('b'), label = document.createElement('span'), src = g.thumb ? `media://image/${g.thumb}` : g.icone || icons.get(g.id);
    const art = document.createElement(src ? 'img' : 'i');
    if (src) { art.src = src; art.alt = ''; } else { art.textContent = initials(g); art.style.background = tint(g); }
    name.textContent = g.name;
    label.textContent = g.running ? 'En cours' : g.label;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', i === at);
    li.onmousemove = () => { if (at !== i) { at = i; for (const [n, el] of [...$('rows').children].entries()) el.setAttribute('aria-selected', n === at); } };
    li.onclick = () => launcher.rapidePlay(g.id);
    li.append(art, name, label);
    return li;
  }));
}
function fill(s) {
  paint(s.config.couleur);
  games = s.games.filter((g) => g.found);
  $('q').value = '';
  rows();
  $('q').focus();
}
$('q').oninput = rows;
document.onkeydown = (e) => {
  if (e.key === 'Escape') launcher.rapideClose();
  else if (e.key === 'Enter') { if (shown[at]) launcher.rapidePlay(shown[at].id); } else if (['ArrowDown', 'ArrowUp'].includes(e.key) && shown.length) {
    e.preventDefault();
    at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
    draw();
  }
};
launcher.onState(fill);
launcher.state().then(fill);
