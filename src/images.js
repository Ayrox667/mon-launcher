// Images automatiques : un jeu sans image reçoit un petit dessin, choisi d'après son nom et toujours le même.
const PALETTES_IMAGE = [ // fond, milieu, clair, touche de couleur
  ['#17324a', '#24506f', '#8fc3e8', '#e8b84a'], ['#3a2342', '#5d3a69', '#d3a8e0', '#f0b45a'], ['#163d38', '#285c54', '#8fe0c0', '#f4d06f'], ['#23452c', '#356741', '#a9d9a0', '#f2c94c'],
  ['#4a2a1c', '#74432b', '#f0b48a', '#ffd166'], ['#1f2a55', '#344381', '#a9b8f5', '#ff9d7a'], ['#4b2030', '#75344a', '#f2a9b8', '#f7c873'], ['#2a3138', '#46515c', '#c3ced8', '#f0a03c'],
];
function graineDe(g) { // un nombre bien mélangé, pour que deux jeux voisins n'aient pas la même couleur
  let n = [...g.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  return (n ^ (n >>> 13)) >>> 0;
}
const paletteDe = (g) => PALETTES_IMAGE[graineDe(g) % PALETTES_IMAGE.length];
const DESSINS = {
  route: ([a, b, , d]) => `<path d="M60 200 140 60h40l80 140z" fill="${b}"/><path d="M158 60h4l8 140h-20z" fill="${d}"/><rect x="144" y="124" width="32" height="52" rx="9" fill="#e5674e"/><rect x="150" y="136" width="20" height="13" rx="3" fill="${a}"/>`,
  chateau: ([, b, , d]) => `<path d="M90 200V90h30v18h20V90h40v18h20V90h30v110z" fill="${b}"/><path d="M142 200v-34a18 18 0 0 1 36 0v34z" fill="${d}"/>`,
  raquettes: ([, b, c]) => `<path d="M160 30v140" stroke="${b}" stroke-width="4" stroke-dasharray="10 10"/><rect x="92" y="62" width="12" height="60" rx="6" fill="${c}"/><rect x="216" y="88" width="12" height="60" rx="6" fill="${c}"/><circle cx="178" cy="98" r="11" fill="#f4f5f6"/>`,
  laby: ([, , c, d]) => `<path d="M105 45h110v110H125V75h60v50h-30" fill="none" stroke="${c}" stroke-width="13"/><circle cx="155" cy="101" r="8" fill="${d}"/>`,
  blocs: ([, b, c, d]) => `<path d="M100 130h30v30h-30zM132 130h30v30h-30zM132 98h30v30h-30z" fill="${c}"/><path d="M164 130h30v30h-30zM196 130h30v30h-30zM196 98h30v30h-30z" fill="${b}"/><path d="M148 34h30v30h-30zM180 34h30v30h-30z" fill="${d}"/>`,
  serpent: ([, , c, d]) => `<path d="M100 140h70V95h45V60" fill="none" stroke="${c}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/><circle cx="118" cy="72" r="11" fill="${d}"/>`,
  espace: ([, b, c, d]) => `<circle cx="160" cy="104" r="44" fill="${d}"/><ellipse cx="160" cy="104" rx="76" ry="15" fill="none" stroke="${c}" stroke-width="7" transform="rotate(-18 160 104)"/><g fill="${c}"><circle cx="92" cy="46" r="3"/><circle cx="236" cy="42" r="4"/><circle cx="226" cy="164" r="3"/><circle cx="40" cy="120" r="3"/><circle cx="288" cy="96" r="3"/></g><circle cx="106" cy="160" r="9" fill="${b}"/>`,
  cartes: ([a, b, , d]) => `<rect x="104" y="54" width="66" height="94" rx="9" fill="${b}" transform="rotate(-12 137 101)"/><rect x="146" y="50" width="66" height="94" rx="9" fill="#f4f5f6" transform="rotate(9 179 97)"/><path d="M179 80l15 18-15 18-15-18z" fill="${d}" stroke="${a}" stroke-width="0" transform="rotate(9 179 97)"/>`,
  lettres: ([a, b, c, d]) => `<rect x="86" y="78" width="44" height="44" rx="9" fill="${b}"/><rect x="138" y="78" width="44" height="44" rx="9" fill="${d}"/><rect x="190" y="78" width="44" height="44" rx="9" fill="${c}"/><g font-family="system-ui,sans-serif" font-size="25" font-weight="700" text-anchor="middle"><text x="108" y="109" fill="${c}">M</text><text x="160" y="109" fill="${a}">O</text><text x="212" y="109" fill="${a}">T</text></g>`,
  ballon: ([a, b]) => `<path d="M0 150h320v50H0z" fill="${b}"/><circle cx="160" cy="112" r="40" fill="#f4f5f6"/><path d="M160 94l17 13-7 20h-20l-7-20z" fill="${a}"/>`,
  montagnes: ([, b, c, d]) => `<circle cx="214" cy="52" r="18" fill="${d}"/><path d="M0 200 90 92l54 62 62-80 114 126z" fill="${b}"/><path d="M206 74l24 27-15 6-10-7-13 8-7-8z" fill="${c}"/>`,
  vagues: ([, b, c, d]) => `<circle cx="160" cy="92" r="38" fill="${d}"/><path d="M0 116q40-24 80 0t80 0 80 0 80 0v84H0z" fill="${b}"/><path d="M0 148q40-20 80 0t80 0 80 0 80 0" fill="none" stroke="${c}" stroke-width="5"/>`,
  foret: ([, b, c, d]) => `<circle cx="112" cy="50" r="15" fill="${d}"/><path d="M50 172l38-80 38 80zM194 172l38-80 38 80z" fill="${b}"/><path d="M112 172l48-108 48 108z" fill="${c}" opacity=".75"/><path d="M0 170h320v30H0z" fill="${b}"/>`,
  ville: ([, b, c, d]) => `<circle cx="222" cy="46" r="16" fill="${c}"/><path d="M60 200v-86h42V72h46v58h34V88h50v44h34v68z" fill="${b}"/><path d="M114 86h9v12h-9zM128 86h9v12h-9zM114 108h9v12h-9zM196 102h9v12h-9zM212 102h9v12h-9zM196 124h9v12h-9zM76 128h9v12h-9z" fill="${d}"/>`,
};
const MOTS = [[/cours|voitur|moto|kart|rac(e|ing)|rout/, 'route'], [/donjon|chateau|chevalier|royaume|dragon|roi/, 'chateau'], [/pong|tennis/, 'raquettes'], [/laby|maze/, 'laby'], [/tetris|blo[ck]|brique|cube|2048/, 'blocs'],
  [/snake|serpent/, 'serpent'], [/espace|space|lune|etoile|galax|planet|astro/, 'espace'], [/carte|solitaire|poker|memory|uno/, 'cartes'], [/quiz|mots?\b|lettre|pendu/, 'lettres'], [/foot|ballon|basket|sport/, 'ballon'], [/foret|bois|jungle/, 'foret'], [/mer|ocean|pirate|bateau|peche/, 'vagues'], [/ville|city/, 'ville']];
const DIVERS = ['montagnes', 'vagues', 'foret', 'ville'];
function dessinDe(g) {
  const nom = plain(g.name), trouve = MOTS.find(([m]) => m.test(nom));
  return trouve ? trouve[1] : DIVERS[(graineDe(g) >>> 4) % DIVERS.length];
}
function imageAuto(g) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 320 200');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.innerHTML = DESSINS[dessinDe(g)](paletteDe(g)); // des dessins écrits ici, jamais un nom
  return svg;
}
