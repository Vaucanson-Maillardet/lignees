# Architecture locale

## Moteur du lecteur en direct

À partir de 500 fiches, le lecteur ouvre l’arbre sur la sélection. « Tout l’arbre » restitue la vue d’ensemble. Dans le cercle dense, chaque génération utilise sa propre circonférence. Ouvrir un point restitue les liens de sa branche. Les positions dans cette vue d’ensemble ne constituent aucune preuve de parenté.

Le navigateur calcule le réseau dans un worker. Les tableaux d’indices passent au module Rust compilé en WebAssembly. Ce module calcule les ponts, le placement du réseau, l’espacement des rangées et les grandes descendances simples. JavaScript gère les règles de présentation, les familles complexes et les interactions. À partir de 2 000 sommets, WebGPU peut conserver la géométrie du réseau en mémoire vidéo. Canvas 2D reste disponible, notamment pour le mode Spectateur et en cas de perte du périphérique.

Node.js sert les vues et ouvre SQLite en lecture seule. Le plus court chemin utilise le module WAT. Le calcul du degré de parenté utilise le même code Rust en WebAssembly ou, en option sous Linux, via Node-API. Ni la compilation ni le lancement du lecteur ne démarrent la collecte.

Le module `engine/layout.wasm` est fourni. Pour le reconstruire avec Rust stable et tester le résultat, exécuter ces commandes à la racine après `npm ci --ignore-scripts`.

```sh
rustup target add wasm32-unknown-unknown
npm run build:engine
node --test tests/kernel.test.mjs
```

Pour tester le module natif facultatif sous Linux, exécuter `npm run build:native` puis `LIGNEES_NATIVE=1 node --test tests/kernel.test.mjs tests/live-server.test.mjs`. Définir cette variable uniquement si le module natif est installé. La version distribuée utilise WebAssembly par défaut.

## Lecteur de fichier

Le modèle est un graphe. La vue initiale affiche tout le fichier. « Voir les proches » conserve toutes les générations de descendants. Les enfants ayant les mêmes parents visibles partagent une seule branche qui part du milieu du trait entre les deux parents. Cette jonction ne présume aucun mariage. Les liens privés restent neutres.

Pour compléter un prénom seul, renseigner `role` sur les liens de filiation, avec `father` ou `mother`. Le lecteur privilégie le patronyme du père puis celui de la mère, parmi les données visibles. Il signale les déductions sans réécrire les identités. Utiliser `givenOnly: true` pour un prénom composé sans patronyme et `familyName` pour préciser un nom de famille composé.

Les fratries se lisent de gauche à droite, de la personne la plus âgée à la plus jeune. La sélection ne change pas leur ordre relatif. Les enfants d’une personne suivent le même tri. Les dates partielles sont classées par année puis par mois et jour connus, à la fin de la période en cas de précision manquante. À date identique, la position reste stable dans le fichier, sans déduire d’ordre de naissance entre jumeaux. Les personnes sans date viennent en dernier. Les fiches masquées sont placées sans consulter leur date de naissance.

```mermaid
flowchart LR
  A[Instantané JSON] --> V[Validation du graphe]
  P[Proposition] --> R[Contrôle des preuves et des doublons]
  V --> R
  R --> D[Avis pour relecture]
  V --> F[Projection propriétaire ou visiteur]
  W[path.wat] --> C[Compilation WABT]
  C --> H[Lecteur HTML hors ligne]
  F --> H
  M[Fond Natural Earth] --> H
  H --> U[Arbre, chronologie, carte, comparaison]
```

## Format de données v1

Dans le lecteur privé, une fratrie déclarée partage par défaut les parents de rôle connu et une case « ? » par parent manquant. Les liens déduits restent des hypothèses. Les cases créées à la lecture ne sont pas écrites dans le fichier source. Un lien de fratrie avec `half: true` ne propage pas la filiation. Les adoptions et les rôles ambigus nécessitent une saisie explicite. Pour un lien `cousin`, `viaFrom: "mother"` ou `"father"` limite le raccord à la branche indiquée du premier profil, sans créer de filiation.

Une bague signale un mariage déclaré (`spouse`), une bague brisée un divorce (`divorce`). Une seule de ces situations peut être renseignée par paire. La jonction des parents est centrée au-dessus de leurs enfants, indépendamment du statut matrimonial. Pour un prénom composé, les espaces entre prénoms deviennent des traits d’union quand le patronyme est délimité par `familyName` ou quand `givenOnly` est vrai.

Le fichier contient `version: 1` et cinq listes. Les identifiants sont locaux et stables dans le fichier source. N’utiliser que des lettres ASCII, chiffres, tirets et caractères de soulignement. Longueur maximale de 80 caractères.

| Liste | Champs |
| --- | --- |
| `people` | `id`, `name`, `visibility` explicite (`private` ou `public`), `source`. Options : `birthName`, `aliases`, `external` au format `registre:identifiant`, `note`. |
| `places` | `id`, `label`, `lat`, `lon` en degrés décimaux. Préférer le centre de la commune à une adresse précise. |
| `facts` | `person`, `kind`, `source`, `date` ou `place`. Types : `birth`, `death`, `residence`, `current`. Les résidences exigent un lieu. |
| `links` | `from`, `to`, `kind`, `source`. Mettre `inferred: true` pour une déduction à confirmer. |
| `sources` | `id`, `kind`, `ref`, `origin`, `supports` et [métadonnées de preuve](contributions.md). |

Les liens `parent` et `adoptive` vont de l’adulte à l’enfant. Les liens `spouse`, `sibling`, `twin` et `cousin` sont symétriques. Un cousinage déclaré peut être enregistré en l’absence de filiation connue. Ne pas déduire une adoption d’un patronyme ou d’un lieu de naissance.

Les dates suivent les formats `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ` du calendrier grégorien. Une année incomplète est un intervalle, jamais un 1er janvier fictif. Le validateur refuse les références orphelines, liens en double, auto-relations, cycles de filiation, dates impossibles et décès nécessairement antérieurs à la naissance. Plusieurs faits sourcés peuvent coexister. La résolution des divergences reste humaine.

## Calculs

Le côté du deuxième profil peut aussi être précisé par `viaTo`, selon la même convention que `viaFrom`. Ces deux indications restent dans la vue privée.

- `engine/graph.mjs` affecte un indice dense à chaque sommet et construit une liste d’adjacence compacte CSR. Les indices ne sont valides que dans ce lecteur.
- `engine/path.wat` parcourt le graphe non pondéré en largeur, avec une file et un tableau de prédécesseurs. Les indices sont vérifiés par le code hôte. Le module ne fait aucun import. Coût maximal linéaire en sommets et arêtes. Un chemin minimal est retourné en cas d’égalité.
- Le degré de filiation minimise la somme des deux distances vers un même ascendant, en incluant chaque personne à distance zéro. Il prend en compte les filiations adoptives et déduites. C’est une mesure descriptive du graphe. Un mariage ou un lien de fratrie direct raccourcit parfois le chemin sans modifier le degré. Un lien privé ne permet aucune déduction de filiation.
- La carte utilise des lieux fournis localement et un fond de carte simplifié. Elle relie uniquement des étapes individuelles datées d’années différentes. Les traits sont indicatifs. La vue familiale affiche les lieux sans relier des personnes entre elles.

## Frontière entre les deux éditions

`core/projection.mjs` construit un objet neuf par liste blanche. Le lecteur propriétaire contient les noms, lieux, événements et notes utiles à la consultation. Le JSON source conserve aussi les références détaillées. Le mode visiteur renumérote et mélange les cartes, retire les sources et notes, remplace chaque personne privée par un indice et un état masqué, supprime ses faits et réduit ses connexions à des liens neutres sans direction. Plusieurs liens masqués entre une même paire donnent un trait unique.

Le lecteur n’a ni compte ni mécanisme de révocation. Un fichier distribué reste lisible. Vérifier également les libellés des lieux et les noms publics avant de les inclure dans une édition visiteur. Une structure familiale peut être reconnaissable.

## Évolution envisagée

La version locale charge le graphe en mémoire. Elle ne prétend pas explorer des milliards d’identités dans le navigateur. Les prochains travaux seraient un journal de propositions versionnées, des revues humaines, des fusions réversibles, un index de recherche de candidats et un chargement par voisinage. La séparation entre le graphe validé et sa projection doit précéder toute API partagée.

## Actualisation du réseau

Le premier appel à `/api/network` donne les personnes publiques, les liens familiaux, les mentions et les champs `epoch` et `revision`. Le lecteur renvoie `epoch` et utilise la dernière révision comme valeur de `since`. Si `reset` vaut vrai, remplacer tout le réseau. Sinon, conserver la position des personnes connues dans la liste et remplacer tous les liens touchant les personnes reçues, dans les deux sens. L’absence d’un ancien lien dans cette réponse signifie son retrait.

Le lecteur reprend une copie complète après un redémarrage, une évolution des cycles, une référence absente de la table publique, plus de 512 changements ou plus de 128 personnes modifiées. Il ne transmet aucun identifiant privé comme marqueur de suppression. Le client suspend les lectures lorsque l’onglet est masqué et diffère le déplacement des points pendant un glissement. La dernière personne sélectionnée reste au même endroit à l’écran si elle est visible et que le mode Spectateur est inactif.
