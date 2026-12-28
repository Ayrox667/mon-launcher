// Statistiques et galerie de captures
const temps = (s) => (s ? duration(s) : '0 min');
let semaine = 0; // 0 = cette semaine, -1 = la précédente

function lundi(decalage) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + decalage * 7);
  return d;
}
function drawStats() {
  const jeux = current.games.filter((g) => g.category === 'jeux'), debut = lundi(semaine);
  const jours = Array.from({ length: 7 }, (_, i) => { const d = new Date(debut); d.setDate(d.getDate() + i); return d; });
  const du = (g, d) => g.jours?.[cleJour(d)] || 0, total = (d) => jeux.reduce((n, g) => n + du(g, d), 0);
  const valeurs = jours.map(total), somme = valeurs.reduce((a, b) => a + b, 0), today = cleJour(new Date());
  $('s-jour').textContent = temps(total(new Date()));
  $('s-semaine').textContent = temps(Array.from({ length: 7 }, (_, i) => { const d = lundi(0); d.setDate(d.getDate() + i); return total(d); }).reduce((a, b) => a + b, 0));
  $('s-total').textContent = temps(jeux.reduce((n, g) => n + g.seconds, 0));
  const court = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  $('s-titre').textContent = `Du ${court(jours[0])} au ${court(jours[6])} : ${temps(somme)}`;
  $('s-apres').disabled = semaine === 0;
  // L'échelle s'arrête sur un nombre rond
  const max = Math.max(...valeurs), pas = [600, 1800, 3600, 7200, 14400, 28800].find((p) => max <= p * 2) || 43200, haut = pas * 2;
  $('s-graphe').replaceChildren(...[2, 1, 0].map((n) => { const l = document.createElement('i'); l.style.bottom = `${n * 50}%`; l.dataset.v = n ? temps(pas * n) : '0'; return l; }), ...jours.map((d, i) => {
    const b = document.createElement('button'), bar = document.createElement('b'), name = document.createElement('span'), tip = document.createElement('em');
    bar.style.height = `${(valeurs[i] / haut) * 100}%`;
    bar.hidden = !valeurs[i];
    name.textContent = d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
    if (cleJour(d) === today) name.className = 'today';
    const best = jeux.filter((g) => du(g, d)).sort((x, y) => du(y, d) - du(x, d))[0];
    tip.textContent = `${temps(valeurs[i])}${best ? `, surtout ${best.name}` : ''}`;
    tip.style.bottom = `calc(${(valeurs[i] / haut) * 100}% + 8px)`;
    b.setAttribute('aria-label', `${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : ${tip.textContent}`);
    b.append(bar, tip, name);
    return b;
  }));
  const tous = $('s-periode').value === 'tout', tps = (g) => (tous ? g.seconds : jours.reduce((n, d) => n + du(g, d), 0));
  const top = jeux.filter((g) => tps(g)).sort((a, b) => tps(b) - tps(a)).slice(0, 5);
  $('s-top').replaceChildren(...top.map((g) => {
    const li = document.createElement('li'), name = document.createElement('b'), bar = document.createElement('i'), t = document.createElement('span');
    name.textContent = g.name;
    bar.style.setProperty('--part', tps(g) / tps(top[0]));
    t.textContent = temps(tps(g));
    li.append(name, bar, t);
    return li;
  }));
  $('s-vide').hidden = top.length > 0;
}
$('stats-ouvrir').onclick = async () => { semaine = 0; current = await launcher.state(); ouvrirCentre('stats'); };
$('s-avant').onclick = () => { semaine--; drawStats(); };
$('s-apres').onclick = () => { semaine++; drawStats(); };
$('s-periode').onchange = drawStats;

// Galerie
let photos = [], photo = -1, photoJeu = null;
const adresse = (kind, nom) => `media://${kind}/${photoJeu}/${encodeURIComponent(nom)}`;
async function openGalerie(id, nom) {
  photoJeu = id;
  photos = await launcher.captures(photoJeu);
  photo = photos.indexOf(nom); // -1 : toutes
  $('g-titre').textContent = `Captures de ${nameOf(photoJeu)}`;
  drawGalerie();
  $('galerie').showModal();
}
function drawGalerie() {
  const une = photo >= 0;
  $('g-erreur').textContent = '';
  $('g-liste').hidden = une;
  $('g-une').hidden = !une;
  $('g-vide').hidden = photos.length > 0;
  if (une) {
    $('g-image').src = adresse('capture', photos[photo]);
    $('g-nom').textContent = photos[photo].replace(/\.\w+$/, '');
    $('g-avant').disabled = photo === 0;
    $('g-apres').disabled = photo === photos.length - 1;
  } else {
    $('g-image').removeAttribute('src');
    $('g-liste').replaceChildren(...photos.map((nom, i) => {
      const b = document.createElement('button'), img = document.createElement('img');
      img.src = adresse('vignette', nom);
      img.loading = 'lazy';
      img.alt = `Capture du ${nom.replace(/\.\w+$/, '')}`;
      b.append(img);
      b.onclick = () => { photo = i; drawGalerie(); };
      return b;
    }));
  }
}
const glisser = (d) => { if (photos[photo + d] && photo >= 0) { photo += d; drawGalerie(); } };
$('captures').onclick = () => openGalerie(selected);
$('galerie-fermer').onclick = () => $('galerie').close();
$('g-retour').onclick = () => { photo = -1; drawGalerie(); };
$('g-avant').onclick = () => glisser(-1);
$('g-apres').onclick = () => glisser(1);
document.addEventListener('keydown', (e) => { if (!$('galerie').open) return; if (e.key === 'ArrowLeft') glisser(-1); if (e.key === 'ArrowRight') glisser(1); }); // sur document : la vignette cliquée disparaît et emporte le focus
$('g-montrer').onclick = () => launcher.captureMontrer(photoJeu, photos[photo]);
$('g-retoucher').onclick = async () => {
  const r = await launcher.captureRetoucher(photoJeu, photos[photo]);
  if (r.error) $('g-erreur').textContent = r.error;
  else $('galerie').close();
};
$('g-couverture').onclick = async () => {
  const r = await launcher.captureImage(photoJeu, photos[photo]);
  if (r.error) $('g-erreur').textContent = r.error;
  else $('galerie').close();
};
$('g-jeter').onclick = async () => {
  const r = await launcher.captureJeter(photoJeu, photos[photo]);
  if (r.error) { $('g-erreur').textContent = r.error; return; }
  photos.splice(photo, 1);
  photo = Math.min(photo, photos.length - 1);
  drawGalerie();
};
