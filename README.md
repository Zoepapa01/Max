# Tadagbé Business CRM

Prototype de CRM pour un cabinet de courtage en assurance au Bénin : annuaire des entreprises (Cotonou, Porto-Novo, extensible au Bénin), prospection commerciale, dossiers d'assurance, amorce de gestion des contrats, tableau de bord et administration.

- Prototype publié (accès privé) : https://claude.ai/artifact/BjDtn1HML2xwgTEWxZjvny
- Sources : `app/src/` (HTML/CSS + modules JS numérotés), assemblées par `node app/build.js` dans `app/dist/index.html`.
- Fond de carte : `app/public/benin-geo.json` (frontières Natural Earth, domaine public).
- Tests de bout en bout : `node app/tests/e2e.js <node_modules contenant leaflet, xlsx, jspdf, jspdf-autotable>` (Playwright, base simulée par `tests/mock-claude.js`).

## Module Tadagbé Policy Manager
Gestion technique des contrats, tarification, coassurance et génération de polices : voir [`policy-manager/README.md`](policy-manager/README.md).

## Données
Base partagée de l'artifact (collections `entreprises` publique ; `prospects`, `activites`, `dossiers`, `audit`, `meta` réservées aux commerciaux ; `config` modifiable par les administrateurs ; `sauvegardes` réservée aux administrateurs). Les règles d'accès sont appliquées par la base.

Aucune entreprise fictive n'est livrée : l'annuaire se remplit par import (OpenStreetMap via Overpass, Overture Maps, Excel/CSV d'annuaires) ou par saisie avec source obligatoire.
