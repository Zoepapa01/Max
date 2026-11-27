# Tadagbé Policy Manager — prototype V1

Module de gestion technique des contrats d'assurance du futur cabinet de courtage **Tadagbé** (Bénin) : clients, sites et biens assurés, pertes d'exploitation, garanties et clauses, tarification indicative, coassurance, génération de polices, workflow de validation, avenants et renouvellements, contrôle de conformité CIMA.

Application entièrement en français, montants en **FCFA (XOF)**, installable comme **PWA** (Windows, iPhone/iPad, tablettes Android/Huawei via le navigateur).

> Tadagbé est un **intermédiaire (courtier)**, pas une compagnie d'assurance. Le logiciel n'invente ni clause validée, ni tarif officiel, ni agrément : tout ce qui n'est pas justifié reste au stade de projet ou de simulation.

## Version en ligne (sans installation)

Une démonstration complète tourne directement dans le navigateur, sous forme d'artifact privé claude.ai : https://claude.ai/artifact/Rh7jBCTvrCRj9ooYNDE2Hm

- Le même code métier (`src/`) s'exécute dans la page : SQLite via sql.js, PDF via pdfkit. La base est enregistrée automatiquement dans le stockage de l'artifact.
- Données fictives et comptes de démonstration affichés sur l'écran de connexion.
- C'est une version de démonstration : connexion simplifiée, champs non chiffrés, un seul utilisateur à la fois conseillé (la dernière sauvegarde l'emporte). La production doit utiliser le serveur ci-dessous.
- Construction : `node artifact/build.js` → `artifact/dist/policy-manager.html` ; test : `node tests/artifact-e2e.js <dossier contenant sql.js et pdfkit extraits>`.

## Installation

Prérequis : **Node.js 22.13 ou plus récent** (ou Node 24 LTS). Aucune base de données à installer : SQLite est intégré à Node.js.

```bash
cd policy-manager
npm install          # installe la seule dépendance (pdfkit)
npm start            # environnement de TEST, avec données fictives
```

Ouvrir http://localhost:8080. Comptes de test (environnement de test uniquement), mot de passe `Demo-Tadagbe-2026` :
`admin`, `commercial`, `gestionnaire`, `technique`, `validateur`, `alpha` (partenaire assureur fictif).

Sous **Windows** : installer Node.js depuis nodejs.org (version LTS), puis exécuter les mêmes commandes dans PowerShell. Pour un usage en réseau local, les tablettes et téléphones ouvrent `http://<adresse-du-poste>:8080`. L'installation PWA (« Ajouter à l'écran d'accueil ») exige **HTTPS** hors `localhost` : voir *Déploiement*.

### Environnements test / production

| Variable | Rôle |
|---|---|
| `TPM_ENV` | `test` (défaut) ou `production`. Bases **séparées** ; une base de test ne peut pas être ouverte en production et inversement. Les données fictives ne sont chargées qu'en test. |
| `TPM_DATA_DIR` | Dossier des données (base, clé de chiffrement locale, sauvegardes). Défaut : `./data`. |
| `TPM_DATA_KEY` | Clé AES-256 (32 octets en base64) pour chiffrer les champs sensibles (IFU, RCCM, téléphone, e-mail). À défaut, une clé est générée dans le dossier des données : **à sauvegarder hors du serveur**. Générer : `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `TPM_ADMIN_PASSWORD` | Mot de passe provisoire du compte `admin` créé au premier démarrage en production (sinon un mot de passe aléatoire est affiché dans la console). Il doit être changé à la première connexion. |
| `TPM_SECURE_COOKIE=1` | Cookie de session réservé à HTTPS (obligatoire en production). |
| `PORT`, `HOST` | Port d'écoute (8080) et interface. |

Production : `TPM_ENV=production TPM_SECURE_COOKIE=1 TPM_DATA_KEY=... npm start` (sous Windows : `$env:TPM_ENV="production"` …).

## Tests

```bash
npm test                    # 27 tests : calculs, coassurance, workflow, API, droits, PDF, persistance
node tests/ui-e2e.js out/   # parcours complet dans un navigateur (Playwright + Chromium requis), captures dans out/
```
La vérification du texte des PDF utilise `pdftotext` (poppler) s'il est installé.

## Architecture

```
server.js                 point d'entrée
src/core/                 logique pure, partagée serveur + navigateur
  branches.js             registre modulaire des branches (ajouter une branche = une entrée)
  calcul.js               tarification, capital PE, prorata, répartitions exactes au franc
  coassurance.js          sections, quotes-parts, engagements, commissions, frais d'apérition, reversements
  workflow.js             13 statuts, transitions et contrôles bloquants
  format.js               FCFA, %, ‰, dates
src/db.js                 schéma relationnel SQLite (clients, compagnies, garanties versionnées, tarifs versionnés,
                          paramètres versionnés, dossiers, sites, biens, garanties du dossier, sections, placements,
                          reversements, documents versionnés, historique, contrôles CIMA, audit, utilisateurs, sessions)
src/services.js           règles métier (verrouillage, avenants, séparation des tâches, justificatifs obligatoires)
src/documents/            contenu des documents → rendu PDF A4 (pdfkit) et HTML (aperçu, Word .doc)
src/app.js                serveur HTTP, authentification, CSRF, droits, API REST
public/                   PWA (interface, manifeste, service worker, icônes)
tests/                    tests unitaires, API et navigateur
```

**Intégration Tadagbé Business CRM** : `POST /api/integration/crm/entreprises` accepte une fiche (ou un tableau) de la collection `entreprises` du CRM (mêmes noms de champs : `raisonSociale`, `rccm`, `ifu`, `ville`, `responsable`, `activite`, `chiffreAffaires`…). La réimportation met à jour sans doublon (clé `crm_id`). Également disponible dans l'interface (Clients → Importer depuis le CRM).

**Atlas Risques Bénin** : non requis. Une connexion future s'ajoutera comme un service optionnel alimentant les sites (coordonnées GPS déjà stockées) sans dépendance du module.

## Fonctionnalités réellement testées (automatiquement)

Vérifiées par `npm test` et `tests/ui-e2e.js` avec des données **fictives** :

1. **Client** : création, modification, import CRM sans doublon, chiffrement de l'IFU/RCCM en base (vérifié sur la base brute), parties (assuré, bénéficiaire), sinistres et contrats existants.
2. **Sites multiples** : ajout de 2 sites avec GPS (validation des coordonnées), suppression.
3. **Biens et capitaux** : catégories standard et libres, garanties par bien ; totaux par site, catégorie et contrat ; capitaux DM et base PE séparés (engagement total = DM + PE, jamais de double comptage).
4. **Garanties** : sélection depuis la bibliothèque, retrait, contrôle des bornes (réduction ≤ 100 %).
5. **Franchises et limites** : par garantie et par bien, reprises dans le PDF.
6. **Prime indicative** : taux ‰ et %, surcharge de taux par site, majoration, réduction, prime minimale, prime par bien/garantie, par site, nette, taxes, accessoires, TTC, commission — valeurs calculées à la main et comparées au franc près ; prime négociée appliquée uniquement après validation par une autre personne ; distinction simulation interne / prime acceptée (référence écrite obligatoire).
7. **Coassurance** : apériteur + coassureurs, quotes-parts proposées/acceptées, acceptation refusée sans justificatif et date, placement incomplet / en attente / refus / surplacement signalés, contrôle des 100 %, répartition différente par site et par garantie, engagement, prime, commission, frais d'apérition, taxes, accessoires, montant à reverser, reversements et solde, quittance unique.
8. **Projet de police PDF** : 24 rubriques, couverture, sommaire paginé, en-têtes, pieds de page, tableaux, filigrane « PROJET — NON CONTRACTUEL », absence des commissions, agrément non justifié signalé, clauses validées reprises ; export Word ; aperçu avant téléchargement ; versions conservées avec empreinte SHA-256 ; fiche interne (avec commissions) interdite au partenaire ; police définitive impossible avant mise en vigueur, puis générée sans filigrane.
9. **Enregistrer et rouvrir** : arrêt et redémarrage du serveur, dossier, calculs, coassurance et documents identiques.
10. **Workflow** : transitions interdites refusées ; étapes réservées aux validateurs ; blocages réels (accords écrits, prime acceptée, projet généré, clauses non validées, signatures avec pouvoir vérifié ou mandat de l'apériteur, paiement ≥ prime TTC ou dérogation par un validateur, date d'effet, formalités, 8 contrôles CIMA justifiés) ; verrouillage de la police définitive (modification silencieuse refusée) ; avenant avec reprise des données et prorata ; renouvellement ; alerte d'échéance au seuil de 60 jours.

Également testés : authentification (mot de passe erroné, session absente, CSRF), changement de mot de passe obligatoire, politique de mot de passe, droits par rôle (commercial, gestionnaire, technique, validateur, partenaire limité à sa compagnie), versionnement des paramètres (les dossiers existants gardent leur version), versionnement des clauses (une clause validée n'est jamais modifiée en place ; l'auteur ne peut pas valider), journal d'audit, sauvegarde, affichage iPhone et tablette sans débordement, manifeste PWA, absence d'erreur JavaScript.

## Limites connues de la V1 (à traiter ensuite)

- Seule la branche **Dommages aux biens industriels et pertes d'exploitation** est active ; les autres branches sont déclarées dans le registre et s'activeront avec leurs formulaires et méthodes.
- Documents générés : projet de police, police définitive, tableau de coassurance, fiche interne. Restent à faire : demande de cotation, proposition, comparatif, note de couverture, attestation, décompte, avis d'échéance, bordereaux de commissions et de reversement.
- Les justificatifs sont des **références** (n° de courrier, de délégation…) ; le stockage des pièces scannées est à ajouter.
- Les modèles de document sont paramétrables (textes par défaut, mentions du courtier, pied de page) mais leur mise en page n'est pas encore éditable dans l'interface.
- La liste de contrôle CIMA est **indicative et à valider juridiquement** (version v0.1) : le contenu exact des articles et les règles nationales doivent être vérifiés sur https://cima-afrique.org/ avant toute utilisation commerciale.
- Pas de double authentification ni d'export PDF signé électroniquement à ce stade.

## Déploiement

Le serveur Node.js doit être hébergé sur une machine accessible en **HTTPS** :

- **Docker** (VPS, serveur au bureau) : `docker build -t tadagbe-pm . && docker run -d -p 8080:8080 -v tpm-data:/data -e TPM_DATA_KEY=... -e TPM_ADMIN_PASSWORD=... tadagbe-pm`, derrière un proxy HTTPS (Caddy, Nginx + Let's Encrypt).
- **Hébergeur PaaS** (Render, Railway, Fly.io…) : service Node avec **disque persistant** monté sur `TPM_DATA_DIR`.
- **Poste Windows au cabinet** : service Windows (par ex. NSSM) + accès distant via un tunnel HTTPS d'entreprise.

Prévoir une sauvegarde quotidienne du dossier `TPM_DATA_DIR/sauvegardes` et de la clé de chiffrement hors du serveur, ainsi qu'une instance `TPM_ENV=test` distincte pour les essais.
