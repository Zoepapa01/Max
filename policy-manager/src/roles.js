/* Rôles et matrice des droits. Le partenaire assureur n'accède qu'aux dossiers où sa compagnie est positionnée. */
const ROLES = {
  administrateur: "Administrateur", commercial: "Commercial", gestionnaire: "Gestionnaire de contrats",
  technique: "Responsable technique", validateur: "Validateur", partenaire: "Partenaire assureur (accès limité)"
};
const A = "administrateur", CO = "commercial", G = "gestionnaire", T = "technique", V = "validateur", P = "partenaire";
const DROITS = {
  "clients.lire": [A, CO, G, T, V], "clients.ecrire": [A, CO, G],
  "dossiers.lire": [A, CO, G, T, V, P], "dossiers.ecrire": [A, CO, G, T],
  "placement.ecrire": [A, G, T], "placement.repondre": [P],
  "prime.negocier": [A, G, T], "prime.valider": [A, V], "prime.accepter": [A, G, T, V],
  "workflow.avancer": [A, CO, G, T, V], "signatures.ecrire": [A, G, V], "paiement.ecrire": [A, G, V],
  "conformite.ecrire": [A, V], "documents.generer": [A, CO, G, T, V], "documents.lire": [A, CO, G, T, V, P],
  "commissions.voir": [A, CO, G, T, V],
  "compagnies.lire": [A, CO, G, T, V], "compagnies.ecrire": [A, G, T],
  "garanties.lire": [A, CO, G, T, V], "garanties.ecrire": [A, T], "garanties.valider": [A, V],
  "parametres.ecrire": [A, T], "tarifs.ecrire": [A, T],
  "utilisateurs.gerer": [A], "audit.voir": [A, V], "sauvegardes.gerer": [A]
};
const peut = (role, droit) => (DROITS[droit] || []).includes(role);
module.exports = { ROLES, DROITS, peut };
