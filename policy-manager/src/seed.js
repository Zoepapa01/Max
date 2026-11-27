/* Données de référence (liste de contrôle CIMA) et, en environnement de TEST uniquement, données FICTIVES clairement identifiées. */
const crypto = require("crypto");
const db = require("./db"), S = require("./services"), cfg = require("./config");
const { hashPassword } = require("./securite");

const CIMA = [
  ["Art. 4", "Coassurance", "Vérifier, sur le texte en vigueur, les règles applicables à la coassurance (apérition, quotes-parts, mentions au contrat)."],
  ["Art. 7", "Preuve du contrat et avenants", "Vérifier la constatation écrite du contrat et des avenants et leur signature par les parties habilitées."],
  ["Art. 8", "Mentions obligatoires du contrat", "Vérifier la présence de toutes les mentions exigées par le texte en vigueur."],
  ["Art. 13", "Paiement de la prime", "Vérifier les conditions de prise d'effet liées au paiement de la prime et les exceptions éventuellement applicables."],
  ["Art. 13-2", "Coassurance à quittance unique", "Vérifier les conditions de la quittance unique en coassurance (émission, encaissement, apériteur)."],
  ["Art. 501", "Habilitation des intermédiaires", "Vérifier l'habilitation du courtier et des personnes qui interviennent sur le dossier."],
  ["Art. 540", "Mentions professionnelles obligatoires du courtier", "Vérifier les mentions professionnelles du courtier sur les documents émis."],
  ["Art. 548", "Bordereau des primes et commissions", "Vérifier l'établissement et la transmission des bordereaux de primes et de commissions."]
];

function reference() {
  if (!db.one("SELECT 1 FROM controles_cima LIMIT 1"))
    for (const [a, t, p] of CIMA) db.run("INSERT INTO controles_cima(article, theme, point_de_controle, version, source, verification_juridique) VALUES (?,?,?,?,?,?)", a, t, p, "v0.1 — liste à valider juridiquement", "Code des assurances CIMA — https://cima-afrique.org/ (texte consolidé et modifications à vérifier, ainsi que les règles nationales du Bénin)", "à vérifier avant utilisation commerciale");
}

function premierAdmin() {
  if (db.one("SELECT 1 FROM utilisateurs LIMIT 1")) return null;
  const pw = cfg.ADMIN_PASSWORD || crypto.randomBytes(9).toString("base64url") + "A1";
  db.run("INSERT INTO utilisateurs(login, nom, role, mot_de_passe, doit_changer) VALUES (?,?,?,?,1)", "admin", "Administrateur", "administrateur", hashPassword(pw));
  return pw;
}

const MDP_DEMO = "Demo-Tadagbe-2026";
function demo() {
  if (cfg.ENV !== "test") throw new Error("Les données fictives ne peuvent être chargées qu'en environnement de test.");
  if (db.one("SELECT 1 FROM utilisateurs LIMIT 1")) return false;
  const sys = { id: null, login: "seed", nom: "Initialisation" };
  const cie = (nom, extra) => S.enregistrerCompagnie(sys, null, { raison_sociale: nom, fictif: true, adresse: "Adresse fictive — Cotonou", ...extra }).id;
  const alpha = cie("ALPHA ASSURANCES IARD (FICTIF)", { agrement_numero: "AGR-FICTIF-001", agrement_justificatif: "Copie d'agrément FICTIVE pour test", branches: ["DAB_PE"], branches_justificatif: "Justificatif fictif", conditions_generales: "CG Dommages FICTIVES — réf. ALPHA-CG-DAB-TEST", signataires: [{ nom: "Directeur Technique Fictif Alpha", qualite: "Directeur technique", justificatif: "Délégation de pouvoir FICTIVE n° DP-A-01" }], commissions: [{ branche: "DAB_PE", taux: 15, source: "Convention FICTIVE" }], contacts: [{ nom: "Souscripteur Fictif Alpha", fonction: "Responsable souscription", email: "souscription@alpha.invalid" }] });
  const beta = cie("BETA ASSURANCES (FICTIF)", { agrement_numero: "AGR-FICTIF-002", agrement_justificatif: "Copie d'agrément FICTIVE pour test", conditions_generales: "CG FICTIVES BETA", signataires: [{ nom: "Directeur Général Fictif Beta", qualite: "Directeur général", justificatif: "Statuts FICTIFS" }] });
  const gamma = cie("GAMMA ASSURANCES (FICTIF)", { agrement_numero: "AGR-FICTIF-003" /* agrément non justifié : volontaire pour le test */ });
  const users = [["admin", "Administrateur Démo", "administrateur"], ["commercial", "Commercial Démo", "commercial"], ["gestionnaire", "Gestionnaire Démo", "gestionnaire"], ["technique", "Responsable technique Démo", "technique"], ["validateur", "Validateur Démo", "validateur"], ["alpha", "Partenaire Alpha (fictif)", "partenaire", alpha]];
  const h = hashPassword(MDP_DEMO);
  for (const [l, n, r, c] of users) db.run("INSERT INTO utilisateurs(login, nom, role, compagnie_id, mot_de_passe) VALUES (?,?,?,?,?)", l, n, r, c || null, h);
  const tech = db.one("SELECT * FROM utilisateurs WHERE login='technique'"), val = db.one("SELECT * FROM utilisateurs WHERE login='validateur'");
  S.setParametre(tech, "tarification", { taux_taxe: 10, taxe_base: "prime_nette_accessoires", frais_police: 10000, taux_commission: 15, frais_aperition_pct: 5, methode_prorata: "prorata_temporis", libelle_taxe: "Taxe — TAUX FICTIF DE TEST (à remplacer par le taux légal vérifié)" }, "Valeurs FICTIVES de test — aucune valeur officielle");
  const F = "TEXTE FICTIF DE DÉMONSTRATION — à remplacer par la clause validée de l'assureur.";
  const gar = [["INC", "Incendie", "DM"], ["EXP", "Explosion", "DM"], ["IMP", "Implosion", "DM"], ["FOU", "Foudre", "DM"], ["TEM", "Tempête", "DM"], ["INO", "Inondation", "DM"], ["DDE", "Dégâts des eaux", "DM"], ["TDT", "Tremblement de terre", "DM"], ["VOL", "Vol", "DM"], ["VAN", "Vandalisme", "DM"], ["BDM", "Bris de machines", "DM"], ["DEL", "Dommages électriques", "DM"], ["DEB", "Frais de déblaiement", "FORFAIT"], ["FSE", "Frais supplémentaires", "FORFAIT"], ["PE", "Pertes d'exploitation", "PE"], ["CARENCE", "Carence des fournisseurs", "CARENCE"]];
  for (const [code, intitule, assiette] of gar) {
    const g = S.enregistrerGarantie(tech, null, { code, intitule, assiette, branche: "DAB_PE", compagnie_id: alpha, definition: F, objet: F, evenements: F, exclusions: F, prevention: F, indemnisation: F, territorialite: "Bénin (FICTIF)", fictif: true });
    if (!["CARENCE", "VAN"].includes(code)) S.validerGarantie(val, g.id, { source_document: "CG ALPHA FICTIVES — réf. TEST" });
  }
  // Grille tarifaire FICTIVE (simulation interne).
  for (const [code, taux, unite, pmin] of [["INC", 1.2, "pm", 50000], ["EXP", 0.2, "pm", null], ["FOU", 0.1, "pm", null], ["TEM", 0.3, "pm", null], ["DDE", 0.25, "pm", null], ["VOL", 0.5, "pm", 25000], ["BDM", 2.5, "pm", 30000], ["DEL", 0.8, "pm", null], ["PE", 0.9, "pm", 40000]])
    S.enregistrerTarif(tech, { compagnie_id: alpha, branche: "DAB_PE", garantie_code: code, taux, taux_unite: unite, prime_minimale: pmin, nature: "simulation", fictif: true });
  const com = db.one("SELECT * FROM utilisateurs WHERE login='commercial'");
  const cl = S.enregistrerClient(com, null, { raison_sociale: "SOCIÉTÉ FICTIVE DE TRANSFORMATION AGRICOLE SA (FICTIF)", forme_juridique: "SA", rccm: "RB/COT/00 B 0000 (FICTIF)", ifu: "0000000000000", adresse: "Zone industrielle fictive", ville: "Cotonou", representant: "Représentant Fictif", representant_qualite: "Directeur général", telephone: "+229 00 00 00 00", email: "contact@exemple.invalid", activite_principale: "Transformation de produits agricoles", activites_secondaires: "Stockage, négoce", chiffre_affaires: 2500000000, effectif: 120, fictif: true, parties: { assure: "", beneficiaire: "", assures_supplementaires: "" }, sinistres: [{ date: "2024-03-10", nature: "Dégâts des eaux (fictif)", montant: 3500000, assureur: "Fictif" }], contrats_existants: [{ branche: "Incendie", assureur: "Assureur fictif", police: "POL-FICTIVE-1", echeance: "2026-12-31", prime: 1800000 }] });
  return { alpha, beta, gamma, client: cl.id };
}
module.exports = { reference, premierAdmin, demo, MDP_DEMO };
