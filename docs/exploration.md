# Exploration des arbres par source

Ces règles s’appliquent aux contributions humaines et aux agents. Le serveur de lecture, la collecte et les contrôles sont indépendants. Démarrer le lecteur ne doit jamais relancer les traitements de fond.

## Ordre de recherche

1. Choisir une source et une racine. Conserver la provenance des affirmations. Ajouter à la file les identifiants rencontrés, y compris les citations hors famille, sans les confondre avec des personnes admissibles. Vérifier le type de chaque entité avant insertion.
2. Finir en priorité la famille active. Remonter le premier parent, puis ses propres parents tant qu’une piste existe. À une impasse, dépiler la branche la plus récente qui reste à explorer. Visiter ainsi les autres parents, les enfants, la fratrie puis les unions. Une citation sans lien familial attend son tour.
3. Chaque identité n’est traitée qu’une fois par source et par campagne. Les boucles, les unions entre branches et les ancêtres communs ne doivent ni créer un double ni provoquer une recherche infinie. Une référence n’est jamais une preuve suffisante de filiation.
4. Quand la pile est vide, commencer une autre composante connue, puis les références en attente. Ne pas faire tourner plusieurs arbres en parallèle sur une même source locale. Si une nouvelle preuve relie deux composantes, conserver les identifiants existants et actualiser les liens.
5. Conserver les ambiguïtés pour révision. Ne jamais déduire une identité d’une ressemblance, d’un patronyme ou d’une photo seule. Appliquer les [règles de preuve](contributions.md) avant toute publication. La base de travail reste distincte d’une édition validée.

## Coordination et reprise

La pile SQLite `frontier` conserve le chemin de travail. `visited` enregistre les identités visitées et `walks` les racines par source. Un parcours `active` peut reprendre. `exhausted` signifie que les pistes familiales connues à cet instant sont épuisées sur cette source. `review` indique qu’il reste des cas à examiner. Aucun de ces états ne garantit que la généalogie est exhaustive. Une erreur réseau conserve la tâche au sommet de la pile. L’enregistrement et l’avancement forment une seule transaction.

Les réservations `leases` sont exclusives par source dans une même base. Elles expirent après 180 secondes en cas d’arrêt brutal. Les agents suivants consultent les états et choisissent une autre source ou les révisions disponibles. Les clones Git indépendants ne partagent pas ces réservations. Pour une contribution distribuée, utiliser un coordinateur commun avant de répartir les tâches. Ne jamais synchroniser des bases privées par Git.

## Budget local

- Une seule collecte principale, une entité par requête et cinq consultations par minute par défaut. La variable LIGNEES_PER_MINUTE accepte un entier de 1 à 60, avec une seule requête à la fois et au moins une seconde entre deux lectures. Le mode facultatif LIGNEES_BOOST=1 relève le seuil CPU à 75 % et maintient 12 % de mémoire libre ou 1 Gio au minimum. À 10, espacer les consultations de six secondes au minimum. Les contrôles de charge et les délais de la source restent prioritaires. Le programme tente de réduire sa priorité système. Au-delà de 65 % de CPU moyen ou sous 15 % de mémoire libre ou 1 Gio libre, attendre au moins quinze secondes puis mesurer à nouveau. Respecter les délais imposés par la source et augmenter l’attente après échec.
- Pendant une attente automatique, le bandeau indique « Pause · processeur » ou « Pause · mémoire ». Si les deux seuils sont dépassés, la mémoire est indiquée en priorité. La collecte reprend à la prochaine tentative autorisée après retour sous les seuils. Une pause demandée par une personne reste distincte.
- Le réglage facultatif `LIGNEES_ADAPTIVE=1` commence à dix consultations par minute au plus. Après cinq mesures consécutives sous 35 % de CPU avec au moins 25 % de mémoire libre et 1,5 Gio disponibles, il réduit le délai de 20 % sans franchir la limite `LIGNEES_PER_MINUTE`. Une hausse de charge, un manque de mémoire ou une erreur ralentit la collecte. Les délais imposés par la source restent prioritaires.
- Les enrichissements complémentaires se lancent séparément, de préférence après la collecte. Ne pas lancer par défaut une batterie de navigateurs, une exploration, un géocodage et un audit exhaustif ensemble.
- Le lecteur regroupe les rafraîchissements. Au-delà du seuil de 500 fiches, il délègue la disposition à un seul Web Worker, conserve un cache borné, simplifie les repères éloignés et réutilise la vue pendant les gestes. Mesurer séparément la géométrie, le dessin et la navigation.
- Une pause interrompt tous les traitements concernés et laisse la consultation accessible. Ne reprendre qu’à la demande de la personne responsable. Conserver les sauvegardes et journaux hors du dépôt.

## Commandes

Depuis la racine, utiliser Node 24 et installer les dépendances avec `npm ci --ignore-scripts`. La compilation et les tests sont décrits dans le [README](../README.md). Pour limiter la charge, exécuter les commandes séparément.

```sh
npm run lint
npm run build
node --test --test-concurrency=1 tests/*.test.mjs
npx playwright test --workers=1
node live/web/check.mjs
```

Utiliser un chemin absolu hors du dépôt pour la base de travail de l’atlas public. Ne jamais y fournir la base familiale. Lancer uniquement la commande correspondant à l’opération autorisée.

```sh
node live/server.mjs CHEMIN_BASE
node live/backup.mjs CHEMIN_BASE
node live/collect.mjs CHEMIN_BASE
```

Le serveur écoute sur la boucle locale au port 43873. La sauvegarde simple vérifie l’intégrité SQLite et les clés étrangères. Avant le renommage définitif, deux ouvertures de la copie doivent retrouver la même prochaine piste de la branche ou les mêmes prochaines tâches des lots. Les transactions sont annulées sans appel externe. Une copie en `.partial` ne constitue pas un point de reprise validé. L’option `--watch` de la sauvegarde ajoute un instantané par palier de 500 personnes. Le collecteur réutilise la file existante. Sur une base neuve, il commence par Élisabeth II. Interrompre le processus avec Ctrl+C pour arrêter la collecte. La commande de collecte n’est jamais un test.

Pour les audits, définir `LIGNEES_AUDIT_LOG` vers un fichier local propre à la version et à la base contrôlées. Lancer `node live/audit.mjs CHEMIN_BASE`. Le journal permet la reprise. Commencer par un contrôle détaillé par personne. Après dix contrôles détaillés réussis, espacer de 10, 20, 30 fiches et ainsi de suite. Revenir au contrôle individuel dès une anomalie. Vérifier les captures sur mobile et ordinateur. Les tests automatiques ne remplacent pas cette lecture.

## Reprise des anciennes piles Wikidata

Certaines versions parcouraient les liens de famille avant de vérifier le type humain. Sur une ancienne base de travail, utiliser `node live/defer-legacy.mjs BASE` pour compter les pistes sans preuve familiale ni entrée dans la file. Après sauvegarde, `node live/defer-legacy.mjs BASE --apply` les conserve comme références secondaires, à raison d’une piste par identifiant. La racine, la profondeur et la position d’origine restent dans la table locale `legacy_frontier`. La transaction préserve la tête de pile en cours de traitement et les réservations. Le graphique indique « Pistes reclassées ». Ce mouvement ne correspond à aucune création de fiche ni à une nouvelle filiation.

## Classement des pistes

Dans « À explorer », un pont possible désigne une référence familiale en attente citée depuis au moins deux composantes distinctes. Les mentions documentaires ne relient pas ces composantes. Une même référence compte une seule fois par fiche, quel que soit le nombre de preuves. Écarter les identités protégées et les dossiers à revoir. Classer par nombre de ponts possibles, puis par nombre de proches à explorer. Le classement ne valide aucune filiation. Les nouvelles éditions publiques conservent uniquement les décomptes par fiche publique.

## Mesurer la synchronisation de l’arbre

Pour tester localement une addition sur une descendance binaire synthétique, lancer `node --max-old-space-size=440 live/benchmark-sync.mjs 100000`. La taille maximale est de 1 000 000. Le test vérifie la charge et la mémoire libre avant de construire les données. Il ne consulte aucune base ni aucun service.

Le temps d’indexation initial est séparé du temps de mise à jour. Celui-ci couvre l’ajout d’une fiche et de son lien, la copie structurée du message et son application sur le second graphe en mémoire. La taille JSON sert de repère de comparaison. Le navigateur utilise la copie structurée. Les tableaux d’indices ne représentent qu’une partie de la mémoire, dont le pic est donné pour tout le processus. Le test ne mesure ni le transfert réseau, ni le calcul des positions, ni le dessin à l’écran.

Le lecteur conserve au plus seize modifications consécutives pour le calcul en arrière-plan. Les changements de profils verrouillés, les réinitialisations et les historiques trop longs déclenchent une synchronisation complète. Vérifier également `node live/web/check.mjs` pour les parcours en navigateur, la sélection et la stabilité de la caméra.

## Tester le zoom sur une grande descendance

`node live/web/check.mjs` utilise une base temporaire et un navigateur Chromium. Il vérifie la vue d’ensemble, le regroupement des fiches, le cercle, le dépliage et le zoom sur un enfant de la dernière génération. Une autre épreuve couvre les unions multiples et les ancêtres communs sur 100 000 fiches. Ces familles synthétiques restent hors de l’atlas.

Le premier test utilise 100 000 fiches en local et un million au format ordinateur dans GitHub Actions. Pour reproduire le grand test sur une machine disposant de plusieurs gigaoctets libres, définir `LIGNEES_TEST_MILLION=1` pour cette commande uniquement. La mesure commence avec le graphe déjà en mémoire et inclut son envoi au processus de calcul, le placement et la mise à jour des éléments SVG. Les groupes de la vue d’ensemble représentent toutes les personnes. Au zoom rapproché, seules les cartes et les branches visibles sont dessinées. Ce test ne mesure ni le téléchargement initial ni la capacité à traiter un million de personnes avec unions multiples.
