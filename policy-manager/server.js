#!/usr/bin/env node
/* Point d'entrée : TPM_ENV=test (défaut, données fictives) ou TPM_ENV=production. */
const cfg = require("./src/config");
const { creerServeur } = require("./src/app");
const { MDP_DEMO } = require("./src/seed");
const { srv, info } = creerServeur();
srv.listen(cfg.PORT, cfg.HOST, () => {
  console.log(`Tadagbé Policy Manager — environnement ${cfg.ENV.toUpperCase()} — http://localhost:${cfg.PORT}`);
  console.log(`Base : ${cfg.DB_FILE}`);
  if (info.demo) console.log(`Données FICTIVES chargées. Comptes de test : admin, commercial, gestionnaire, technique, validateur, alpha — mot de passe « ${MDP_DEMO} ».`);
  if (info.motDePasseAdmin) console.log(`Compte initial « admin » créé. Mot de passe provisoire (à changer à la première connexion) : ${info.motDePasseAdmin}`);
});
