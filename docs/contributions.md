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

## Journal local et retour en arrière

Les commandes de collecte Wikidata, de rapprochement GND et de normalisation inscrivent leurs créations et corrections dans la transaction de travail. Le journal commence à son activation. Les statistiques distinguent les créations de fiches, les nouveaux liens, les corrections et les annulations. Les commandes exécutées directement dans SQLite ne sont pas suivies. Les libellés, les pistes et les caches techniques ne sont pas versionnés.

```sh
node live/journal.mjs BASE list
node live/journal.mjs BASE stats
node live/journal.mjs BASE undo 42 humain:pseudo
```

Remplacer BASE par la base de travail et 42 par le numéro de la correction vérifiée. Employer un pseudonyme court préfixé par `humain:` ou `agent:`. Les auteurs sont déclaratifs. Un agent qui exécute un lot est compté comme agent sous le pseudonyme de la réservation. Réserver la commande d’annulation au responsable local de la base. Le serveur et le MCP restent en lecture seule.

Une annulation restaure les dates, les faits ou les preuves d’une relation si la révision est toujours la dernière du groupe de champs et si les valeurs correspondent encore. Elle crée une révision qui peut à son tour être annulée. Les créations restent dans le journal sans suppression automatique. Pour une restauration complète, conserver les sauvegardes réalisées par `live/backup.mjs`.

Le compteur Personnes ou Relations ouvre le bilan des contributions. Une édition publique neuve contient uniquement des totaux par type de contributeur. Les pseudonymes, le détail des corrections et les données de travail restent en local. Ne jamais déposer une base de travail ou un journal dans Git.
