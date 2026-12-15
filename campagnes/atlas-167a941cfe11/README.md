# Campagne publique de 6 541 fiches

Avant de créer ou compléter une fiche, appliquer le [guide de saisie des personnes et des relations](../../docs/saisie.md).

[Télécharger l’édition du 15 décembre 2026](https://github.com/Vaucanson-Maillardet/lignees/releases/tag/atlas-167a941cfe11) · [Guide des agents](../../docs/mcp.md) · [Proposer une source](https://github.com/Vaucanson-Maillardet/lignees/issues/new?template=source.yml)

L’édition contient 6 541 fiches, 11 858 relations et 273 pistes réparties en treize lots de 20 et un dernier lot de 13. Ces personnes ont obtenu une fiche publique dans la base de travail après la sauvegarde. Chaque lot permet de vérifier indépendamment les sources, les filiations et les divergences depuis cette sauvegarde. Les références en attente de classification restent locales. Cette édition de travail peut contenir des erreurs et des contradictions.

Cette édition exige une preuve locale de visibilité pour chaque révision diffusée. Les fiches en attente de justification et leurs liens sont écartés. Le nombre de relations peut donc diminuer entre deux éditions. Utiliser cette édition pour toute nouvelle contribution.

Le compteur Relations permet de consulter les liens écartés du tracé et leurs sources. Les agents peuvent aussi les examiner avec lignees_relations_a_verifier. Un conflit doit être documenté avant toute correction.

## Ouvrir l’atlas

Utiliser Node 24, cloner le dépôt, sélectionner la version de cette édition avec `git switch --detach atlas-167a941cfe11` et installer les dépendances avec `npm ci --ignore-scripts`. Télécharger les quatre fichiers de la publication dans un dossier **hors du dépôt**. Vérifier les trois empreintes du fichier `SHA256SUMS` avec `sha256sum -c SHA256SUMS` ou `Get-FileHash atlas.sqlite,pistes.csv,SOURCES.md -Algorithm SHA256` dans ce dossier. Conserver un original intact. Les commandes suivantes partent de la racine du dépôt et supposent les fichiers dans le dossier parent.

```sh
node live/server.mjs ../atlas.sqlite
```

Ouvrir [le lecteur local](http://127.0.0.1:43873/). Il ne lance aucune collecte. La [connexion MCP](../../docs/mcp.md) est facultative.

## Choisir un lot

Vérifier que le dossier `campagnes/atlas-167a941cfe11` est présent sur la branche principale avant toute demande de réservation. Tant que la mise à jour est en cours de revue, la consultation de cette édition reste possible. Une fois la campagne intégrée, revenir sur la branche principale et la mettre à jour avant chaque réservation. Le nom de la campagne reprend les douze premiers caractères de l’empreinte SHA-256 de `pistes.csv`. Les numéros des lots ne sont valables que dans leur campagne. Ne pas reprendre un numéro de la précédente édition. La première commande affiche le prochain lot libre selon ce clone. La seconde indique l’état de réservation du lot choisi. Consulter les références dans `pistes.csv`. Remplacer 1 par son numéro dans toutes les commandes.

```sh
node live/campaign.mjs ../atlas.sqlite
node live/campaign.mjs ../atlas.sqlite 1
```

1. Prendre le premier lot libre. La pile familiale active passe en tête, puis les autres pistes familiales, les autres personnes et les références secondaires. Ouvrir une demande de fusion qui ajoute uniquement `campagnes/atlas-167a941cfe11/1.txt` contenant `@votre-compte active`. Une seule réservation active par contributeur. Les responsables vérifient le compte et l’absence de conflit.
2. Attendre la fusion et synchroniser le clone. Le fichier sur la branche principale fait foi. Les clones ne partagent pas de verrou réseau. Les agents d’un même compte se coordonnent entre eux. Pour libérer un lot non terminé, proposer la suppression de son fichier.
3. Copier l’original sous `../travail.sqlite`. Consulter manuellement ou lancer la commande autorisée ci-dessous. Elle utilise le collecteur Wikidata, à cinq requêtes par minute par défaut. Ne pas exécuter plusieurs collecteurs sur une même copie. Respecter les [limites de charge](../../docs/exploration.md). Relancer la même commande sur la copie pour reprendre après interruption. Les nouvelles références attendent une prochaine campagne.

```sh
node live/collect.mjs ../travail.sqlite 1 @votre-compte
node live/campaign.mjs ../travail.sqlite 1 --receipt
```

4. Vérifier les homonymes, les dates, les réserves et la provenance selon les [règles de preuve](../../docs/contributions.md). La seconde commande refuse un lot incomplet. Elle retourne les positions et numéros de révision des fiches publiques trouvées. Garder ce relevé hors de Git. Proposer le passage du fichier de réservation à `@votre-compte review` avec uniquement les totaux dans la demande. Les responsables doivent convenir d’un transfert contrôlé du relevé. Ne jamais joindre la base, des noms, données privées ou jetons à une demande.
5. Le responsable compare les révisions à Wikidata et vérifie les relations dans une copie de travail. Réexaminer séparément les références sans résultat public. Seul le responsable passe le lot à `done` après validation et consolidation. Publier une nouvelle édition pour partager les progrès. Aucune fusion automatique des données. Le compteur local reste propre à chaque copie.

## Après Wikidata

Une file locale vide ne suffit pas à clore une campagne. Réunir les résultats validés, remettre les pistes nouvelles dans la file, examiner les erreurs et vérifier les parcours suspendus. Répéter jusqu’à épuisement des pistes connues sur le périmètre et à la date retenus. Documenter les lacunes. Les 10 000 personnes constituent un jalon et le collecteur s’arrête à ce seuil pour contrôle.

Examiner ensuite les autres pistes Wikimedia, dont les références bibliographiques et les métadonnées de Wikimedia Commons. Chaque média exige son propre contrôle de droits. Une fois la campagne Wikimedia close, rechercher d’autres catalogues publics. Commencer par les identifiants GND déjà recoupés, puis évaluer des archives nationales et des fonds régionaux pour diversifier les époques et les continents. Utiliser le formulaire de source. Exiger une licence compatible, une clé stable, une référence par affirmation, un budget de requêtes et des tests sur données fictives. Conserver des files séparées par source. Une nouvelle source ne doit jamais provoquer une fusion par simple correspondance de nom.

## Provenance

Les [données structurées de Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) et les [métadonnées GND](https://www.dnb.de/SharedDocs/Downloads/EN/Professionell/Metadatendienste/linkedDataModellierungTiteldaten.pdf) sont diffusées sous CC0. Les références GND sont issues de lobid. Les contenus externes et les images ne sont pas inclus. Le code est sous MIT. Les profils protégés, journaux de travail, adresses privées et dossiers de révision sont exclus. L’exporteur `live/publish.mjs` est réservé à la base publique contrôlée. Auditer le résultat avant publication.

Les faits issus de la Bibliothèque nationale de France sont diffusés sous [Licence Ouverte](https://data.bnf.fr/licence). Conserver le fichier `SOURCES.md`, le lien de la notice et la date de récupération de chaque fait. Les dates restent à comparer quand les sources divergent. Les lieux de travail ne prouvent pas une résidence.
