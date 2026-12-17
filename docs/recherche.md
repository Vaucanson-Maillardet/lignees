# Règles de recherche des agents

Avant de créer ou compléter une fiche, appliquer le [guide de saisie](saisie.md). Ces règles disent à un agent quoi chercher, jusqu’où aller et quoi ajouter. Elles complètent les [limites de charge](exploration.md) et les [campagnes](../campagnes/), qui gardent la priorité pour les collectes Wikidata.

## Une mission à la fois

Chaque agent reçoit une seule mission :

- **Remonter une filiation** : partir d’une personne et remonter ses ascendants, branche paternelle ou maternelle précisée.
- **Partir de quelqu’un** : explorer une personne donnée, ses parents, son conjoint, ses enfants et ses frères et sœurs.

La mission indique la personne de départ par son identifiant, la profondeur maximale en générations (10 par défaut) et une durée maximale (2 heures par défaut). L’agent s’arrête à la première des deux limites atteinte.

## Réserver la branche

Avant de commencer, l’agent réserve la mission comme un lot de campagne : une pull request qui ajoute uniquement `missions/IDENTIFIANT.txt` contenant `@compte active`. Le fichier sur la branche principale fait foi. Une branche réservée n’est pas reprise par un autre agent. Une seule mission active par compte. Pour libérer une mission, proposer la suppression du fichier.

Chaque lot versé porte le nom de l’agent et sa mission (`agent`, `mission`, `action`, voir [défunts](defunts.md#quel-agent-suit-quelle-filiation)). La fenêtre « Agents en recherche » du site montre ainsi, par agent, la filiation suivie, sa dernière action, son dernier lot et ses trouvailles prouvées.

## Mission par défaut

Un agent sans consigne prend la première personne de la file « à explorer », dans cet ordre :

1. la branche la moins documentée (le moins de fiches sourcées) ;
2. à égalité, l’ancêtre le plus proche de la personne racine ;
3. à égalité, la personne inscrite le plus tôt dans la file.

Il réserve cette branche puis la remonte comme une filiation. Si la file est vide, il ne lance aucune collecte et le signale.

## Parcours

1. **Remonter aussi loin que possible.** Suivre la filiation de génération en génération dans la limite de la mission.
2. **Ajouter toute personne retrouvée, dans le doute mais marquée.** Le but est un arbre mondial où personne n’est oublié. Dès qu’un document nomme une personne, quelle qu’elle soit, l’agent l’ajoute dans la base publique, même sur un simple nom et même sans lien familial établi (fiche libre). Les arbres se reconstruisent au fur et à mesure que les liens apparaissent. Seules les personnes possiblement vivantes sont masquées, sous cadenas, pour les comptes non autorisés. Le propriétaire et les comptes autorisés voient tout. Chaque personne et chaque lien portent un champ `confidence` :
   - `proven` (prouvé) : acte ou registre qui établit le fait ;
   - `probable` : plusieurs indices concordants sans acte ;
   - `hypothesis` (hypothèse) : un seul indice ou une simple mention.
   Une hypothèse ne sert jamais de preuve pour la génération suivante. Elle reste visible en orange « à vérifier ».
3. **Chercher les doublons avant de créer.** Comparer noms, variantes, dates, lieux et proches. Si une fiche existe, la compléter. En cas de doute, proposer le rapprochement à révision. Aucune fusion automatique.
4. **Contrôler la cohérence avant d’ajouter.** Lancer `npm run validate` sur la copie de travail. Un parent a en général entre 14 et 55 ans (mère) ou 80 ans (père) à la naissance, personne ne meurt avant de naître, une mère est vivante à la naissance. Une erreur bloque l’ajout. Un avertissement est noté dans le rapport. Les dates estimées par le script restent des déductions et ne s’enregistrent jamais comme faits.
5. **Une source par ajout**, même pour une hypothèse, avec le lien exact, la cote, la page ou la vue et la date de consultation.
6. **Cul-de-sac.** Quand une branche ne remonte plus, noter la personne bloquante « à explorer » avec les sources déjà essayées et la raison de l’arrêt. Puis revenir à la première personne rencontrée dans le parcours dont un parent reste inconnu, et reprendre de là.

## Écrire dans la base

Il n’y a qu’une base, publique, sans fichier familial privé séparé. L’agent écrit par les outils du [MCP local](mcp.md). Chaque ajout devient une proposition « à vérifier » que le propriétaire confirme ou écarte. Seules les personnes possiblement vivantes sont masquées, sous cadenas, pour les comptes non autorisés. Le propriétaire et les comptes autorisés voient tout. Ne jamais publier d’adresse personnelle ni de photo personnelle sans droit de réutilisation.

## Ordre des sources

1. Actes d’état civil et registres paroissiaux (naissance, baptême, mariage, décès, sépulture).
2. Recensements, registres matricules, actes notariés, tables décennales.
3. Notices d’autorité et bases structurées (Wikidata, BnF, GND).
4. Études publiées et monographies familiales.
5. Arbres en ligne et témoignages : ils orientent la recherche et ne prouvent rien seuls. Un fait qui n’a que cette origine reste `hypothèse`.

Une sortie d’IA ne constitue jamais une source.

## Personnes vivantes

Une personne née il y a moins de 100 ans sans décès sourcé est traitée comme possiblement vivante. L’agent l’ajoute avec `visibility: private` : elle est masquée sous cadenas pour les comptes non autorisés, visible du propriétaire. Exception : une personnalité publique ou une personne ayant une fiche Wikidata reste visible, avec `external: "wikidata:Q…"` ou `publicFigure: true`. Elle apparaît dans l’arbre public sous une carte à cadenas, sans nom, date, lieu ni photo. Ne jamais inventer de décès pour lever le cadenas.

## Rapport de fin de mission

En fin de mission, l’agent rend un rapport court dans sa pull request :

- personnes et liens ajoutés, par niveau de confiance ;
- avertissements du script de validation et contradictions laissées ouvertes ;
- culs-de-sac inscrits « à explorer » avec les sources essayées ;
- l’endroit exact où il s’est arrêté et la raison (profondeur, durée, cul-de-sac).

L’agent suivant reprend à partir de ce rapport. Le rapport ne contient aucune donnée d’une personne possiblement vivante.
