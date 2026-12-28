// Calculs et conversions de la recherche rapide : « 15% de 80 », « 10 miles en km ». Rien n'est exécuté, tout est lu à la main
const nombreFr = (n) => { const v = Number(n.toPrecision(12)); return Math.abs(v) >= 1e15 || (v && Math.abs(v) < 1e-6) ? String(v).replace('.', ',') : v.toLocaleString('fr-FR', { maximumFractionDigits: 8 }); };
const resultat = (n) => ({ valeur: n, texte: nombreFr(n), copie: nombreFr(n).replace(/[\s\u202f\u00a0]/g, '') });

function calculer(brut) {
  const s = plain(brut).replace(/(\d)[\s\u202f\u00a0]+(?=\d{3}(?!\d))/g, '$1').replace(/,/g, '.').replace(/racine(?: carree)?(?: de)?/g, '√').replace(/(\d|\)|%)\s*[x×]\s*(?=[\d(√.-])/g, '$1*').replace(/%\s*de\s/g, '%*').replace(/[÷:]/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[−–]/g, '-').replace(/\bpi\b|π/g, 'P').replace(/=\s*$/, '').replace(/\s+/g, '');
  if (!/^[\d.+\-*/^%()√P]+$/.test(s) || !/\d[+\-*/^%]|[)P%][+\-*/^]|√|P[+\-*/^]/.test(s) || s.length > 200) return null; // un nombre seul n'est pas un calcul
  let i = 0;
  const somme = () => {
    let v = produit();
    while ('+-'.includes(s[i]) && s[i]) {
      const signe = s[i++] === '+' ? 1 : -1, debut = i, b = produit();
      v += signe * (/^[\d.]+%$/.test(s.slice(debut, i)) ? v * b : b); // 80 + 15% : quinze pour cent de 80 en plus
    }
    return v;
  };
  const produit = () => { let v = signe(); while ('*/'.includes(s[i]) && s[i]) { if (s[i++] === '*') v *= signe(); else v /= signe(); } return v; };
  const signe = () => { if (s[i] === '-') { i++; return -signe(); } if (s[i] === '+') { i++; return signe(); } return puissance(); };
  const puissance = () => { const v = valeur(); if (s[i] === '^') { i++; return v ** signe(); } return v; };
  const valeur = () => {
    let v;
    if (s[i] === '(') { i++; v = somme(); if (s[i++] !== ')') throw new Error('parenthèse'); } else if (s[i] === '√') { i++; v = Math.sqrt(valeur()); } else if (s[i] === 'P') { i++; v = Math.PI; } else {
      const m = /^(?:\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!m) throw new Error('nombre');
      i += m[0].length;
      v = Number(m[0]);
    }
    while (s[i] === '%') { i++; v /= 100; }
    return v;
  };
  try { const v = somme(); return i === s.length && Number.isFinite(v) ? resultat(v) : null; } catch { return null; }
}

// Chaque unité : son nom, sa famille, sa valeur, et les façons de l'écrire
const UNITES = [
  ['mm', 'longueur', 0.001, 'millimetre'], ['cm', 'longueur', 0.01, 'centimetre'], ['m', 'longueur', 1, 'metre'], ['km', 'longueur', 1000, 'kilometre'], ['pouces', 'longueur', 0.0254, 'pouce inch in'], ['pieds', 'longueur', 0.3048, 'pied foot feet ft'], ['yards', 'longueur', 0.9144, 'yard yd'], ['miles', 'longueur', 1609.344, 'mile mi'],
  ['mg', 'masse', 1e-6, 'milligramme'], ['g', 'masse', 0.001, 'gramme gr'], ['kg', 'masse', 1, 'kilo kilogramme'], ['tonnes', 'masse', 1000, 'tonne t'], ['livres', 'masse', 0.45359237, 'livre lb lbs'], ['onces', 'masse', 0.028349523125, 'once oz'],
  ['ml', 'volume', 0.001, 'millilitre'], ['cl', 'volume', 0.01, 'centilitre'], ['dl', 'volume', 0.1, 'decilitre'], ['L', 'volume', 1, 'l litre'], ['m³', 'volume', 1000, 'm3'], ['gallons', 'volume', 3.785411784, 'gallon'],
  ['secondes', 'temps', 1, 'seconde sec s'], ['minutes', 'temps', 60, 'minute min mn'], ['heures', 'temps', 3600, 'heure h'], ['jours', 'temps', 86400, 'jour j'], ['semaines', 'temps', 604800, 'semaine'],
  ['Ko', 'donnees', 1, 'ko kb'], ['Mo', 'donnees', 1000, 'mo mb'], ['Go', 'donnees', 1e6, 'go gb'], ['To', 'donnees', 1e9, 'to tb'],
  ['km/h', 'vitesse', 1, 'kmh'], ['m/s', 'vitesse', 3.6, 'ms'], ['mph', 'vitesse', 1.609344, 'miles/h'],
  ['°C', 'chaleur', null, 'c celsius degre'], ['°F', 'chaleur', null, 'f fahrenheit'], ['K', 'chaleur', null, 'k kelvin'],
];
const uniteDe = (mot) => { const u = plain(mot).replace(/^°/, ''), nu = u.replace(/s$/, ''); return UNITES.find(([nom, , , autres]) => { const list = [plain(nom).replace(/^°/, ''), ...autres.split(' ')]; return list.includes(u) || (nu.length > 1 && list.includes(nu)); }); };
function convertir(brut) {
  const m = /^\s*(-?[\d\s.,\u202f\u00a0]*\d)\s*([^\d\s]\S*)\s+(?:en|vers|=|to)\s+(\S+)\s*$/i.exec(brut);
  if (!m) return null;
  const n = Number(m[1].replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')), a = uniteDe(m[2]), b = uniteDe(m[3]);
  if (!Number.isFinite(n) || !a || !b || a[1] !== b[1] || a === b) return null;
  const c = a[0] === '°F' ? (n - 32) / 1.8 : a[0] === 'K' ? n - 273.15 : n, v = a[1] !== 'chaleur' ? (n * a[2]) / b[2] : b[0] === '°F' ? c * 1.8 + 32 : b[0] === 'K' ? c + 273.15 : c;
  const r = resultat(Number(v.toPrecision(6)));
  return { ...r, texte: `${r.texte} ${b[0]}` };
}
