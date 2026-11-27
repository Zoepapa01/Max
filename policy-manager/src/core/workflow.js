/* Workflow de validation des dossiers.
   Principe : aucun statut n'est atteint sur la seule base d'un document généré ; chaque transition sensible vérifie
   des éléments saisis et justifiés (accords écrits, pouvoirs de signature, paiement ou dérogation, contrôle CIMA). */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.TPMWorkflow = factory(); })(typeof self !== "undefined" ? self : this, function () {
  const STATUTS = {
    brouillon: "Brouillon", informations_manquantes: "Informations manquantes", consultation: "Consultation des assureurs", offres_recues: "Offres reçues",
    negociation: "En négociation", placement_incomplet: "Placement incomplet", accords_obtenus: "Accords des assureurs obtenus", projet_police: "Projet de police",
    attente_signature: "En attente de signature", attente_paiement: "En attente de paiement ou de dérogation applicable", en_vigueur: "Contrat en vigueur",
    expire: "Contrat expiré", resilie: "Contrat résilié"
  };
  const TRANSITIONS = {
    brouillon: ["informations_manquantes", "consultation"],
    informations_manquantes: ["brouillon", "consultation"],
    consultation: ["offres_recues", "informations_manquantes"],
    offres_recues: ["negociation", "placement_incomplet", "accords_obtenus"],
    negociation: ["placement_incomplet", "accords_obtenus", "offres_recues"],
    placement_incomplet: ["negociation", "consultation", "accords_obtenus"],
    accords_obtenus: ["projet_police", "negociation"],
    projet_police: ["attente_signature", "negociation"],
    attente_signature: ["attente_paiement", "projet_police"],
    attente_paiement: ["en_vigueur", "attente_signature"],
    en_vigueur: ["expire", "resilie"], expire: [], resilie: []
  };
  // Transitions réservées aux validateurs (et administrateurs).
  const VALIDATION_REQUISE = new Set(["accords_obtenus", "attente_signature", "en_vigueur", "resilie"]);
  const VERROUILLES = new Set(["en_vigueur", "expire", "resilie"]);
  // Statuts dans lesquels les données techniques (biens, garanties, prime) peuvent encore être modifiées.
  const MODIFIABLES = new Set(["brouillon", "informations_manquantes", "consultation", "offres_recues", "negociation", "placement_incomplet"]);

  function informationsManquantes(ctx) {
    const d = ctx.dossier, m = [];
    if (!d.client_id) m.push("Client non sélectionné.");
    if (!ctx.sites || !ctx.sites.length) m.push("Aucun site assuré.");
    else if (!ctx.sites.some(s => (s.biens || []).length)) m.push("Aucun bien déclaré.");
    if (!ctx.garanties || !ctx.garanties.some(g => g.souscrite !== false)) m.push("Aucune garantie sélectionnée.");
    if (!d.date_effet || !d.date_echeance) m.push("Dates d'effet et d'échéance non renseignées.");
    if (d.date_effet && d.date_echeance && d.date_echeance <= d.date_effet) m.push("La date d'échéance doit suivre la date d'effet.");
    return m;
  }

  /* Retourne la liste des motifs bloquant le passage de ctx.dossier.statut vers `vers`. */
  function controles(ctx, vers) {
    const d = ctx.dossier, de = d.statut, b = [];
    if (!STATUTS[vers]) return ["Statut inconnu."];
    if (!(TRANSITIONS[de] || []).includes(vers)) return [`Transition non autorisée : « ${STATUTS[de]} » → « ${STATUTS[vers]} ».`];
    if (VALIDATION_REQUISE.has(vers) && !["administrateur", "validateur"].includes(ctx.role)) b.push("Cette étape doit être validée par un validateur ou un administrateur.");
    if (vers === "consultation") b.push(...informationsManquantes(ctx));
    if (["accords_obtenus", "projet_police", "attente_signature", "attente_paiement", "en_vigueur"].includes(vers)) {
      const co = ctx.coass;
      if (!co || !co.sections.some(s => s.lignes.length)) b.push("Aucun assureur n'est positionné.");
      else {
        if (!co.placement_complet) b.push("Le placement n'atteint pas exactement 100 % des sections à couverture intégrale avec des accords acceptés.");
        co.sections.forEach(s => { if (s.acceptations_sans_justificatif) b.push(`Section « ${s.libelle} » : accord écrit (justificatif et date de confirmation) manquant.`); if (s.en_attente) b.push(`Section « ${s.libelle} » : accord(s) encore en attente.`); });
        if (d.mode === "coassurance") co.sections.forEach(s => { if (s.lignes.filter(l => l.role === "aperiteur" && l.statut === "accepte").length !== 1) b.push(`Section « ${s.libelle} » : apériteur non désigné ou non accepté.`); });
      }
      if (ctx.calcul && ctx.calcul.alertes.some(a => a.startsWith("Prime négociée saisie mais non validée"))) b.push("La prime négociée doit être validée ou retirée.");
      if (d.prime_statut !== "acceptee") b.push("La prime doit être marquée comme acceptée par le ou les assureurs (et non une simple simulation interne).");
    }
    if (["attente_signature", "attente_paiement", "en_vigueur"].includes(vers)) {
      if (!ctx.documents || !ctx.documents.some(x => x.type === "projet_police")) b.push("Le projet de police n'a pas été généré.");
      if (ctx.clausesNonValidees && ctx.clausesNonValidees.length) b.push(`Garanties sans clause validée par l'assureur : ${ctx.clausesNonValidees.join(", ")}.`);
    }
    if (["attente_paiement", "en_vigueur"].includes(vers)) {
      const sig = ctx.signatures || [];
      if (!sig.some(s => s.partie === "souscripteur" && s.date)) b.push("Signature du souscripteur non enregistrée.");
      const cies = (ctx.coass ? ctx.coass.compagnies : []).filter(c => c.prime > 0 || c.engagement > 0);
      for (const c of cies) {
        const s = sig.find(x => x.partie === "compagnie" && x.compagnie_id === c.compagnie_id && x.date);
        const parAperiteur = sig.find(x => x.partie === "compagnie" && x.pour_compte_de && x.pour_compte_de.includes(c.compagnie_id) && x.date && x.mandat_verifie);
        if (!s && !parAperiteur) b.push(`Signature habilitée de ${c.compagnie} non enregistrée.`);
        else if (s && !s.pouvoir_verifie) b.push(`Le pouvoir de signature du signataire de ${c.compagnie} n'est pas justifié.`);
      }
    }
    if (vers === "en_vigueur") {
      const pa = ctx.paiement || {};
      if (pa.mode === "derogation") { if (!pa.justification || !pa.reference) b.push("Dérogation au paiement préalable : fondement juridique et référence de l'accord écrit requis."); }
      else if (!(+pa.montant > 0) || !pa.date || !pa.reference) b.push("Paiement de la prime non justifié (montant, date et référence requis).");
      else if (ctx.calcul && +pa.montant < ctx.calcul.prime_totale) b.push("Le paiement enregistré est inférieur à la prime totale : utiliser une dérogation justifiée ou compléter le paiement.");
      if (d.date_effet && ctx.today && d.date_effet > ctx.today) b.push(`La date d'effet (${d.date_effet}) n'est pas encore atteinte.`);
      const nonConf = (ctx.conformite || []).filter(c => !["conforme", "non_applicable"].includes(c.statut));
      if (nonConf.length) b.push(`Contrôle de conformité CIMA incomplet : ${nonConf.map(c => c.article).join(", ")}.`);
      if (!d.formalites_ok) b.push("Les formalités applicables et conditions de prise d'effet n'ont pas été confirmées.");
    }
    if (vers === "expire" && ctx.today && d.date_echeance && d.date_echeance >= ctx.today) b.push("La date d'échéance n'est pas dépassée.");
    if (vers === "resilie" && !ctx.motif) b.push("Le motif et la référence de la résiliation sont obligatoires.");
    return b;
  }
  return { STATUTS, TRANSITIONS, VALIDATION_REQUISE, VERROUILLES, MODIFIABLES, informationsManquantes, controles };
});
