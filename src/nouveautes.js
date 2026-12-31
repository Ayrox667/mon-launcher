// Quoi de neuf : ce que montre la fenêtre après une mise à jour. La version la plus récente en premier.
const NOUVEAUTES = [
  ['0.41.0', 'Du rangement', [
    ['Créer', 'Tout est au même endroit : partir d\'un modèle, poser les blocs ou demander à Claude.'],
    ['Réglages', 'Le nom et le logo sont dans Apparence. La mise à jour et la réparation sont sous Aide.'],
  ]],
  ['0.40.0', 'Réparer et dessiner', [
    ['Réparer', 'Une mise à jour ou un jeu ne marche plus ? Dans Réglages, clique sur Réparer pour remettre la version d\'avant.'],
    ['Un message pour Claude', 'Coche ce qui ne va pas : le launcher écrit le message, avec l\'erreur et le bon code.'],
    ['Au démarrage', 'Si le launcher ne s\'ouvre plus du tout, il propose tout seul de revenir en arrière.'],
    ['Quatre nouveaux jeux prêts', 'Dans Créer un jeu : combat, tower defense, labyrinthe et histoire à choix.'],
    ['Dessine tes niveaux', 'À la souris, sans Claude, pour la plateforme, le labyrinthe et le tower defense.'],
  ]],
  ['0.39.0', 'La plus grosse mise à jour', [
    ['Créer un jeu sans Claude', 'Choisis un des six modèles prêts à jouer : plateforme, course, espace, survie, quiz ou clicker. Change les couleurs, les dessins et la difficulté dans Réglages.'],
    ['Mon PDF', 'Écris sur les pages, surligne, coche des cases, dessine et signe. Double-clique sur une page pour commencer.'],
    ['Échecs', 'Dans Mini-jeux : trois niveaux contre l\'ordinateur, ou à deux.'],
    ['Solitaire', 'Dans Mini-jeux : avec une ou trois cartes, et Ctrl+Z pour annuler.'],
    ['Cartes de révision', 'Passe un examen noté sur 20, révise dans l\'autre sens et écoute les mots.'],
    ['Concentration', 'Ajoute un son pendant ta séance : pluie, vagues, vent, feu de camp ou bruit doux.'],
  ]],
  ['0.38.0', 'Mon Montage', [
    ['Une nouvelle appli', 'Retouche tes photos : recadre, écris dessus, ajoute des flèches, change les couleurs.'],
    ['Tes captures', 'Dans les captures d\'un jeu, clique sur Retoucher : elle s\'ouvre dans Mon Montage.'],
    ['Cacher', 'Entoure un nom ou un visage pour le cacher avant d\'envoyer l\'image.'],
    ['Miniatures', 'Pars d\'une page vide, ajoute tes images, enlève un fond uni, et écris ton titre.'],
    ['Image d\'un jeu', 'Ton montage peut devenir l\'image d\'un jeu dans le launcher.'],
  ]],
  ['0.37.0', 'Mon Office garde tout', [
    ['Versions', 'Tu as effacé quelque chose par erreur ? Clique sur Versions, en haut, et remets ton document d\'avant.'],
    ['Taper plus vite', '# puis espace fait un titre, - fait une liste, -> fait une flèche. La liste est dans Plus.'],
    ['Objectif de mots', 'Clique sur le nombre de mots, en bas : statistiques, temps à l\'oral et ton objectif.'],
    ['Formules', 'Une aide où tu cherches et cliques, et de nouvelles formules comme SOMME.SI.ENS.'],
    ['Présenter', 'L allume un pointeur rouge, B met l\'écran en noir.'],
  ]],
  ['0.36.0', 'La recherche rapide fait tout', [
    ['Un raccourci', 'Ctrl + K dans le launcher, ou Cmd + K sur Mac. Le raccourci qui marche partout est dans Réglages, Comportement.'],
    ['Calculs', 'Écris 15% de 80 ou 12 x 7,5 : la réponse s\'affiche. Entrée la copie.'],
    ['Conversions', '10 miles en km, 2 h en minutes, 30 °C en °F.'],
    ['Tâches', 'Écris « Maths pour vendredi », puis Entrée : la tâche est ajoutée avec sa date.'],
    ['Tout le reste', 'Tes pages, tes pense-bêtes, tes tâches et une recherche sur internet.'],
  ]],
  ['0.35.0', 'Quatre nouveaux mini-jeux', [
    ['Blocs', 'Des pièces tombent : remplis des lignes. Ça va de plus en plus vite.'],
    ['Puissance 4', 'Contre l\'ordinateur, avec trois niveaux, ou à deux sur le même ordinateur.'],
    ['Sudoku', 'Des grilles toujours nouvelles, avec des petites notes.'],
    ['Mot mystère', 'Un mot de 5 lettres à trouver en 6 essais.'],
  ]],
  ['0.34.0', 'Un logo à ton nom', [
    ['Le logo Ayrox', 'Un grand A, avec un petit x orange à la place de la barre.'],
    ['Enregistrer en image', 'Dans Mon Tableau et Mon Studio Pixel, l\'enregistrement ne reste plus bloqué.'],
  ]],
  ['0.33.0', 'Tes jeux, en mieux', [
    ['Mini-jeux', '2048, Serpent, Démineur, Casse-briques et Mémoire, avec tes records. Sans internet.'],
    ['Une page pour chaque jeu', 'Choisis un jeu, puis Page du jeu : ta note en étoiles, ton temps de jeu et tes captures.'],
    ['Objectifs et astuces', 'Sur cette page, note ce que tu veux réussir, tes codes et où tu t\'es arrêté.'],
    ['Les mieux notés', 'Dans Réglages, Bibliothèque, range tes jeux par étoiles.'],
  ]],
  ['0.32.0', 'Mon Tableau', [
    ['Un grand tableau blanc', 'Des notes, des formes, des dessins et des images, sans bord. C\'est une nouvelle appli incluse, dans Travail.'],
    ['Cartes mentales', 'Choisis une idée et appuie sur Tab : une nouvelle idée reliée apparaît.'],
    ['Modèles et image', 'Pars d\'un modèle, puis enregistre ton tableau en image pour un exposé.'],
  ]],
  ['0.31.0', 'Plus de jeux, plus de souvenirs', [
    ['Tes jeux Steam et Epic', 'Dans Ajouter, le launcher trouve ceux qui sont installés et les ajoute d\'un coup.'],
    ['Trophées', '16 trophées à gagner en jouant. Ils sont dans Statistiques.'],
    ['Ton année en jeux', 'Chaque jour de l\'année, ton jeu préféré et ton plus gros mois.'],
    ['Liste d\'envies', 'Les jeux que tu voudrais avoir, avec leur prix et le total.'],
    ['Limite de jeu', 'Dans Réglages, choisis ton temps par jour. Un message te prévient, sans fermer ton jeu.'],
  ]],
  ['0.30.0', 'Tout pour les cours', [
    ['Emploi du temps', 'Dans Cours, clique dans la grille pour poser tes cours. Il gère les semaines A et B.'],
    ['Moyennes', 'Note tes résultats : ta moyenne se calcule, et tu vois la note qu\'il te faut au prochain contrôle.'],
    ['Pense-bêtes', 'Des petites notes de couleur, enregistrées toutes seules.'],
    ['Tâches qui reviennent', 'Écris « Arroser les plantes tous les lundis » : quand tu la coches, la suivante arrive.'],
  ]],
  ['0.29.1', 'Créer un jeu, réparé', [
    ['Le jeu arrive toujours', 'Clique sur Télécharger ou sur Copier dans la réponse de Claude : ton jeu apparaît à gauche.'],
    ['Si ça coince', 'Le launcher te dit pourquoi, et prépare le message à envoyer à Claude.'],
  ]],
  ['0.29.0', 'Mon Office en grand', [
    ['Modèles', 'Lettre, CV, devoir, budget, notes, emploi du temps, exposé : ton document est déjà commencé.'],
    ['Texte', "Marges, page couchée, en-tête et numéros de page, sommaire, cases à cocher, lecture à voix haute."],
    ['Tableur', 'Tire le petit carré bleu pour recopier. Filtre tes lignes et colore les cases toutes seules.'],
    ['Diaporama', 'Nouvelles formes, transitions, éléments qui arrivent au clic et notes pour toi.'],
    ['Mode sombre', "Le bouton est sur l'accueil de Mon Office."],
  ]],
  ['0.28.0', 'Crée tes jeux ici', [
    ['Créer un jeu', "Ton jeu à gauche, Claude à droite. Quand il te donne un fichier, il arrive tout seul dans ton jeu."],
    ['Pose-moi des questions', "Pas d'idée précise ? Claude t'aide à la trouver avant de coder."],
    ['Réparer', 'Si ton jeu plante, un bouton envoie l\'erreur à Claude.'],
    ['Mon PDF', 'Réunis des PDF, change l\'ordre des pages, enlève-en, et transforme tes photos en PDF.'],
  ]],
  ['0.27.0', 'Ton launcher de travail', [
    ['Agenda', 'Toutes tes tâches sur un calendrier. Glisse une tâche sur un autre jour pour changer sa date.'],
    ['Tâche rapide', "Sur l'accueil, écris « Exercices de maths pour vendredi » : la date se met toute seule."],
    ['Concentration', 'Choisis un projet et une durée. Les jeux sont bloqués jusqu\'à la pause.'],
    ['Rappels', 'Le matin et la veille au soir, quand le launcher est ouvert.'],
  ]],
  ['0.26.0', 'Un nouveau visuel', [['Menu à gauche', 'Tout est rangé au même endroit.'], ['Accueil', 'Ton dernier jeu en grand, et « Choisis pour moi » quand tu hésites.'], ['Images automatiques', 'Un dessin pour chaque jeu qui n\'a pas d\'image.']]],
  ['0.25.0', 'Le Centre IA', [['Créer et modifier', 'Tes jeux et tes applis, avec des idées toutes prêtes.'], ['Changer le launcher', 'Il choisit les bons fichiers et range la réponse de Claude.']]],
];
const rangVersion = (v) => String(v).split('.').reduce((n, x) => n * 1000 + (parseInt(x, 10) || 0), 0);
const nouveautesDepuis = (depuis) => NOUVEAUTES.filter(([v]) => rangVersion(v) > rangVersion(depuis) && rangVersion(v) <= rangVersion(current.version));
function ouvrirNouveautes(list) {
  $('neuf-liste').replaceChildren(...list.map(([version, titre, points]) => {
    const div = document.createElement('div'), h = document.createElement('h4'), small = document.createElement('small'), dl = document.createElement('dl');
    h.textContent = titre;
    small.textContent = `Version ${version}`;
    dl.append(...points.flatMap(([nom, texte]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = nom; dd.textContent = texte; return [dt, dd]; }));
    div.append(small, h, dl);
    return div;
  }));
  $('neuf').showModal();
  $('neuf').scrollTop = 0;
}
$('neuf-fermer').onclick = () => $('neuf').close();
$('voir-neuf').onclick = () => { $('perso').close(); ouvrirNouveautes(NOUVEAUTES); };
