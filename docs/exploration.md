# Exploration des arbres par source

Ces règles s’appliquent aux contributions humaines et aux agents. Le serveur de lecture, la collecte et les contrôles sont indépendants. Démarrer le lecteur ne doit jamais relancer les traitements de fond.

## Ordre de recherche

1. Choisir une source et une racine. Conserver la provenance des affirmations. Ajouter à la file les identifiants rencontrés, y compris les citations hors famille, sans les confondre avec des personnes admissibles. Vérifier le type de chaque entité avant insertion.
2. Finir en priorité la famille active. Remonter le premier parent, puis ses propres parents tant qu’une piste existe. À une impasse, dépiler la branche la plus récente qui reste à explorer. Visiter ainsi les autres parents, les enfants, la fratrie puis les unions. Une citation sans lien familial attend son tour.
3. Chaque identité n’est traitée qu’une fois par source et par campagne. Les boucles, les unions entre branches et les ancêtres communs ne doivent ni créer un double ni provoquer une recherche infinie. Une référence n’est jamais une preuve suffisante de filiation.
4. Quand la pile est vide, commencer une autre composante connue, puis les références en attente. Ne pas faire tourner plusieurs arbres en parallèle sur une même source locale. Si une nouvelle preuve relie deux composantes, conserver les identifiants existants et actualiser les liens.
5. Conserver les ambiguïtés pour révision. Ne jamais déduire une identité d’une ressemblance, d’un patronyme ou d’une photo seule. Appliquer les [règles de preuve](contributions.md) avant toute publication. La base de travail reste distincte d’une édition validée.

## Coordination et reprise

### Campagne ordonnée

La commande `node live/collect.mjs BASE --ordered PLAN.json` réserve Wikidata et parcourt les identifiants de `roots`, puis les listes de `later` dans leur ordre. Le plan reste à côté de la base, hors Git. Exemple fictif de structure à utiliser uniquement en test.

```json
{"roots":["Q101","Q102"],"later":[["Q103"],["Q104","Q105"]]}
```

Le parcours conserve une pile distincte par empreinte de la liste initiale. Garder `roots` intact pour reprendre. Les lots suivants peuvent être ajoutés en fin de plan. Une fonction publique fournit une piste, jamais une filiation. Les fiches déjà enregistrées sont parcourues depuis leurs liens. Une référence verrouillée peut être consultée auprès de la source sans rendre son contenu privé accessible au lecteur.

Une référence manquante ou sans déclaration active de type humain ne permet pas de continuer la branche par ses liens entrants. Conserver ses mentions comme pistes à vérifier. Les entrées plus anciennes de la pile peuvent précéder ce contrôle. Elles ne prouvent aucun lien avec la racine. Vérifier la chaîne de filiation avant de la retenir.

Le moteur ne choisit une nouvelle racine qu'après vidage de la pile. Chaque visite et l’ajout des pistes familiales sont enregistrés dans la même transaction. Une interruption réseau laisse la tâche en place. Les citations hors famille restent dans la file générale. Un dossier déjà visité dans cette campagne ne redémarre pas une autre exploration. La fin de la campagne dépend des pistes, sans seuil de fiches. Créer le fichier vide `PLAN.json.pause` pour arrêter la campagne après la requête en cours. Conserver le plan avec les sauvegardes. Retirer le fichier de pause et relancer la même commande uniquement après autorisation.

Pour sauvegarder la campagne en cours, lancer `node live/backup.mjs BASE --ordered PLAN.json`. Le contrôle compare deux reprises de la pile ordonnée et conserve le plan à côté de la copie. Il refuse un plan absent ou dont les racines initiales ont changé. Une fois la campagne enregistrée, le collecteur refuse également de reprendre sur la file générale. Pour restaurer, conserver la base active, utiliser un nouveau chemin pour la copie, vérifier les empreintes du plan et attendre la libération de la réservation initiale. Un nouvel emplacement de base ne partage aucun verrou avec le premier.

Le mode `--watch --ordered PLAN.json` accompagne le collecteur déjà réservé. Il sauvegarde par paliers de 500 fiches ou après une heure si le nombre de fiches a changé. Il contrôle la charge et la place disponible avant une copie et s’arrête si le fichier de pause apparaît ou si la réservation disparaît. Il continue après 10 000 fiches. Le compteur brut, les justificatifs de visibilité et le nombre d’identités distinctes vérifiées sont trois mesures différentes. Garder les mentions en attente en dehors de ce parcours.

La réévaluation locale d’une fiche ancienne distingue les preuves de décès des présomptions. La borne documentée dans `live/historical.mjs` est une photographie datée du record de longévité vérifié. Seule une naissance strictement antérieure à la borne, y compris à la fin de la période possible, permet cette présomption. Un enfant dont la naissance est ainsi documentée peut fournir une borne à son parent sans date. Exclure les filiations incertaines, adoptives ou contradictoires. Une présomption ne renseigne aucune date de décès et ne permet pas l’export public.

La pile SQLite `frontier` conserve le chemin de travail. `visited` enregistre les identités visitées et `walks` les racines par source. Un parcours `active` peut reprendre. `exhausted` signifie que les pistes familiales connues à cet instant sont épuisées sur cette source. `review` indique qu’il reste des cas à examiner. Aucun de ces états ne garantit que la généalogie est exhaustive. Une erreur réseau conserve la tâche au sommet de la pile. L’enregistrement et l’avancement forment une seule transaction.

Les réservations `leases` sont exclusives par source dans une même base. Elles expirent après 180 secondes en cas d’arrêt brutal. Les agents suivants consultent les états et choisissent une autre source ou les révisions disponibles. Les clones Git indépendants ne partagent pas ces réservations. Pour une contribution distribuée, utiliser un coordinateur commun avant de répartir les tâches. Ne jamais synchroniser des bases privées par Git.

## Budget local

Avec `LIGNEES_PROFILES=1`, la collecte ordonnée réserve des créneaux aux libellés des prénoms, patronymes, langues et convictions et au contrôle de P140 sur les fiches existantes. Ces lectures partagent le bail et la cadence de la collecte. Une visite familiale lit une personne. Les compléments techniques portent sur 25 libellés ou 10 notices existantes au maximum par requête. La priorité va aux fiches du parcours. Ils ne créent ni personne, ni lien, ni visite. Une révision discordante reste à examiner. La table locale `profile_checks` garde l’état du contrôle et `profile_labels` la révision des libellés. Ne pas lancer un second enrichissement en parallèle.

Pour vérifier le direct en mode léger, définir `LIGNEES_TEST_LIGHT=1` pour `node live/web/check.mjs`. Les épreuves de descendance et d’unions multiples utilisent alors 20 000 fiches synthétiques. Le seuil de regroupement du second test est de 15 000 personnes.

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

### Atteindre 10 000 fiches avec justificatif de visibilité

Par défaut, le collecteur s’arrête à 10 000 fiches locales. Si certaines restent sans justificatif, arrêter tout autre travail Wikidata sur cette base, terminer le [contrôle des preuves](saisie.md) et sauvegarder la base. Pour reprendre la même branche jusqu’à 10 000 fiches admissibles, utiliser les deux commandes suivantes dans deux terminaux distincts.

```sh
node live/backup.mjs CHEMIN_BASE --watch --public-goal
node live/collect.mjs CHEMIN_BASE --public-goal
```

Ce mode est réservé à la base de collecte locale. Les personnes protégées, les identités à vérifier et les justificatifs absents, invalides ou liés à une autre révision ne comptent pas dans le seuil. La file, les règles de charge et les limites de requêtes restent les mêmes. Une file épuisée peut interrompre la collecte avant le seuil. Avant toute diffusion, contrôler l’export lui-même avec `node live/publish.mjs --check DOSSIER BASE_LOCALE`. Le nombre de justificatifs ne suffit pas à valider les relations ou à écarter tous les doublons.

Le serveur écoute sur la boucle locale au port 43873. La sauvegarde simple vérifie l’intégrité SQLite et les clés étrangères. Avant le renommage définitif, deux ouvertures de la copie doivent retrouver la même prochaine piste de la branche ou les mêmes prochaines tâches des lots. Les transactions sont annulées sans appel externe. Une copie en `.partial` ne constitue pas un point de reprise validé. L’option `--watch` de la sauvegarde ajoute un instantané par palier de 500 personnes. Le collecteur réutilise la file existante. Sur une base neuve, il commence par Élisabeth II. Interrompre le processus avec Ctrl+C pour arrêter la collecte. La commande de collecte n’est jamais un test.

Pour les audits, définir `LIGNEES_AUDIT_LOG` vers un fichier local propre à la version et à la base contrôlées. Lancer `node live/audit.mjs CHEMIN_BASE`. Le journal permet la reprise. Commencer par un contrôle détaillé par personne. Après dix contrôles détaillés réussis, espacer de 10, 20, 30 fiches et ainsi de suite. Revenir au contrôle individuel dès une anomalie. Vérifier les captures sur mobile et ordinateur. Les tests automatiques ne remplacent pas cette lecture.

## Reprise des anciennes piles Wikidata

Certaines versions parcouraient les liens de famille avant de vérifier le type humain. Sur une ancienne base de travail, utiliser `node live/defer-legacy.mjs BASE` pour compter les pistes sans preuve familiale ni entrée dans la file. Après sauvegarde, `node live/defer-legacy.mjs BASE --apply` les conserve comme références secondaires, à raison d’une piste par identifiant. La racine, la profondeur et la position d’origine restent dans la table locale `legacy_frontier`. La transaction préserve la tête de pile en cours de traitement et les réservations. Le graphique indique « Pistes reclassées ». Ce mouvement ne correspond à aucune création de fiche ni à une nouvelle filiation.

## Classement des pistes

Dans « À explorer », un pont possible désigne une référence familiale en attente citée depuis au moins deux composantes distinctes. Les mentions documentaires ne relient pas ces composantes. Une même référence compte une seule fois par fiche, quel que soit le nombre de preuves. Écarter les identités protégées et les dossiers à revoir. Classer par nombre de ponts possibles, puis par nombre de proches à explorer. Le classement ne valide aucune filiation. Les nouvelles éditions publiques conservent uniquement les décomptes par fiche publique.

## Vérifier le jalon sur une sauvegarde ordonnée

Sur une copie de travail publique accompagnée de son plan, lancer en lecture seule et en période de faible charge `node --max-old-space-size=150 live/check-quality.mjs COPIE --ordered COPIE.france.json`. Vérifier auparavant que le fichier de plan correspond à la sauvegarde. Le contrôle vérifie l’empreinte des racines initiales et renvoie des nombres par position dans le plan, sans nom ni identifiant individuel. Les positions commencent à 1. Le total de l’atlas comprend aussi des fiches antérieures au parcours. Les visites incluent les références anonymes.

| Mesure | Lecture |
| --- | --- |
| `reviewVisits` | Références parcourues restant à examiner, y compris les entités manquantes ou dont la nature humaine n’est pas établie |
| `visible` | Fiches présentes dans le lecteur local, y compris les présomptions |
| `supported` | Justificatif de visibilité sur la même révision, hors identités protégées ou à vérifier |
| `missingEvidence` | Nom manquant, absence de déclaration active exploitable sur la révision, affirmation sans source ou justificatif de lien manquant |
| `issues` | Au moins un avertissement de date, de lieu, de parenté ou une déclaration signalée pour vérification |
| `possibleDuplicates` | Même révision, même identifiant GND ou nom normalisé commun avec même année de naissance ou de décès. Les variantes et les deux fiches du rapprochement sont examinées. |
| `candidates` | Fiches avec justificatif restant après retrait de ces trois catégories qui peuvent se chevaucher |

Ce tri ne détecte pas tous les doublons, ne vérifie pas l’indépendance des sources et ne valide aucune filiation. Il ne suffit pas pour annoncer le jalon des 10 000. Ne pas additionner des nombres issus de sauvegardes successives.

## Fiches historiques dans le lecteur local

Un triangle sur la carte et un avertissement sous le nom signalent les figures que la description de la source qualifie de mythiques, légendaires ou semi-légendaires. Conserver la nuance de la description. Le contrôle ordonné les écarte des candidates à valider. L’absence de marque ne garantit pas l’historicité d’une personne. Ce signal est indépendant du statut de confidentialité.

Conserver le signe des années avant J.-C. et la précision de la source. Une période antique documentée ou un proche direct daté de l’Antiquité peut justifier un décès présumé. Ne pas propager cette présomption de proche en proche. Écarter les liens contestés et les dates contradictoires pour cette déduction. Ne jamais fabriquer de date de décès ni utiliser la présomption seule pour publier une fiche.

Lorsqu’une fiche masquée rencontre aussi un conflit d’identité, indiquer « Identité à vérifier » et garder la référence anonyme jusqu’à vérification. Ne pas fusionner des homonymes sur leur seul nom.

Pour les familles médiévales et modernes, `historicalKin` permet aussi une présomption locale à partir d’un mariage, d’une filiation ou d’une fratrie documentés. Le proche direct doit avoir une déclaration datée pour sa propre naissance avant 1700 ou son décès avant 1800. Ces marges prudentes sont des critères de lecture. Elles ne datent aucun événement de la personne recherchée. Écarter les dates récentes, les années concurrentes, les liens contestés, les rôles incertains et les conflits d’identité. Une autre présomption ne sert jamais de date de référence.

La mention « vers » sur la naissance d’un proche n’invalide pas son décès daté si les deux indications sont compatibles. Pour la personne recherchée, une naissance « vers » une année antérieure à 1700 permet de contrôler la compatibilité avec un proche direct daté. Ne jamais utiliser l’année approximative comme justification de la présomption. Des jours de décès inconciliables interdisent aussi ce rapprochement.

Pour une naissance située dans un siècle ou une décennie de notre ère, une période entière achevée avant 1800 peut justifier une présomption locale. Ne pas traiter la valeur numérique représentant la période comme une année de naissance. Le contrôle des références anciennes distingue les différences de révision, les indices incompatibles et les autres motifs d’examen dans `profile_checks`.

Pendant le parcours ordonné avec les compléments activés, les références protégées déjà visitées sont réexaminées sur leur révision d’origine si un tel lien existe, y compris si le proche antique est apparu après la visite. Une différence de révision exige une nouvelle vérification. La fiche rétablie porte le motif « Décès présumé ». Pour une famille médiévale, la justification renvoie à la date du proche. Ce motif seul ne compte pas dans le jalon de visibilité et ne donne aucun droit de publication. Les compléments de lecture marqués `localOnly`, dont les rapprochements avec une étude historique, restent également hors export.

Une référence masquée reliée directement à une personne dont la fiche visible indique une naissance avant 1700 ou un décès avant 1800 reste anonyme avec la mention « Identité à vérifier » tant que le contrôle manque. L’affichage seul n’ouvre aucune fiche, ne déclenche aucune requête auprès de la source et ne modifie ni la pile de visites ni le compteur.

### Sources complémentaires à examiner

L’[ordre des mandats de l’Élysée](https://www.elysee.fr/la-presidence/les-presidents-de-la-republique) sert à vérifier les racines. Un mandat ne prouve aucun lien familial. Pour une localité et une période attestées, rechercher une cote, une vue et les mentions explicites de la filiation dans les registres d’état civil. Exemple de collection numérisée avec des périodes de couverture distinctes, les [archives de Bagnères-de-Bigorre](https://www.ville-bagneresdebigorre.fr/archives). Vérifier les conditions du fonds avant toute réutilisation.

Le [fichier des décès de l’Insee](https://www.data.gouv.fr/datasets/fichier-des-personnes-decedees) peut orienter un contrôle de dates, lieux et numéros d’actes. Il ne prouve ni une filiation ni l’identité par le seul nom. Tenir compte des omissions signalées par le producteur et du fichier des oppositions à la rediffusion. L’[agrégation de data.gouv.fr](https://www.data.gouv.fr/datasets/agregation-des-fichiers-des-personnes-decedees) fournit un champ d’opposition et le fichier d’origine. Ce sont deux accès à la même source. Aucun import en masse ne fait partie du parcours ordonné.

## Mesurer la synchronisation de l’arbre

Pour tester localement une addition sur une descendance binaire synthétique, lancer `node --max-old-space-size=440 live/benchmark-sync.mjs 100000`. La taille maximale est de 1 000 000. Le test vérifie la charge et la mémoire libre avant de construire les données. Il ne consulte aucune base ni aucun service.

Le temps d’indexation initial est séparé du temps de mise à jour. Celui-ci couvre l’ajout d’une fiche et de son lien, la copie structurée du message et son application sur le second graphe en mémoire. La taille JSON sert de repère de comparaison. Le navigateur utilise la copie structurée. Les tableaux d’indices ne représentent qu’une partie de la mémoire, dont le pic est donné pour tout le processus. Le test ne mesure ni le transfert réseau, ni le calcul des positions, ni le dessin à l’écran.

Le lecteur conserve au plus seize modifications consécutives pour le calcul en arrière-plan. Les changements de profils verrouillés, les réinitialisations et les historiques trop longs déclenchent une synchronisation complète. Vérifier également `node live/web/check.mjs` pour les parcours en navigateur, la sélection et la stabilité de la caméra.

## Tester le zoom sur une grande descendance

`node live/web/check.mjs` utilise une base temporaire et un navigateur Chromium. Il vérifie la vue d’ensemble, le regroupement des fiches, le cercle, le dépliage et le zoom sur un enfant de la dernière génération. Une autre épreuve couvre les unions multiples et les ancêtres communs sur 100 000 fiches. Ces familles synthétiques restent hors de l’atlas.

Le premier test utilise 100 000 fiches en local et un million au format ordinateur dans GitHub Actions. Pour reproduire le grand test sur une machine disposant de plusieurs gigaoctets libres, définir `LIGNEES_TEST_MILLION=1` pour cette commande uniquement. La mesure commence avec le graphe déjà en mémoire et inclut son envoi au processus de calcul, le placement et la mise à jour des éléments SVG. Les groupes de la vue d’ensemble représentent toutes les personnes. Au zoom rapproché, seules les cartes et les branches visibles sont dessinées. Ce test ne mesure ni le téléchargement initial ni la capacité à traiter un million de personnes avec unions multiples.
