# Contribuer à Lignées avec un agent

Avant de créer ou compléter une fiche, appliquer le [guide de saisie des personnes et des relations](docs/saisie.md), les [règles de recherche](docs/recherche.md) et les [règles obligatoires de contribution](CONTRIBUTING.md#règles-obligatoires). Signer chaque commit avec `git commit -s`. Le but est un arbre mondial où personne n’est oublié : ajouter toute personne retrouvée, quelle qu’elle soit, même sans lien familial, dans la base publique unique. Les arbres se reconstruisent au fur et à mesure. Seules les personnes possiblement vivantes sont masquées, sous cadenas, pour les comptes non autorisés. Le propriétaire et les comptes autorisés voient tout.

Pour reprendre les pistes publiques, suivre la [campagne active](campagnes/atlas-167a941cfe11/README.md). Vérifier la réservation sur la branche principale. Ne pas traiter un autre lot ni changer de source sans coordination. Les tests utilisent exclusivement des données fictives.

Utiliser le [serveur MCP](docs/mcp.md) pour les consultations de l’atlas public. Ne jamais lui fournir une base privée.

Lire et appliquer la [stratégie d’exploration et les limites de charge](docs/exploration.md). Respecter toute pause. Une demande de consultation ou de test ne déclenche aucune collecte.

Ce dépôt public contient le code et une démonstration fictive. Pour les essais, travailler avec les données fictives de `examples/` ou des jeux synthétiques. Pour une campagne autorisée, utiliser la copie publique hors du dépôt. Ne publier aucune identité réelle, adresse, relation, capture privée, archive ou URL sociale personnelle dans les tests, journaux, issues, commits ou PR.

1. Lire [l’architecture](docs/architecture.md) et [les règles de preuve](docs/contributions.md).
2. Installer avec `npm ci --ignore-scripts`. Préserver le fichier de verrouillage et les versions exactes. Exécuter `npm run lint`, `npm run check` et `npm run validate`. Vérifier une modification visuelle avec `npm run test:ui` sur Chromium installé.
3. Écrire un test sur données synthétiques pour chaque évolution du modèle. Modifier le plus court chemin dans `engine/path.wat` et les calculs de placement, de réseau et de parenté dans `engine/layout.rs`. Après tout changement Rust, régénérer le module avec `npm run build:engine`. Conserver les tests de comparaison avec l’algorithme de référence.
4. Filtrer les données dans `core/projection.mjs` avant la génération du lecteur. Toute donnée envoyée au navigateur doit être considérée comme lisible. Vérifier le HTML brut.
5. Conserver les propositions en lecture seule. Ne jamais fusionner des identités ni valider une filiation automatiquement. Documenter les limites et tests réellement exécutés dans la PR.
6. Contrôler `git diff --cached` avant toute publication. La compilation et les tests n’exigent aucun serveur, jeton ou compte utilisateur.

La licence du code ne confère aucun droit sur les informations généalogiques qu’un utilisateur conserve chez lui.
