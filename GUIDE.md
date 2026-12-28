# Mode d'emploi : changer ton launcher avec GitHub et Claude gratuit

## Le plus simple : depuis le launcher
1. Dans le launcher : **Centre IA**, puis **Le launcher**. La première fois, choisis le dossier que GitHub Desktop a créé.
2. Écris ce que tu veux, choisis ce que ça concerne, puis **Copier et ouvrir Claude**.
3. Colle la demande dans Claude, glisse les fichiers et télécharge la réponse. Le launcher la trouve, la vérifie et range chaque fichier à sa place.
4. **Ouvrir GitHub Desktop** : colle le message, **Commit to main**, puis **Push origin**.
5. Le Centre IA te dit quand la nouvelle version est publiée, ou ce qui a raté.

## Faire un changement à la main
1. Ouvre une discussion sur https://claude.ai et colle le texte de la partie « À coller dans Claude ».
2. Ajoute les fichiers concernés (voir « Quel fichier donner ? ») et écris ce que tu veux.
3. Remplace chaque fichier dans le dossier du launcher, au même endroit et avec le même nom.
4. Dans **GitHub Desktop** : écris un petit message, clique sur **Commit to main**, puis sur **Push origin**.
5. Attends environ 15 minutes. GitHub teste, fabrique les versions Mac et Windows, puis les publie.
6. Rouvre ton launcher : il affiche la nouvelle version. Clique sur **Mettre à jour**, puis sur **Installer et redémarrer**.

Tu n'as pas à changer le numéro de version : GitHub ajoute 1 tout seul.

## Si ça ne marche pas
- Une version publiée ne marche pas chez toi : **Réglages**, puis **Réparer**. Le launcher remet la version d'avant et prépare le message pour Claude. S'il ne s'ouvre plus du tout, il le propose tout seul.
- Sur la page GitHub de ton launcher, ouvre l'onglet **Actions**. Une croix rouge veut dire qu'un test a échoué. Rien n'est publié : ton launcher actuel continue de marcher.
- Clique sur la croix rouge, copie les dernières lignes et donne-les à Claude avec le fichier modifié.
- Pour annuler : dans GitHub Desktop, onglet **History**, clic droit sur ton changement, **Revert changes in commit**, puis **Push origin**.

## Quel fichier donner ?
| Ce que tu veux changer | Fichiers |
|---|---|
| Un texte, un bouton, un menu | `src/index.html` et `src/renderer.js` |
| Les couleurs, les tailles, le style | `src/style.css` |
| Les projets et les espaces | `src/projets.js`, `src/main.js`, `src/index.html` |
| Les modèles de jeux | `apps/modeles`, puis lancer `node assemble.js` |
| Dessiner ses niveaux | `src/niveaux.js`, `src/index.html`, `src/style.css` |
| La page Réparer | `src/reparer.js`, `src/retour.js`, `src/journal.js` |
| Créer un jeu (la page) | `src/fabrique.js`, `src/index.html`, `src/style.css` |
| Claude et le jeu affichés dans le launcher | `src/vues.js` |
| Mon PDF | `apps/pdf.html` |
| Mon Tableau | `apps/tableau.html` |
| Mini-jeux | `apps/minijeux.html` |
| Mon Montage | `apps/montage.html` |
| La page d'un jeu | `src/fiche.js`, `src/index.html`, `src/style.css` |
| L'agenda, la tâche rapide, la concentration | `src/agenda.js`, `src/index.html`, `src/style.css` |
| Les cours, les moyennes, les pense-bêtes | `src/cours.js`, `src/quotidien.js`, `src/index.html`, `src/style.css` |
| Les envies, les trophées, l'année en jeux | `src/ludique.js`, `src/trophees.js`, `src/index.html`, `src/style.css` |
| Les jeux Steam et Epic | `src/boutiques.js`, `src/main.js` |
| Les rappels | `src/rappel.js` |
| La fenêtre « Quoi de neuf » | `src/nouveautes.js` (ajoute ta version en haut de la liste) |
| La page d'accueil | `src/accueil.js` et `src/style.css` |
| Les images automatiques des jeux | `src/images.js` |
| Le menu de gauche | `src/index.html` et `src/style.css` |
| Le Centre IA | `src/centre.js`, `src/labo.js`, `src/chantier.js`, `src/index.html` |
| La recherche rapide, les calculs | `src/rapide-vue.js`, `src/rapide.html`, `src/calcul.js` |
| Les Réglages | `src/perso.js`, `src/reglages.js`, `src/index.html` |
| La synchro Google Drive | `src/synchro.js` |
| Les langages de jeux reconnus | `src/types.js` |
| Mon Office | `office/Mon Office.html` |
| Studio Pixel, Créateur de jeux, Cartes | le fichier dans `apps/` |

Demande une seule petite chose à la fois : c'est plus facile à corriger.

## À coller dans Claude
> Voici des fichiers de mon launcher. C'est une appli Electron en JavaScript simple, sans framework, pour Mac (Apple Silicon) et Windows. Je débute : explique-moi en français simple.
> - `src/secours.js` se lance en premier et aide si le reste est cassé : n'y touche pas sans raison.
> - `src/main.js` est la partie système, `src/preload.js` fait le lien, et `src/renderer.js` avec `src/index.html` et `src/style.css` font l'affichage.
> - Rends-moi chaque fichier modifié en entier, avec le même nom, et dis-moi où le mettre.
> - Change seulement ce que je demande. Garde le style du code et les textes en français.
> - Ne change jamais dans `package.json` : `name`, `productName` et `appId`. Sinon je perds mes réglages.
> - N'enlève jamais une protection ou un test. S'il te manque un fichier, demande-le-moi.

## À ne jamais faire
- Envoyer `src` et `test` en deux fois, ou supprimer un dossier avant de le remettre : GitHub fabriquerait un launcher incomplet.
- Mettre un mot de passe, tes documents ou tes sauvegardes dans ce dossier : tout le monde peut le lire.
- Modifier `src/inclus/` : ces fichiers sont refaits tout seuls à partir de `apps/` et `office/`.
