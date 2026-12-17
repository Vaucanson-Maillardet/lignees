# Ajouter toute personne retrouvée à l’atlas

Règle de Victor : toute personne retrouvée entre dans la base commune, ancêtre ou pas (témoin, parrain, voisin, conjoint d’un collatéral…). Les arbres se reconstruisent au fur et à mesure que les liens sont trouvés. Il n’y a pas d’arbre familial à part.

- Une personne **morte de façon sourcée**, **née il y a plus de 100 ans**, ou **mentionnée dans un document vieux de plus de 123 ans** (record de longévité) est publique avec nom, dates, lieux et sources.
- Toute autre personne entre aussi dans la base, sous cadenas. Le propriétaire la voit en entier sur son site local, avec ses liens. Les éditions publiques, et donc les comptes non autorisés, ne la reçoivent jamais. Elle se déverrouille dès qu’une preuve de décès ou une date suffisante arrive.
- Une personne déjà présente dans Wikidata n’est pas recopiée : indiquer `wikidata: "Q…"` et elle est reliée à sa fiche existante.

## Écrire un lot

```sh
node live/deceased.mjs BASE_LOCALE lot.json          # contrôle, rien n’est écrit
node live/deceased.mjs BASE_LOCALE lot.json --apply  # écriture en une transaction
```

Un lien déjà dans la base et relu dans un autre lot n’est plus ignoré : la nouvelle source s’ajoute à ses preuves et sa confiance monte (probable → prouvé avec un acte), jamais ne descend. Le rapport affiche « Lien relevé ». Pour retrouver les liens qu’une version précédente a laissés trop bas :

```sh
node live/deceased.mjs BASE_LOCALE --liens-a-relever lot-1.json lot-2.json …  # liste, rien n’est écrit
node live/deceased.mjs BASE_LOCALE lot-1.json --apply                          # relève les liens de ce lot
```

Pour retirer une seule relation sur décision (par exemple un père pris dans un arbre en ligne quand l’acte en nomme un autre) :

```sh
node live/deceased.mjs BASE_LOCALE --retirer-relation PARENT ENFANT parent [--apply]   # ou A B spouse|divorce|sibling
```

Une relation appuyée sur un acte n’est retirée qu’avec `--force`.

```json
{
  "agent": "agent:recherche-lorme",
  "sources": {
    "a1": { "type": "acte", "commune": "Val-des-Pins", "acte": "Naissance n° 4", "cote": "AD99 1E 2 vue 3", "consulted": "2026-12-01", "passage": "…" },
    "g1": { "type": "arbre", "url": "https://…", "author": "…", "consulted": "2026-12-01" }
  },
  "people": [
    { "key": "jeanne", "given": "Jeanne", "family": "Lorme",
      "birth": { "date": "1842-03", "place": "Val-des-Pins", "confidence": "proven", "sources": ["a1"] },
      "death": { "date": "1901", "approx": "vers", "confidence": "probable", "sources": ["g1"] },
      "facts": [{ "kind": "occupation", "value": "couturière", "date": "1870", "sources": ["a1"] }],
      "mentions": [{ "date": "1868-05-02", "value": "témoin au mariage", "sources": ["a1"] }] }
  ],
  "links": [
    { "kind": "parent", "parent": "paul", "child": "jeanne", "role": "father", "confidence": "proven", "sources": ["a1"] },
    { "kind": "spouse", "a": "jeanne", "b": "L0123456789ab", "date": "1868", "sources": ["a1"] }
  ]
}
```

- Types de source : ceux de la famille (`acte`, `wikidata`, `presse`, `web`, `base`, `arbre`, `photo`, `temoignage`) avec les mêmes champs obligatoires.
- Confiance par fait et par lien : `proven` (prouvé), `probable`, `hypothesis` (hypothèse). Un arbre en ligne, une photo ou un témoignage seuls plafonnent à `probable`. Une hypothèse est gardée sur la fiche mais ne lève jamais un cadenas et n’est jamais tracée comme lien.
- Dates : `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ`, avec `approx` = `vers`, `avant` ou `après` si besoin.
- Un lien peut viser une clé du lot, un identifiant local `L…` ou un identifiant Wikidata `Q…`.

## Identifiants et doublons

Chaque personne reçoit un identifiant local stable `L` + 12 caractères, calculé à la création à partir du nom, de la naissance et de la première source. Relancer le même lot enrichit les mêmes fiches sans doublon. Pour compléter une fiche existante, indiquer `sameAs: "L…"`.

Un nom identique (dans un ordre quelconque, ou prénom + nom de naissance) avec des années compatibles à deux ans près met la nouvelle fiche en révision d’identité : elle est écrite mais exclue de l’édition publique. Si ce sont bien deux personnes, relancer avec `distinctFrom: ["L…"]` ; si c’est la même, avec `sameAs`. Aucune fusion n’est automatique.

## Fiche d’accueil du propriétaire

`node live/deceased.mjs BASE --ma-fiche L… --apply` désigne la fiche du propriétaire. Sur le site local, le bouton « Ma famille » et l’ouverture du site partent de cette fiche de la base commune : il n’y a plus de copie familiale séparée une fois la famille migrée. Une édition publique ne la nomme jamais.

## Ce qui sort dans l’édition publique

Les citations publiques gardent le type, le niveau et la référence (cote, lien). Le passage recopié, le nom d’un déclarant, la légende d’une photo et l’auteur d’un arbre restent dans la base locale (`local_sources`). Ne jamais écrire le nom d’une autre personne dans un champ libre : la relier par un lien. Les résidences ne sont publiées que pour une personne morte de façon sourcée ou attestée il y a plus de 123 ans.
