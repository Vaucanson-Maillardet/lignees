# Demander un retrait

Une personne, ou un proche d’une personne décédée, peut demander la correction, le masquage ou le retrait d’une fiche. Aucune justification de lien familial n’est demandée pour une personne possiblement vivante.

## Comment demander

- **Sans détail personnel** : ouvrir un ticket [« Demander un retrait »](https://github.com/Vaucanson-Maillardet/lignees/issues/new?template=retrait.yml) en donnant uniquement l’identifiant de la fiche. Ne pas écrire de nom, de date ni de motif dans le ticket, qui est public.
- **Avec des détails** : écrire aux responsables du projet à l’adresse de contact indiquée sur la page GitHub de l’organisation. La demande reste confidentielle.

## Traitement

1. Accusé de réception sous 7 jours.
2. Masquage immédiat sous cadenas pendant l’examen : la fiche perd nom, dates, lieux et photo dans l’édition suivante.
3. Décision sous 30 jours :
   - personne possiblement vivante : retrait ou cadenas accordé sans condition ;
   - personne décédée : correction si une source le justifie, masquage d’un fait sensible (maladie, condamnation, filiation hors mariage) sur demande d’un proche ;
   - erreur d’identité : la fiche est corrigée ou supprimée.
4. La décision est appliquée dans une pull request qui ne cite que l’identifiant de la fiche.

Les éditions déjà téléchargées ne peuvent pas être rappelées. Le retrait s’applique aux éditions suivantes et au dépôt.

Ces règles s’appuient sur le RGPD (droits d’opposition et d’effacement pour les personnes vivantes) et sur l’article 85 de la loi Informatique et Libertés pour les personnes décédées.
