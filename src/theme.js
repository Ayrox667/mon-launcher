// Couleurs et petites fonctions communes au launcher et à la recherche rapide
const $ = (id) => document.getElementById(id);
// La couleur est libre : on adapte le texte, et la couleur elle-même si elle se confond avec le fond.
const clair = matchMedia('(prefers-color-scheme: light)');
function paint(color) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const style = document.documentElement.style, set = (k, v) => style.setProperty(k, v);
  const lost = clair.matches ? light > 0.75 : light < 0.012;
  set('--accent', !lost ? color : clair.matches ? '#20262c' : '#eceff1');
  set('--on-accent', (lost ? !clair.matches : light > 0.2) ? '#14202b' : '#ffffff');
  set('--accent-text', lost ? 'var(--accent)' : clair.matches ? (light < 0.18 ? color : `color-mix(in srgb, ${color} 45%, black)`)
    : light > 0.25 ? color : `color-mix(in srgb, ${color} 35%, white)`);
}

// Sans image, chaque élément a une teinte discrète et ses initiales, toujours les mêmes.
const TINTS = ['#2c3a4a', '#33433b', '#463834', '#3b3548', '#2d4246', '#47402f', '#432f39', '#363c42'];
const tint = (g) => TINTS[[...g.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
const initials = (g) => g.sigle || (g.name.match(/[\p{L}\p{N}]+/gu) || ['?']).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
