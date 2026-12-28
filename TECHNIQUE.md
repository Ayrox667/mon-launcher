# Notes techniques

- Nom et couleur : `launcher.config.json`
- Lancer en développement : `npm install` puis `npm start`
- Créer `dist/Installer-Launcher-<version>-Windows.exe` : `npm run build:win`.
  Depuis Linux sans Wine : `PATH=$PWD/build:$PATH npm run build:win` (`build/wine` remplace Wine).
- Applis incluses : sources dans `apps/` et `office/`, assemblées dans `src/inclus/` par `npm run applis`.
  Leur liste est dans `src/inclus.js` ; ne jamais changer un `id`, les documents y sont liés.
- Logo et icônes : `node build/logos.js`
- Test (Playwright requis) : `npm test`
- Créer l'appli Mac (Apple Silicon) : `npm run build:mac`.
  Depuis Linux, signer ensuite `dist/mac-arm64/Launcher.app` avec `rcodesign sign Launcher.app`,
  puis la compresser avec `build/zip.sh mac` (`build/zip.sh win` pour Windows). Dans le .zip, l'appli s'appelle `Launcher-<version>-Mac-Neo.app`.
- Langages reconnus : `src/types.js` (une entrée par langage)
- Mises à jour en ligne : `.github/workflows/versions.yml` teste, fabrique et publie à chaque envoi sur `main`. `build/version.js` choisit le numéro et inscrit l'adresse du dépôt (public) dans `launcher.config.json`. Le launcher trouve la dernière version (`src/update.js`), la télécharge et l'installe. Mode d'emploi : `GUIDE.md`
- Raccourcis du bureau : `src/shortcut.js` (`.lnk` avec `--play=<id>` sur Windows, mini-appli qui ouvre `mon-launcher://play/<id>` sur Mac)
- Mise à jour par fichier (bouton « Mise à jour ») : `src/maj.js`. Augmenter `version` dans `package.json`, compiler,
  puis donner `Launcher-<version>-Windows.zip` ou `Launcher-<version>-Mac-Neo.zip`. Le launcher refuse une version égale ou plus ancienne.
- Personnalisation : valeurs permises dans `src/reglages.js`, menu dans `src/perso.js`, thèmes clair et sombre en haut de `src/style.css`
- Sauvegarde complète : `src/sauvegarde.js` (un .zip ; la remise en place se fait au redémarrage)
- Sauvegarde automatique : une par semaine dans Documents/Sauvegardes du launcher, les quatre dernières sont gardées (`sauverAuto` dans `src/main.js`)
- Espaces Jeux et Travail (chaque élément est dans un seul, sauf choix « Les deux »), projets : page dans `src/projets.js`, données et règles d'affichage (`ouDe`) dans `src/main.js`. Les réglages de l'espace Travail finissent par T (`couleurT`)
- Synchro entre ordinateurs : `src/synchro.js`, par l'appli Google Drive pour ordinateur (dossier « Mon Drive » trouvé par `services()`), sous `Launcher commun`. Chaque ordinateur n'écrit que `appareils/<son id>.json` ; les contenus sont dans `contenu/<sha256>`. Partagés : projets, Mon Office, sites, noms des applis, documents du Drive. Le reste (jeux, dessins, cartes, favoris, temps de jeu, style) est exclu par `genre()` et `trier()`
- Mode console et manette : `src/console.js`. Statistiques et galerie : `src/plus.js`. Captures d'écran : `src/capture.js`, rangées dans Images/Launcher/<nom du jeu>
- Recherche rapide : `src/rapide.js` (fenêtre et raccourci), `src/rapide.html` et `src/rapide-vue.js`
- Cours, moyennes, pense-bêtes et envies : règles dans `src/quotidien.js` (gardées dans les réglages, clé `quotidien`), pages dans `src/cours.js` et `src/ludique.js`. Trophées : `src/trophees.js`
- Jeux Steam et Epic : `src/boutiques.js` lit les listes de ces boutiques sur l'ordinateur ; elles lancent le jeu elles-mêmes, donc le temps de jeu n'est pas compté
- Photos de la page GitHub : dossier `docs/` (données inventées)
- Réparer : `src/secours.js` est lancé avant `src/main.js`. Il compte les ouvertures ratées dans `demarrage.json` (deux de suite, une erreur au chargement ou 40 s sans `ready` : il propose la version d'avant), et note les erreurs dans `erreurs.json` (`src/journal.js`). `src/retour.js` choisit la version à remettre. Une version quittée ainsi n'est plus proposée (`evite`)
- Niveaux dessinés : réglage de type `plan` dans un modèle (`cases`, `lignes`, `colonnes`, `passe`, `neuf`), éditeur dans `src/niveaux.js`
