// Jeux Steam et Epic, envies, trophées et année en jeux
let boutiques = [];
$('add-boutique').onclick = async () => {
  $('b-liste').replaceChildren(note('Recherche de tes jeux...'));
  $('b-ok').disabled = true;
  show('boutique', 'Mes jeux Steam et Epic');
  boutiques = await launcher.boutiques();
  $('b-liste').replaceChildren(...(boutiques.length ? boutiques.map((j) => {
    const box = noeud('input', { type: 'checkbox', value: j.path, checked: true, disabled: j.deja });
    return noeud('label', {}, box, noeud('span', { textContent: j.name }), noeud('small', { textContent: j.deja ? 'Déjà là' : j.boutique }));
  }) : [note("Aucun jeu trouvé. Installe d'abord un jeu avec Steam ou Epic Games sur cet ordinateur.")]));
  compteBoutiques();
};
const cochesBoutiques = () => [...document.querySelectorAll('#b-liste input:checked:not(:disabled)')].map((i) => i.value);
function compteBoutiques() {
  const n = cochesBoutiques().length;
  $('b-ok').disabled = !n;
  $('b-ok').textContent = n ? `Ajouter ${n} jeu${n > 1 ? 'x' : ''}` : 'Rien à ajouter';
}
$('b-liste').onchange = compteBoutiques;
$('step-boutique').onsubmit = async (e) => { e.preventDefault(); $('b-ok').disabled = true; finish(await launcher.ajouterBoutiques(cochesBoutiques())); };

// Liste d'envies
const NIVEAUX = ['', 'Un jour', 'Bientôt', 'Vite !'];
function drawEnvies() {
  const list = [...current.quotidien.envies].sort((a, b) => b.niveau - a.niveau || b.cree - a.cree), prix = list.filter((e) => e.prix !== null), somme = prix.reduce((n, e) => n + e.prix, 0), euros = (n) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  $('e-total').textContent = list.length ? `${list.length} jeu${list.length > 1 ? 'x' : ''}${prix.length ? `, ${euros(somme)} en tout` : ''}` : 'Les jeux que tu voudrais avoir, avec leur prix et leur page.';
  const actif = document.activeElement?.closest?.('#e-liste [data-envie]') && [document.activeElement.closest('[data-envie]').dataset.envie, document.activeElement.className];
  $('e-liste').replaceChildren(...list.map((e) => {
    const niveau = noeud('select', { title: 'Envie', className: 'e-niveau' }, ...NIVEAUX.slice(1).map((n, i) => new Option(n, i + 1)));
    niveau.value = e.niveau;
    niveau.setAttribute('aria-label', `Envie de ${e.nom}`);
    niveau.onchange = () => launcher.quotidien('envie', { id: e.id, niveau: Number(niveau.value) });
    const voir = noeud('button', { className: 'link e-voir', textContent: 'Voir la page', onclick: async () => { const r = await launcher.envieOuvrir(e.id); $('e-info').textContent = r?.error || ''; } });
    const enlever = noeud('button', { className: 'link e-enlever', textContent: 'Enlever', onclick: () => launcher.quotidien('envie', { id: e.id, enlever: true }) });
    enlever.setAttribute('aria-label', `Enlever ${e.nom}`);
    const li = noeud('li', {}, noeud('b', { textContent: e.nom }), noeud('span', { textContent: e.prix === null ? '' : e.prix ? euros(e.prix) : 'Gratuit' }), niveau, e.lien ? voir : noeud('i'), enlever);
    li.dataset.envie = e.id;
    return li;
  }));
  if (actif) document.querySelector(`[data-envie="${actif[0]}"] .${actif[1].split(' ').at(-1)}`)?.focus();
}
$('e-ajout').onsubmit = async (ev) => {
  ev.preventDefault();
  const r = await launcher.quotidien('envie', { nom: $('e-nom').value, prix: $('e-prix').value, lien: $('e-lien').value });
  $('e-info').textContent = r.error || '';
  if (!r.error) $('e-ajout').reset();
  $('e-nom').focus();
};
$('envies-ouvrir').onclick = () => ouvrirCentre('envies');

// Temps de jeu : semaine, année ou trophées
let vueStats = 'semaine', annee = new Date().getFullYear();
for (const b of document.querySelectorAll('[data-stats]')) b.onclick = () => { vueStats = b.dataset.stats; render(); $('stats').scrollTop = 0; };
function drawLudique() {
  for (const b of document.querySelectorAll('[data-stats]')) b.setAttribute('aria-pressed', b.dataset.stats === vueStats);
  for (const k of ['semaine', 'annee', 'trophees']) $(`s-vue-${k}`).hidden = vueStats !== k;
  if (vueStats === 'annee') drawAnnee();
  else if (vueStats === 'trophees') drawTrophees();
  else drawStats();
  const jeux = current.games.filter((g) => g.category === 'jeux'), auj = jeux.reduce((n, g) => n + (g.jours?.[auJour()] || 0), 0), max = current.config.limite * 60;
  $('s-limite').textContent = !max ? '' : auj >= max ? `Ta limite de ${temps(max)} par jour est atteinte.` : `Il te reste ${temps(Math.ceil((max - auj) / 60) * 60)} sur ta limite de ${temps(max)} par jour.`;
}
function drawAnnee() {
  const jeux = current.games.filter((g) => g.category === 'jeux'), jours = {}, parJeu = new Map(), mois = Array(12).fill(0), debutAnnee = `${annee}-`;
  let premiere = new Date().getFullYear();
  for (const g of jeux) for (const [j, s] of Object.entries(g.jours || {})) {
    premiere = Math.min(premiere, Number(j.slice(0, 4)) || premiere);
    if (!j.startsWith(debutAnnee) || !(s > 0)) continue;
    const d = (jours[j] ??= { s: 0, top: g, topS: 0 });
    d.s += s;
    if (s > d.topS) { d.top = g; d.topS = s; }
    parJeu.set(g, (parJeu.get(g) || 0) + s);
    mois[Number(j.slice(5, 7)) - 1] += s;
  }
  $('n-titre').textContent = annee;
  $('n-avant').disabled = annee <= premiere;
  $('n-apres').disabled = annee >= new Date().getFullYear();
  const total = Object.values(jours).reduce((n, d) => n + d.s, 0), max = Math.max(1, ...Object.values(jours).map((d) => d.s)), top = [...parJeu].sort((a, b) => b[1] - a[1])[0], m = mois.indexOf(Math.max(...mois)), nomMois = (i, f) => new Date(annee, i, 1).toLocaleDateString('fr-FR', { month: f });
  const chiffre = (gros, petit) => noeud('p', {}, noeud('b', { textContent: gros }), petit);
  $('n-chiffres').replaceChildren(...(total ? [chiffre(temps(total), 'de jeu'), chiffre(Object.keys(jours).length, `jour${Object.keys(jours).length > 1 ? 's' : ''} de jeu`), chiffre(top[0].name, `ton jeu de l'année, ${temps(top[1])}`), chiffre(majuscule(nomMois(m, 'long')), 'ton plus gros mois')] : [note(`Aucune partie en ${annee}.`)]));
  const un = new Date(annee, 0, 1, 12), decalage = (un.getDay() + 6) % 7, cases = [];
  for (const d = new Date(un); d.getFullYear() === annee; d.setDate(d.getDate() + 1)) {
    const j = cleJour(d), v = jours[j], c = noeud('i');
    c.dataset.jour = j;
    if (v) c.className = `n${Math.max(1, Math.ceil((v.s / max) * 4))}`;
    cases.push(c);
  }
  cases[0].style.gridRow = decalage + 1;
  $('n-cases').replaceChildren(...cases);
  const semaines = Math.ceil((cases.length + decalage) / 7);
  $('n-cases').style.gridTemplateColumns = $('n-mois').style.gridTemplateColumns = `repeat(${semaines}, minmax(0, 1fr))`;
  $('n-mois').replaceChildren(...Array.from({ length: 12 }, (_, i) => { const s = noeud('span', { textContent: nomMois(i, 'short').replace('.', '') }); s.style.gridColumn = Math.floor((Math.round((new Date(annee, i, 1, 12) - un) / 864e5) + decalage) / 7) + 1; return s; }));
  const dire = (j) => { const v = jours[j], [a, mm, jj] = j.split('-').map(Number); return `${new Date(a, mm - 1, jj, 12).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : ${v ? `${temps(v.s)}, surtout ${v.top.name}` : 'pas joué'}`; };
  $('n-cases').setAttribute('aria-label', `Calendrier ${annee} : ${Object.keys(jours).length} jours joués, ${temps(total)}`);
  $('n-dit').textContent = total ? 'Passe la souris sur un jour.' : '';
  $('n-cases').onmouseover = (e) => { if (e.target.dataset.jour) $('n-dit').textContent = majuscule(dire(e.target.dataset.jour)); };
  $('n-tableau').replaceChildren(...mois.map((s, i) => noeud('li', {}, noeud('span', { textContent: majuscule(nomMois(i, 'long')) }), noeud('b', { textContent: temps(s) }))));
}
$('n-avant').onclick = () => { annee--; drawAnnee(); };
$('n-apres').onclick = () => { annee++; drawAnnee(); };
function drawTrophees() {
  const list = current.trophees, n = list.filter((t) => t.gagne).length;
  $('t-total').textContent = `${n} trophée${n > 1 ? 's' : ''} sur ${list.length}`;
  $('t-liste').replaceChildren(...[...list].sort((a, b) => b.gagne - a.gagne || (b.date || 0) - (a.date || 0) || b.valeur / b.but - a.valeur / a.but).map((t) => {
    const barre = noeud('i', { className: 't-barre' });
    barre.style.setProperty('--part', t.valeur / t.but);
    const coupe = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), trait = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    coupe.setAttribute('viewBox', '0 0 20 20');
    coupe.setAttribute('class', 'ic');
    coupe.setAttribute('aria-hidden', 'true');
    trait.setAttribute('d', 'M6 3h8v5a4 4 0 0 1-8 0zM6 4.5H3v1.500a3 3 0 0 0 3.200 3M14 4.500h3v1.500a3 3 0 0 1-3.200 3M10 12v3M7 17h6M8 15h4');
    coupe.append(trait);
    return noeud('li', { className: t.gagne ? 'gagne' : '' }, coupe, noeud('div', {}, noeud('b', { textContent: t.nom }), noeud('span', { textContent: t.texte }), t.gagne ? noeud('small', { textContent: t.date > 1 ? `Gagné le ${new Date(t.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Gagné' }) : noeud('small', {}, barre, `${t.valeur} sur ${t.but}`)));
  }));
}
