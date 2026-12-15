# Contrôle des propositions

Avant de créer ou compléter une fiche, appliquer le [guide de saisie des personnes et des relations](saisie.md).

Une personne ou un agent soumet une proposition. Le programme retourne un avis et des identifiants locaux à examiner. Il ne modifie aucun fichier. Ne pas verser ces résultats dans un dépôt public.

## Essai sur une proposition fictive

```sh
node examples/proposal.mjs > ../proposition.json
node scripts/review.mjs examples/demo.json ../proposition.json
```

Le fichier est en UTF-8. Utiliser un terminal qui conserve cet encodage. La proposition accepte `name`, `birthName`, `aliases`, `birth`, `place`, `parents`, `external` et `sources`. Les parents et le lieu sont référencés par leurs identifiants locaux. Voir [l’exemple complet](../examples/proposal.mjs).

| Résultat | Interprétation |
| --- | --- |
| `blocked` | Identifiant externe déjà attribué ou nom, jour de naissance et lieu ou parent concordants. Examiner la fiche existante. |
| `review` | Un homonyme, une date compatible avec un lieu ou parent commun, ou deux parents communs demandent une vérification. |
| `pending` | Il manque une naissance, un lieu ou parent de référence, ou des preuves suffisantes. |
| `eligible` | Proposition admissible à une validation humaine. Aucun ajout automatique. |

La recherche normalise casse, accents, espaces et traits d’union. Elle prend aussi en compte les variantes explicites et le nom de naissance. Des jumeaux partagent des parents, une date et parfois un lieu. Un rapprochement sert à comparer leurs fiches sans jamais les fusionner automatiquement. Le moteur ne détecte pas toutes les erreurs de saisie, traductions ou translittérations.

## Preuves

Chaque référence porte un identifiant `id`, une description `ref`, une origine stable `origin` et les catégories de faits `supports`. Garder la même origine pour les copies d’un document. Les catégories reprennent les types de faits et de liens ainsi que `identity`.

- `archive` désigne une pièce d’archive primaire. `register` et `study` correspondent à un registre ou une étude documentée. `testimony` enregistre une déclaration.
- `social` exige l’URL HTTPS de la publication et une date de consultation complète `captured`. La date de publication `published` est facultative. Une publication accompagnée d’une photo peut corroborer une autre source.
- `photo` documente une photographie avec un objet `photo` contenant `ref`, `caption` et éventuellement `sha256`. Une publication sociale peut utiliser le même objet. Conserver l’image originale hors du dépôt. Le lecteur ne télécharge rien et ne compare pas les visages.

Une photo de groupe peut documenter une présence. La présence de deux personnes sur la même photo ne démontre ni mariage ni filiation. Limiter `supports` aux faits étayés par le document et sa légende. Une sortie d’IA seule ne constitue pas une source.

Pour rendre une identité admissible, la règle initiale demande une archive ou deux références d’origines distinctes dont au moins un registre ou une étude. Chacune doit étayer à la fois l’identité et la naissance. Une publication sociale ne compte dans ce seuil qu’avec photo. Une référence identique ou une même empreinte connue ne comptent pas deux fois. L’authenticité et l’indépendance des pièces restent à vérifier par une personne.

Les instantanés personnels acceptent les témoignages incomplets afin de préparer une recherche. Le contrôle des propositions n’est pas un verrou transactionnel sur les éditions manuelles du JSON. Le formulaire ne publie aucune fiche. Les éditions publiques de l’atlas suivent un parcours distinct.
