/* ----- Outils du jeu ----- */
const R = Object.fromEntries(JSON.parse(document.getElementById('reglages').textContent).map((r) => [r.cle, r.val])); // tes réglages : R.vitesse, R.vies...
const L = 960, H = 600; // taille du jeu
const hasard = (a, b) => a + Math.random() * (b - a), auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)], borne = (v, a, b) => Math.min(b, Math.max(a, v));
document.title = R.titre;
const cadre = document.createElement('div'); cadre.id = 'ecran'; document.body.append(cadre);
let etat = 'menu', jeu = null, score = 0;

// Sons, faits par l'ordinateur : son(hauteur, durée en secondes, glissement)
let audio;
function son(hauteur, duree = 0.12, glisse = 0, type = 'square') {
  if (R.sons === false) return;
  try {
    audio ??= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.setValueAtTime(hauteur, t); o.frequency.linearRampToValueAtTime(Math.max(30, hauteur + glisse), t + duree); g.gain.setValueAtTime(0.06, t); g.gain.linearRampToValueAtTime(0, t + duree); o.connect(g).connect(audio.destination); o.start(); o.stop(t + duree);
  } catch { /* pas de son sur cet ordinateur */ }
}

// Touches : T.gauche, T.droite, T.haut, T.bas, T.action. Flèches, ZQSD, espace ou manette
const T = {}, TOUCHES = { ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite', ArrowUp: 'haut', KeyW: 'haut', ArrowDown: 'bas', KeyS: 'bas', Space: 'action' };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) return pause();
  const t = TOUCHES[e.code]; if (!t || (etat !== 'joue' && e.target.tagName === 'BUTTON')) return;
  e.preventDefault(); if (!e.repeat && etat === 'joue') { T[t] = true; jeu.touche?.(t); }
});
addEventListener('keyup', (e) => { const t = TOUCHES[e.code]; if (t) T[t] = false; });
addEventListener('blur', () => { for (const t in T) T[t] = false; if (etat === 'joue' && jeu.dessin) pause(); });
let manette = {};
function lireManette() {
  const m = navigator.getGamepads?.()[0]; if (!m) return; const b = (n) => !!m.buttons[n]?.pressed, n = { gauche: b(14) || m.axes[0] < -0.4, droite: b(15) || m.axes[0] > 0.4, haut: b(12) || m.axes[1] < -0.4, bas: b(13) || m.axes[1] > 0.4, action: b(0) };
  for (const t in n) if (n[t] !== !!manette[t]) { if (etat === 'joue') { T[t] = n[t]; if (n[t]) jeu.touche?.(t); } else if (n[t] && t === 'action') cadre.querySelector('button')?.click(); } manette = n;
}

// Menus
function montrer(titre, texte, ...boutons) {
  cadre.replaceChildren(Object.assign(document.createElement('h1'), { textContent: titre }), Object.assign(document.createElement('p'), { textContent: texte }), ...boutons.map(([nom, faire]) => Object.assign(document.createElement('button'), { textContent: nom, onclick: faire })));
  cadre.hidden = false; for (const t in T) T[t] = false; cadre.querySelector('button')?.focus();
}
const cle = () => `record ${location.pathname}`, record = () => Number(localStorage.getItem(cle())) || 0;
function menu() { etat = 'menu'; montrer(R.titre, `${jeu.aide}${record() ? ` Record : ${record()}.` : ''}`, ['Jouer', commencer]); }
function commencer() { score = 0; cadre.hidden = true; etat = 'joue'; document.activeElement?.blur(); jeu.nouveau(); }
function pause() { if (etat === 'joue') { etat = 'pause'; montrer('Pause', jeu.aide, ['Continuer', reprendre], ['Recommencer', commencer]); } else if (etat === 'pause') reprendre(); }
function reprendre() { cadre.hidden = true; etat = 'joue'; document.activeElement?.blur(); }
function fin(gagne, texte = '') {
  if (etat !== 'joue') return; etat = 'fin'; const mieux = score > record(); if (mieux) localStorage.setItem(cle(), score); son(gagne ? 520 : 200, 0.5, gagne ? 400 : -140);
  montrer(gagne ? 'Gagné !' : 'Perdu', `${texte} Score : ${score}.${mieux ? ' Nouveau record !' : ` Record : ${record()}.`}`, ['Rejouer', commencer]);
}

// Dessin : l'image garde ses proportions, et la vitesse est la même sur tous les écrans
let toile, d;
const image = (dessin, x, y, taille, tourne = 0, miroir = false) => { d.save(); d.translate(x, y); d.rotate(tourne); if (miroir) d.scale(-1, 1); d.font = `${taille}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = '#fff'; d.fillText(dessin, 0, taille * 0.06); d.restore(); };
const ecrire = (texte, x, y, taille = 22, cote = 'left', couleur = '#fff') => { d.font = `700 ${taille}px system-ui, sans-serif`; d.textAlign = cote; d.textBaseline = 'middle'; d.lineWidth = taille / 6; d.lineJoin = 'round'; d.strokeStyle = '#0008'; d.strokeText(texte, x, y); d.fillStyle = couleur; d.fillText(texte, x, y); };
let eclats = []; // petites explosions
const eclater = (x, y, couleur, n = 14) => { for (let i = 0; i < n; i++) eclats.push({ x, y, vx: hasard(-4, 4), vy: hasard(-4, 4), vie: 30, couleur }); };
function demarrer(leJeu) {
  jeu = leJeu;
  if (jeu.dessin) {
    toile = document.createElement('canvas'); document.body.prepend(toile); d = toile.getContext('2d');
    const regler = () => { const z = Math.min(innerWidth / L, innerHeight / H), p = devicePixelRatio || 1; toile.style.width = `${L * z}px`; toile.style.height = `${H * z}px`; toile.width = L * z * p; toile.height = H * z * p; d.setTransform(z * p, 0, 0, z * p, 0, 0); }; addEventListener('resize', regler); regler();
    jeu.nouveau();
  }
  let avant = performance.now(), reste = 0;
  const tour = (t) => {
    lireManette(); reste = Math.min(100, reste + t - avant); avant = t;
    while (reste >= 1000 / 60) { reste -= 1000 / 60; if (etat === 'joue') { jeu.faire?.(); for (const e of eclats) { e.x += e.vx; e.y += e.vy; e.vie--; } eclats = eclats.filter((e) => e.vie > 0); } }
    if (jeu.dessin) { d.save(); d.beginPath(); d.rect(0, 0, L, H); d.clip(); jeu.dessin(); d.restore(); } requestAnimationFrame(tour);
  };
  requestAnimationFrame(tour); menu();
}
const dessinerEclats = () => { for (const e of eclats) { d.globalAlpha = e.vie / 30; d.fillStyle = e.couleur; d.fillRect(e.x - 3, e.y - 3, 6, 6); } d.globalAlpha = 1; };
const coeurs = (n) => { for (let i = 0; i < n; i++) image('❤️', L - 28 - i * 32, 30, 24); };
