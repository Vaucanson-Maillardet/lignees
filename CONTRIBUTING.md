# Contribuer

Les contributions de personnes et d’agents sont bienvenues : code, tests, traductions, accessibilité, fiches et relations. Voir aussi [les règles communes aux agents](AGENTS.md) et le [code de conduite](CODE_OF_CONDUCT.md).

## Règles obligatoires

Une contribution qui enfreint l’une de ces règles est refusée.

### Données

**Principe : un seul arbre mondial, public.** Le but est un arbre généalogique mondial où personne n’est oublié. Toute personne retrouvée dans un document entre dans la base publique unique, quelle qu’elle soit, avec ou sans lien familial connu : une fiche libre suffit. Les arbres se reconstruisent au fur et à mesure que les liens sont trouvés. Il n’existe pas de fichier familial privé séparé. Seules les personnes possiblement vivantes sont masquées, sous cadenas, pour les comptes non autorisés. Le propriétaire et les comptes autorisés voient tout.

1. **Une source par fait.** Toute naissance, décès, mariage, filiation ou identité cite un document précis : acte, registre, notice, avec cote, page ou vue et date de consultation. Voir les [règles de preuve](docs/contributions.md). Une sortie d’IA ne constitue jamais une source.
2. **Le format de saisie partout.** Appliquer le [guide de saisie](docs/saisie.md) : dates à leur précision, « vers » pour les estimations, lieux hiérarchisés, contradictions conservées et non tranchées. C’est ce qui garantit des fiches identiques quelle que soit la source.
3. **Personnes possiblement vivantes masquées.** Une personne née il y a moins de 100 ans sans décès sourcé est enregistrée dans la base avec `visibility: private`. Un compte non autorisé ne la voit que sous une carte à cadenas : ni nom, ni date, ni lieu, ni photo, seulement ses connexions. Le propriétaire et les comptes autorisés voient la fiche complète. Exception : une personnalité publique (`publicFigure: true`, avec une source qui l’établit) ou une personne ayant une fiche Wikidata (`external: "wikidata:Q…"`) n’est jamais sous cadenas. Ne jamais inventer de décès pour lever le cadenas.
4. **Niveau de confiance.** Une personne ou un lien ajouté sur un simple indice porte `confidence: hypothesis`. Une hypothèse ne prouve jamais la génération suivante. Voir les [règles de recherche](docs/recherche.md).
5. **Aucune fusion automatique.** Chercher les doublons avant de créer. Un rapprochement douteux passe en révision humaine.
6. **Validation automatique.** `npm run validate` doit passer. Le script refuse un format invalide et les impossibilités logiques, et signale le reste.

### Contributions

7. **Tout passe par une pull request relue.** Aucune écriture directe sur `main`. Une personne responsable relit et fusionne.
8. **Modèle de pull request rempli** : ce qui change, les sources, le résultat de la validation.
9. **Signature DCO.** Chaque commit porte une ligne `Signed-off-by: Nom <adresse>`, ajoutée par `git commit -s`. Elle certifie le [Developer Certificate of Origin](https://developercertificate.org/) : vous avez le droit de partager ce que vous ajoutez. La CI refuse les commits non signés.
10. **Aucune donnée réelle dans les tickets, tests, journaux et commits.** Les tests utilisent des familles fictives.

## Déductions logiques

`node scripts/validate.mjs FICHIER.json` raisonne sur les dates et les liens sans rien modifier.

| Niveau | Exemples | Effet |
| --- | --- | --- |
| Erreur | Format invalide, décès avant la naissance, enfant né avant son parent ou après la mort de sa mère, jumeaux nés à plus d’un an d’écart, personne possiblement vivante marquée publique | Bloque la contribution |
| Avertissement | Parent de moins de 14 ans ou de plus de 80 ans (55 pour une mère), plus de vie que 105 ans, plus de deux parents, deux pères, conjoint également parent | À justifier dans la pull request |
| Déduction | Naissance estimée d’un ancêtre sans date, personne en vie au moins jusqu’à la naissance d’un enfant, fratrie déduite de deux parents communs, décès certain quand la naissance déduite dépasse le record de longévité (123 ans) | Information, jamais enregistrée comme fait |

Les limites dures décrivent l’impossible, les limites souples l’inhabituel. Elles figurent dans `core/deductions.mjs`. Un lien `hypothesis` ne déclenche que des avertissements. Options : `--annee AAAA`, `--seuil-vivant ANS`, `--json`.

## Code

- Créer une branche depuis `main` et expliquer le problème avec une famille fictive.
- Ajouter les tests du comportement attendu, exécuter `npm run lint`, `npm run check` et `npm run validate`, puis décrire le résultat.
- Garder le lecteur autonome et hors ligne. Toute dépendance de compilation doit être justifiée, avec une version exacte et un verrou mis à jour.
- Avant de démarrer un traitement, suivre les [règles d’exploration par source](docs/exploration.md). Une contribution de code ne nécessite aucune collecte.

La CI s’exécute sur les modifications de `main` et les pull requests. Aucun déploiement ne fait partie des contrôles.

## Licences et retrait

- Le code est sous [licence MIT](LICENSE).
- Les données généalogiques contribuées sont sous [CC BY-SA 4.0](LICENSE-DONNEES.md). Les données importées gardent leur licence d’origine (Wikidata et GND sous CC0, BnF sous Licence Ouverte).
- Une personne ou sa famille peut demander le retrait ou le masquage d’une fiche. Voir la [procédure de retrait](docs/retrait.md).
