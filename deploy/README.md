# Héberger le lecteur public

Le dossier de publication est produit par `node live/publish.mjs BASE DOSSIER_PUBLIC` depuis la base de collecte publique uniquement. Ne jamais utiliser un fichier familial. Contrôler les identifiants protégés et les sources avant transfert. La somme SHA-256 détecte une modification du fichier, elle ne garantit pas la provenance.

Exécuter `node deploy/stage.mjs DOSSIER_PUBLIC NOUVELLE_VERSION` hors de toute base privée. Le dossier cible doit être neuf et extérieur au dépôt. Transférer uniquement cette version, sans le dépôt, sans base de collecte et sans fichiers annexes. Le lecteur ne lance aucune collecte.

Sur un serveur Linux avec Node.js 24 ou ultérieur, installer dans un dossier de version sous /opt/lignees, exécuter `npm ci --ignore-scripts --no-audit --no-fund` puis vérifier `node deploy/public.mjs` en boucle locale. Le port 43874 doit être disponible. Contrôler /api/stats et /api/forest?masked=1. Aucune carte protégée ne doit sortir. Conserver les fichiers hors de la racine web et en lecture seule pour le service.

Le modèle lignees.service suppose /usr/bin/node et un lien /opt/lignees/current vers la version retenue. Il limite le service à 512 Mio et 30 % d’un cœur. Le fragment nginx.inc se place uniquement dans le serveur HTTPS dédié au domaine validé. Préserver les hôtes existants. Vérifier la configuration et le certificat avant mise en service. Garder la version précédente pour revenir en arrière en restaurant le lien et en redémarrant uniquement le service Lignées.

À chaque publication, contrôler les vues publiques et le flux de mise à jour. Une édition reste figée jusqu’à son remplacement. Le lecteur local de travail conserve son accès séparé sur le port 43873.

Le lecteur conserve au maximum 24 Mio de réponses communes en mémoire par édition, en clair et en gzip. La première lecture prépare la réponse. Les suivantes réutilisent les mêmes octets. Un changement vers la carte ou la chronologie exige la même révision, la même session du serveur et la même signature des cartes masquées pour réutiliser les événements. Les fiches individuelles, les mises à jour partielles et le flux en direct restent hors cache. Un redémarrage vide le cache. Ce mécanisme reste désactivé sur le serveur de collecte.

Pour publier depuis une sauvegarde pendant que la collecte progresse, utiliser `node live/publish.mjs SAUVEGARDE DOSSIER_PUBLIC BASE_ACTIVE`. Les fiches protégées et les identités en révision dans l’une ou l’autre base sont exclues. Seules les pistes encore en attente dans la base active entrent dans la campagne. Juste avant la diffusion, exécuter `node live/publish.mjs --check DOSSIER_PUBLIC BASE_ACTIVE` et vérifier séparément les empreintes des fichiers. Un refus impose de reconstruire le dossier dans un nouvel emplacement. Ne pas modifier le manifeste à la main. Le contrôle automatique des identifiants complète la revue des données personnelles et des droits de réutilisation.
