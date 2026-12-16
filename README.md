# Lignées

Avant de créer ou compléter une fiche, appliquer le [guide de saisie des personnes et des relations](docs/saisie.md).

**[Télécharger l’atlas public](https://github.com/Vaucanson-Maillardet/lignees/releases/tag/atlas-167a941cfe11)** · **[Continuer l’exploration](campagnes/atlas-167a941cfe11/README.md)**

Cette édition réunit 6 541 fiches et 11 858 relations. Les quatorze lots proposent 273 personnes à vérifier indépendamment. Les pistes sans fiche publique validée restent locales. Commencer par les branches familiales Wikidata. Les données sont distribuées séparément du code.

Pour connecter un agent IA au lecteur public, suivre le [guide du serveur MCP local](docs/mcp.md).

Consulter le [guide du lecteur public et de l’exploration par source](docs/exploration.md) pour le parcours familial en profondeur, les limites de charge et la reprise.

[![Compilation et tests](https://github.com/Vaucanson-Maillardet/lignees/actions/workflows/checks.yml/badge.svg)](https://github.com/Vaucanson-Maillardet/lignees/actions/workflows/checks.yml)

Explorer un graphe familial sur son ordinateur, sans compte ni serveur. Le lecteur tient dans un fichier HTML autonome. La démonstration du dépôt utilise une famille fictive.

- **Arbre** — Sélectionner une carte pour explorer les générations qui l’entourent. Déplacer la vue au pointeur, zoomer ou rechercher une autre personne.
- **Cercle** — Un anneau par génération, du centre vers le bord. Utiliser la molette, le pincement ou les boutons de zoom pour redresser progressivement les branches. Sélectionner une personne puis choisir « Déplier » pour lire sa branche à plat. « Recentrer » restaure le cercle. Les liens privés masqués comptent en distance de graphe.
- **Les deux familles** — Depuis la fiche d’une personne mariée ou divorcée, ouvrir les deux ascendances et les fratries dans un panneau distinct. Les conjoints des aînés et des benjamins sont placés à l’extérieur quand l’ordre de naissance et les autres branches le permettent. Les unions éloignées passent sous les cartes. De grands graphes peuvent encore comporter des croisements.
- **Chronologie et carte** — Passer d’une personne à la famille entière. Les dates partielles gardent leur précision initiale. Les résidences sans date restent visibles sans trajet inventé.
- **Comparer** — Trouver un chemin comportant le moins de liens et calculer séparément le degré de filiation et les ascendants communs les plus proches.
- **Visiteur** — Les cartes privées gardent leurs connexions. Les informations personnelles sont retirées du fichier avant ouverture.
- **Contributions** — Examiner les collisions et les preuves, y compris les photographies et publications sociales documentées.

## Compilation

Prérequis de développement : Node.js 22 ou plus récent et npm. Exécuter ces commandes à la racine du dépôt.

```sh
npm ci --ignore-scripts
npm run build
```

Ouvrir **`dist/index.html`** dans un navigateur moderne avec JavaScript et WebAssembly activés. Aucun accès réseau n’est nécessaire à la lecture. Le module binaire `dist/path.wasm` est également intégré au HTML. Sa source est écrite à la main en [assembleur WebAssembly](engine/path.wat). L’interface et les outils de validation sont en JavaScript.

| Commande | Fonction |
| --- | --- |
| `npm run lint` | Vérifie la mise en forme du code |
| `npm run format` | Reformate les sources et tests |
| `npm test` | Exécute les tests Node, compilation WAT comprise |
| `npm run check` | Compile la démo, puis exécute les tests Node |
| `npx --no-install playwright install chromium` | Installe le navigateur de test la première fois |
| `npm run test:ui` | Teste la démo compilée sur ordinateur et écran mobile |
| `npm run verify` | Enchaîne compilation, tests Node et parcours dans le navigateur |

Pour utiliser Chrome déjà installé avec PowerShell, exécuter `$env:BROWSER_CHANNEL = 'chrome'` puis `npm run verify`. La [CI](.github/workflows/checks.yml) vérifie Linux et Windows. Les sorties de compilation, captures et traces restent hors du dépôt.

## Fichiers personnels

Dans le lecteur propriétaire, choisir **Modifier** pour compléter une fiche, ajouter des événements ou choisir une photo JPEG, PNG ou WebP. Les portraits sont recadrés en carré de 320 pixels. Les ajouts sont conservés en clair dans le stockage local du navigateur pour ce chemin de fichier. Ils ne modifient pas le JSON source ni la vue visiteur. Ils peuvent disparaître si les données du navigateur sont effacées ou si le fichier est déplacé. Une liste d’événements modifiée localement remplace celle de la personne dans ce navigateur. Les coordonnées sont facultatives, mais seules les localités géolocalisées figurent sur la carte.

Les repères rapprochés sont regroupés sur la carte. Ouvrir un groupe pour choisir une localité. Quand seul un cousinage est déclaré, un raccord ocre relie les branches ancestrales visibles. Il ne désigne aucun ancêtre commun en particulier.

Créer un répertoire **en dehors du dépôt** pour le JSON personnel et les deux éditions HTML. Le format est illustré par [la démo](examples/demo.json) et expliqué dans [l’architecture](docs/architecture.md). Pour une personne réelle, commencer par `"visibility": "private"`.

```sh
node scripts/build.mjs owner ../local/graphe.json ../local/prive.html
node scripts/build.mjs visitor ../local/graphe.json ../local/visiteur.html
```

**Garder le JSON et le HTML propriétaire privés.** Ils contiennent les informations en clair. Le fichier visiteur contient la structure des liens et les données des fiches déclarées publiques. La structure seule peut suffire à reconnaître une personne. Examiner le résultat avant tout partage.

## Portée de la version 0.1

Cette base locale lit un instantané JSON. Les modifications se font dans ce fichier puis nécessitent une nouvelle compilation. Le contrôle de propositions est consultatif. Il n’existe encore ni registre mondial, ni service de publication, ni synchronisation entre utilisateurs.

Voir les [règles de preuve](docs/contributions.md), [l’architecture](docs/architecture.md) et [le guide de contribution](CONTRIBUTING.md).

## Licence

Le code est sous [licence MIT](LICENSE). Les données généalogiques contribuées sont sous [CC BY-SA 4.0](LICENSE-DONNEES.md). Les métadonnées de la Bibliothèque nationale de France sont sous [Licence Ouverte](https://data.bnf.fr/licence). Conserver les sources et les dates de récupération indiquées dans l’édition. Le fond cartographique provient de Natural Earth via [world-atlas](https://github.com/topojson/world-atlas). La notice de ce jeu de données est intégrée aux fichiers générés. Les sources et photos personnelles restent extérieures au dépôt.
