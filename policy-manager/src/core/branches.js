/* Registre modulaire des branches d'assurance.
   Une branche décrit : catégories de biens proposées, garanties suggérées, formulaires spécifiques (PE)
   et méthode de tarification. Ajouter une branche = ajouter une entrée ici (ou dans les paramètres "branches_personnalisees"). */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.TPMBranches = factory(); })(typeof self !== "undefined" ? self : this, function () {
  const CATEGORIES_DAB = ["Bâtiments", "Machines et équipements", "Installations électriques et techniques", "Mobilier et matériel de bureau", "Marchandises et stocks", "Biens appartenant à des tiers", "Autres biens déclarés"];
  const BASES_EVALUATION = ["Valeur à neuf", "Valeur de reconstruction", "Valeur vénale", "Valeur d'usage (vétusté déduite)", "Prix de revient", "Valeur agréée", "Premier risque"];
  const BRANCHES = {
    DAB_PE: { libelle: "Dommages aux biens industriels et pertes d'exploitation", disponible: true, pe: true, sites: true, categories: CATEGORIES_DAB,
      garanties: ["INC", "EXP", "IMP", "FOU", "TEM", "INO", "DDE", "TDT", "VOL", "VAN", "BDM", "DEL", "DEB", "FSE", "PE"], tarification: "taux_capitaux" },
    INCENDIE: { libelle: "Incendie et dommages aux biens", disponible: false, pe: false, sites: true, categories: CATEGORIES_DAB, garanties: ["INC", "EXP", "FOU", "TEM", "DDE", "DEB"], tarification: "taux_capitaux" },
    MRI: { libelle: "Multirisque industrielle", disponible: false, pe: true, sites: true, categories: CATEGORIES_DAB, garanties: [], tarification: "taux_capitaux" },
    MRP: { libelle: "Multirisque professionnelle", disponible: false, pe: false, sites: true, categories: CATEGORIES_DAB, garanties: [], tarification: "taux_capitaux" },
    PE: { libelle: "Pertes d'exploitation", disponible: false, pe: true, sites: true, categories: [], garanties: ["PE"], tarification: "taux_capitaux" },
    BDM: { libelle: "Bris de machines", disponible: false, pe: false, sites: true, categories: ["Machines et équipements"], garanties: ["BDM", "DEL"], tarification: "taux_capitaux" },
    TRANSPORT: { libelle: "Transport de marchandises", disponible: false, pe: false, sites: false, categories: ["Marchandises transportées"], garanties: [], tarification: "taux_valeur_transportee" },
    RC_EXPL: { libelle: "Responsabilité civile exploitation", disponible: false, pe: false, sites: true, categories: [], garanties: [], tarification: "assiette_ca_ou_masse_salariale" },
    RC_PRO: { libelle: "Responsabilité civile professionnelle", disponible: false, pe: false, sites: false, categories: [], garanties: [], tarification: "assiette_ca" },
    FLOTTE: { libelle: "Flotte automobile", disponible: false, pe: false, sites: false, categories: ["Véhicules"], garanties: [], tarification: "par_vehicule" },
    TRC: { libelle: "Tous risques chantier", disponible: false, pe: false, sites: true, categories: ["Ouvrage", "Matériel de chantier"], garanties: [], tarification: "taux_valeur_ouvrage" }
  };
  /* Assiette de prime d'une garantie :
     DM = capitaux de dommages matériels des biens auxquels la garantie s'applique ;
     PE = capital pertes d'exploitation (jamais additionné aux capitaux DM) ;
     CARENCE = limite de la garantie carence des fournisseurs ; FORFAIT = capital saisi manuellement. */
  const ASSIETTES = { DM: "Capitaux dommages matériels", PE: "Capital pertes d'exploitation", CARENCE: "Limite carence fournisseurs", FORFAIT: "Capital forfaitaire saisi" };
  function liste(perso) { return { ...BRANCHES, ...(perso || {}) }; }
  return { BRANCHES, CATEGORIES_DAB, BASES_EVALUATION, ASSIETTES, liste };
});
