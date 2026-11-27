/* Construction du contenu des documents sous forme de blocs neutres, rendus ensuite en PDF (pdfkit) ou en HTML/Word.
   Règles :
   - aucune clause n'est rédigée par le logiciel : seules les clauses de la bibliothèque sont reprises, avec leur statut ;
   - un texte manquant apparaît comme « [À compléter …] » ;
   - les commissions du courtier n'apparaissent jamais dans les documents destinés au client ou aux assureurs (sauf fiche interne). */
const F = require("../core/format");
const AC = "[À compléter à partir des conditions validées par l'assureur]";
const v = (x, def) => (x === null || x === undefined || String(x).trim() === "") ? (def ?? AC) : String(x);

const TYPES = {
  projet_police: "Projet de police", police_definitive: "Police d'assurance", tableau_coassurance: "Tableau de coassurance",
  fiche_interne: "Fiche de synthèse interne", decompte_prime: "Décompte de prime"
};

function parties(dc, compagnies) {
  const cl = dc.client || {}; const p = cl.parties || {};
  const assureurs = dc.coassurance.compagnies.length ? dc.coassurance.compagnies : dc.placements.filter(x => x.statut !== "refuse").map(x => ({ compagnie_id: x.compagnie_id, compagnie: x.compagnie_nom, roles: [x.role] }));
  return { cl, p, assureurs: assureurs.map(a => ({ ...a, fiche: compagnies[a.compagnie_id] || {} })) };
}
const roleLib = r => ({ aperiteur: "Apériteur", coassureur: "Coassureur", unique: "Assureur" }[r] || r);

function enTete(dc, titre, definitif, courtier) {
  return { titre, numero: dc.numero, definitif, filigrane: definitif ? null : "PROJET — NON CONTRACTUEL", pied: courtier.mention, fictif: !!dc.fictif };
}

function police(dc, ctx) {
  const { courtier, compagnies, modele, definitif } = ctx; const t = (modele && modele.textes) || {};
  const { cl, p, assureurs } = parties(dc, compagnies); const ca = dc.calcul; const B = [];
  const chef = assureurs.find(a => (a.roles || []).includes("aperiteur")) || assureurs.find(a => (a.roles || []).includes("unique")) || assureurs[0];
  const titre = definitif ? "POLICE D'ASSURANCE" : "PROJET DE POLICE D'ASSURANCE";
  // 1. Couverture
  B.push({ t: "couverture", titre, sous_titre: dc.branche_libelle, lignes: [
    ["Contrat n°", dc.numero + (dc.nature === "avenant" ? " (avenant)" : "")], ["Souscripteur", v(cl.raison_sociale, "[Client non sélectionné]")],
    ["Période", `du ${F.date(dc.date_effet)} au ${F.date(dc.date_echeance)}`],
    ["Assureur(s)", assureurs.length ? assureurs.map(a => `${a.compagnie} (${(a.roles || []).map(roleLib).join(", ")})`).join(" ; ") : "[Placement non réalisé]"],
    ["Courtier", courtier.raison_sociale]],
    mentions: [courtier.mention, definitif ? "" : "Document de travail établi par le courtier. Il n'engage aucun assureur tant qu'il n'a pas été accepté et signé par les parties habilitées.", dc.fictif ? "DONNÉES FICTIVES DE TEST — SANS VALEUR" : ""].filter(Boolean) });
  B.push({ t: "sommaire" });
  const H = (n, x) => B.push({ t: "h", n, texte: x });
  H(2, "Numéro et référence du contrat");
  B.push({ t: "kv", rows: [["Numéro de contrat", dc.numero], ["Nature", { affaire_nouvelle: "Affaire nouvelle", avenant: "Avenant", renouvellement: "Renouvellement" }[dc.nature] || dc.nature], ["Branche", dc.branche_libelle], ["Référence de l'apériteur / assureur", v(dc.reference_assureur, "[Référence attribuée par l'assureur — à compléter]")], ["Statut", definitif ? "Contrat en vigueur" : `Projet — ${dc.statut_libelle}`]].concat(dc.nature === "avenant" ? [["Motif de l'avenant", v(dc.avenant_motif)], ["Effet de l'avenant", F.date(dc.avenant_effet)]] : []) });
  H(3, "Identification des parties");
  B.push({ t: "h2", texte: "Souscripteur" });
  B.push({ t: "kv", rows: [["Raison sociale", v(cl.raison_sociale, "—")], ["Forme juridique", v(cl.forme_juridique, "—")], ["RCCM", v(cl.rccm, "—")], ["IFU", v(cl.ifu, "—")], ["Siège social", [cl.adresse, cl.ville].filter(Boolean).join(", ") || "—"], ["Représentant légal", [cl.representant, cl.representant_qualite].filter(Boolean).join(", ") || "—"], ["Coordonnées", [cl.telephone, cl.email].filter(Boolean).join(" — ") || "—"]] });
  B.push({ t: "kv", rows: [["Assuré", v(p.assure, cl.raison_sociale || "—")], ["Bénéficiaire", v(p.beneficiaire, "Assuré ou ayants droit, sauf stipulation contraire")], ["Assurés additionnels", v(p.assures_supplementaires, "Néant")]] });
  B.push({ t: "h2", texte: "Assureur(s)" });
  if (assureurs.length) B.push({ t: "table", cols: [["Compagnie", 34], ["Rôle", 14], ["Adresse", 30], ["N° d'agrément", 22]], rows: assureurs.map(a => [a.compagnie, (a.roles || []).map(roleLib).join(", "), v(a.fiche.adresse, "—"), a.fiche.agrement_justifie ? a.fiche.agrement_numero : "[Agrément non justifié dans l'annuaire]"]) });
  else B.push({ t: "p", texte: "[Placement non réalisé]" });
  B.push({ t: "h2", texte: "Intermédiaire" });
  B.push({ t: "kv", rows: [["Courtier", courtier.raison_sociale], ["Adresse", courtier.adresse], ["Agrément / habilitation", courtier.agrement], ["RCCM / IFU", `${courtier.rccm} / ${courtier.ifu}`], ["Garantie financière", courtier.garantie_financiere], ["Assurance RC professionnelle", courtier.rc_professionnelle]] });
  B.push({ t: "note", texte: courtier.mention });
  H(4, "Objet de l'assurance");
  B.push({ t: "p", texte: v(dc.objet, "[Objet de l'assurance à préciser selon les conditions de l'assureur]") });
  B.push({ t: "kv", rows: [["Branche", dc.branche_libelle], ["Nombre de sites", String(dc.sites.length)], ["Capitaux dommages matériels", F.fcfa(ca.totaux.dm_total)], ["Capital pertes d'exploitation", F.fcfa(ca.totaux.pe_capital)]] });
  H(5, "Activités déclarées");
  B.push({ t: "kv", rows: [["Activité principale", v(cl.activite_principale, "—")], ["Activités secondaires", v(cl.activites_secondaires, "Néant")]].concat(dc.sites.map(s => [`Activité du site « ${s.nom} »`, v(s.activite, "—")])) });
  H(6, "Sites assurés");
  B.push({ t: "table", cols: [["Site", 20], ["Adresse", 26], ["GPS", 16], ["Construction", 22], ["Capitaux DM", 16, "r"]], rows: dc.sites.map(s => [s.nom, [s.adresse, s.ville].filter(Boolean).join(", "), s.gps_lat != null ? `${s.gps_lat}, ${s.gps_lon}` : "—", [s.batiment, s.materiaux, s.annee_construction, s.surface ? F.nombre(s.surface) + " m²" : ""].filter(Boolean).join(" — ") || "—", F.fcfa(ca.totaux.dm_par_site[s.id])]) });
  H(7, "Durée et date d'effet");
  B.push({ t: "kv", rows: [["Date d'effet", F.date(dc.date_effet)], ["Date d'échéance", F.date(dc.date_echeance)], ["Tacite reconduction", dc.tacite_reconduction ? "Oui" : "Non"], ["Conditions de prise d'effet", "Sous réserve de la signature des parties habilitées et du paiement de la prime, ou des exceptions légales applicables."]] });
  H(8, "Biens et capitaux assurés");
  for (const s of dc.sites) {
    B.push({ t: "h2", texte: `Site : ${s.nom}` });
    B.push({ t: "table", cols: [["Catégorie", 20], ["Description", 26], ["Qté", 6, "r"], ["Base d'évaluation", 16], ["Valeur déclarée", 16, "r"], ["Capital assuré", 16, "r"]], rows: s.biens.map(b => [b.categorie, v(b.description, "—"), F.nombre(b.quantite, 0), v(b.base_evaluation, "—"), F.fcfa(b.valeur_declaree), F.fcfa(b.capital_assure)]), total: ["Total du site", "", "", "", "", F.fcfa(ca.totaux.dm_par_site[s.id])] });
  }
  B.push({ t: "h2", texte: "Récapitulatif par catégorie" });
  B.push({ t: "table", cols: [["Catégorie", 70], ["Capitaux", 30, "r"]], rows: Object.entries(ca.totaux.dm_par_categorie).map(([k, x]) => [k, F.fcfa(x)]), total: ["Total dommages matériels", F.fcfa(ca.totaux.dm_total)] });
  if (dc.branche_def && dc.branche_def.pe) {
    const pe = ca.pe; B.push({ t: "h2", texte: "Pertes d'exploitation (base distincte, non additionnée aux capitaux de dommages)" });
    B.push({ t: "kv", rows: [["Méthode", { marge_brute: "Marge brute assurantielle", charges_fixes_benefice: "Charges fixes + bénéfice d'exploitation", chiffre_affaires: "Chiffre d'affaires", manuel: "Capital fixé contractuellement" }[pe.methode] || pe.methode], ["Base annuelle", F.fcfa(pe.base_annuelle)], ["Période maximale d'indemnisation", `${pe.periode} mois`], ["Frais supplémentaires d'exploitation", F.fcfa(pe.frais_supplementaires)], ["Capital pertes d'exploitation", F.fcfa(pe.capital)], ["Franchise", v(dc.pe.franchise_type === "temporelle" ? `${dc.pe.franchise_jours || "?"} jours` : dc.pe.franchise_montant ? F.fcfa(dc.pe.franchise_montant) : "", "—")], ["Carence des fournisseurs", dc.pe.carence_active ? `Oui — limite ${F.fcfa(dc.pe.carence_limite)}` : "Non souscrite"]] });
  }
  B.push({ t: "kv", rows: [["Engagement total (DM + PE)", F.fcfa(ca.totaux.engagement_total)]] });
  H(9, "Garanties souscrites");
  for (const c of dc.clauses) {
    B.push({ t: "h2", texte: `${c.code} — ${c.intitule}` });
    if (!c.clause) { B.push({ t: "alerte", texte: "[Clause à fournir : aucune clause validée par l'assureur n'est disponible pour cette garantie.]" }); continue; }
    const k = c.clause; B.push({ t: c.validee ? "note" : "alerte", texte: c.validee ? `Clause validée par ${k.compagnie || ""} — version ${k.version} du ${F.date(k.date_validation)} — source : ${k.source_document || "—"}` : "PROJET DE CLAUSE — NON VALIDÉE PAR L'ASSUREUR — ne peut figurer dans un document contractuel." });
    B.push({ t: "kv", rows: [["Définition", k.definition], ["Objet", k.objet], ["Événements couverts", k.evenements], ["Biens couverts", k.biens_couverts], ["Extensions", k.extensions], ["Territorialité", k.territorialite]].filter(r => r[1]) });
  }
  H(10, "Limites et sous-limites");
  B.push({ t: "table", cols: [["Garantie", 34], ["Limite", 33], ["Sous-limite", 33]], rows: dc.garanties.filter(g => g.souscrite).map(g => [`${g.code} — ${g.intitule}`, v(g.limite, "Capitaux déclarés"), v(g.sous_limite, "—")]) });
  H(11, "Franchises");
  B.push({ t: "table", cols: [["Garantie / bien", 50], ["Franchise", 50]], rows: dc.garanties.filter(g => g.souscrite).map(g => [`${g.code} — ${g.intitule}`, v(g.franchise, "—")]).concat(dc.sites.flatMap(s => s.biens.filter(b => b.franchise).map(b => [`${s.nom} / ${b.categorie} ${b.description || ""}`, b.franchise]))) });
  H(12, "Conditions particulières");
  B.push({ t: "p", texte: v(dc.conditions_particulieres) });
  H(13, "Conditions générales applicables");
  B.push({ t: "p", texte: chef && chef.fiche.conditions_generales ? `Conditions générales de ${chef.compagnie} : ${chef.fiche.conditions_generales}` : "[Référence des conditions générales de l'assureur à renseigner dans l'annuaire des compagnies]" });
  H(14, "Exclusions");
  const excl = dc.clauses.filter(c => c.clause && c.clause.exclusions);
  if (excl.length) excl.forEach(c => B.push({ t: "kv", rows: [[`${c.code}${c.validee ? "" : " (projet)"}`, c.clause.exclusions]] })); else B.push({ t: "p", texte: AC });
  H(15, "Obligations de l'assuré");
  B.push({ t: "p", texte: v(dc.obligations_assure || t.obligations_assure) });
  H(16, "Conditions de prévention");
  const prev = dc.clauses.filter(c => c.clause && c.clause.prevention);
  prev.forEach(c => B.push({ t: "kv", rows: [[`${c.code}${c.validee ? "" : " (projet)"}`, c.clause.prevention]] }));
  dc.sites.filter(s => s.protection).forEach(s => B.push({ t: "kv", rows: [[`Moyens déclarés — ${s.nom}`, s.protection]] }));
  if (!prev.length && !dc.sites.some(s => s.protection)) B.push({ t: "p", texte: AC });
  H(17, "Modalités de déclaration des sinistres");
  B.push({ t: "p", texte: v(dc.sinistres_modalites || t.sinistres_modalites) });
  H(18, "Modalités d'indemnisation");
  const ind = dc.clauses.filter(c => c.clause && c.clause.indemnisation);
  if (ind.length) ind.forEach(c => B.push({ t: "kv", rows: [[`${c.code}${c.validee ? "" : " (projet)"}`, c.clause.indemnisation]] })); else B.push({ t: "p", texte: AC });
  H(19, "Prime, taxes et conditions de paiement");
  B.push({ t: dc.prime_statut === "acceptee" ? "note" : "alerte", texte: dc.prime_statut === "acceptee" ? `Prime acceptée par l'assureur — référence : ${dc.prime_acceptee_ref}` : "SIMULATION INTERNE — prime indicative non encore acceptée par l'assureur." });
  B.push({ t: "table", cols: [["Garantie", 40], ["Assiette", 22, "r"], ["Taux", 14, "r"], ["Prime nette", 24, "r"]], rows: ca.garanties.map(g => [`${g.code} — ${g.intitule}`, F.fcfa(g.capital_assiette), F.taux(g.taux, g.taux_unite), F.fcfa(ca.par_garantie[g.code])]) });
  B.push({ t: "table", cols: [["Site", 70], ["Prime nette", 30, "r"]], rows: Object.entries(ca.par_site).map(([k, x]) => [k === "_CONTRAT" ? "Garanties au niveau du contrat (pertes d'exploitation…)" : (dc.sites.find(s => String(s.id) === k) || {}).nom || k, F.fcfa(x)]) });
  B.push({ t: "kv", rows: [["Prime nette" + (ca.source_prime === "négociée" ? " (négociée)" : ""), F.fcfa(ca.prime_nette)], ["Accessoires (frais de police)", F.fcfa(ca.accessoires)], [dc.parametres.libelle_taxe || "Taxes", `${F.fcfa(ca.taxes)} (${F.pct(ca.taux_taxe)})`], ["PRIME TOTALE TTC", F.fcfa(ca.prime_totale)]].concat(dc.prorata_avenant ? [["Prime de l'avenant (prorata)", F.fcfa(dc.prorata_avenant.prime_avenant)]] : []) });
  B.push({ t: "p", texte: `Paiement : ${v(t.paiement, "[Modalités, échéancier et organisme encaisseur à compléter]")}${dc.quittance === "unique" && dc.mode === "coassurance" ? " — Quittance unique émise par l'apériteur." : dc.mode === "coassurance" ? " — Quittances séparées par coassureur." : ""}` });
  H(20, "Tableau de coassurance");
  B.push(...tableauCoass(dc, false));
  H(21, "Conditions de renouvellement et de résiliation");
  B.push({ t: "kv", rows: [["Tacite reconduction", dc.tacite_reconduction ? "Oui" : "Non"], ["Préavis de résiliation", dc.preavis_resiliation_jours ? `${dc.preavis_resiliation_jours} jours` : AC]] });
  B.push({ t: "p", texte: v(t.resiliation) });
  H(22, "Dispositions légales et contractuelles");
  B.push({ t: "p", texte: v(t.dispositions_legales, "Le contrat est soumis au Code des assurances des États membres de la CIMA et aux textes nationaux applicables au Bénin. [Références et rédaction à vérifier juridiquement avant toute utilisation commerciale.]") });
  B.push({ t: "p", texte: "Toute modification du contrat fait l'objet d'un avenant signé par les parties." });
  H(23, "Annexes");
  B.push({ t: "liste", items: ["Annexe 1 — Détail des sites et des biens (section 8)", "Annexe 2 — Tableau de coassurance (section 20)", `Annexe 3 — Conditions générales : ${chef && chef.fiche.conditions_generales ? chef.fiche.conditions_generales : "[à joindre]"}`, "Annexe 4 — Accords écrits des assureurs (références) : " + (dc.placements.filter(x => x.statut === "accepte").map(x => `${x.compagnie_nom} : ${x.justificatif} (${F.date(x.date_confirmation)})`).join(" ; ") || "[aucun]")] });
  H(24, "Signatures des parties habilitées");
  const sig = dc.signatures || [];
  const blocs = [{ titre: "Le souscripteur", s: sig.find(x => x.partie === "souscripteur") }]
    .concat(assureurs.map(a => ({ titre: `${roleLib((a.roles || [])[0])} : ${a.compagnie}`, s: sig.find(x => x.partie === "compagnie" && x.compagnie_id === a.compagnie_id), habilites: (a.fiche.signataires || []).filter(x => x.habilite).map(x => `${x.nom} (${x.qualite || ""})`) })))
    .concat([{ titre: "Le courtier (intermédiaire — n'engage pas l'assureur)", s: sig.find(x => x.partie === "courtier") }]);
  B.push({ t: "signatures", blocs: blocs.map(b => ({ titre: b.titre, lignes: b.s ? [`${b.s.signataire}${b.s.qualite ? ", " + b.s.qualite : ""}`, `Signé le ${F.date(b.s.date)} — réf. ${b.s.reference_document}`, b.s.partie === "compagnie" ? (b.s.pouvoir_verifie ? `Pouvoir de signature vérifié (${b.s.pouvoir_reference})` : "POUVOIR DE SIGNATURE NON JUSTIFIÉ") : ""].filter(Boolean) : ["Nom, qualité, date et signature :", b.habilites ? (b.habilites.length ? "Signataires habilités : " + b.habilites.join(", ") : "Aucun signataire habilité justifié dans l'annuaire") : ""].filter(Boolean) })) });
  return { meta: enTete(dc, titre, definitif, courtier), blocs: B };
}

function tableauCoass(dc, interne) {
  const B = []; const co = dc.coassurance;
  B.push({ t: "kv", rows: [["Mode", dc.mode === "coassurance" ? "Coassurance" : "Assureur unique"], ["Quittancement", co.quittance === "unique" ? "Quittance unique (encaissement par l'apériteur)" : "Quittances séparées"], ["État du placement", co.placement_complet ? "Placement complet (100 % accepté)" : "PLACEMENT INCOMPLET OU EN ATTENTE"]] });
  for (const s of co.sections) {
    B.push({ t: "h2", texte: `Section : ${s.libelle} — capital ${F.fcfa(s.capital)} — prime ${F.fcfa(s.prime)}` });
    const cols = [["Compagnie", 26], ["Rôle", 12], ["Statut", 12], ["Quote-part", 12, "r"], ["Engagement", 19, "r"], ["Prime", 19, "r"]];
    if (interne) cols.push(["Commission", 14, "r"]);
    B.push({ t: "table", cols, rows: s.lignes.map(l => { const r = [l.compagnie, roleLib(l.role), { accepte: "Acceptée", en_attente: "En attente", refuse: "Refusée" }[l.statut], F.pct(l.part, 4), F.fcfa(l.engagement), F.fcfa(l.prime)]; if (interne) r.push(F.fcfa(l.commission)); return r; }),
      total: ["Total", "", "", F.pct(s.total, 4), F.fcfa(s.lignes.reduce((a, l) => a + l.engagement, 0)), F.fcfa(s.lignes.reduce((a, l) => a + l.prime, 0))].concat(interne ? [F.fcfa(s.lignes.reduce((a, l) => a + l.commission, 0))] : []) });
  }
  B.push({ t: "h2", texte: "Récapitulatif par compagnie" });
  const cols = [["Compagnie", 24], ["Participation", 12, "r"], ["Engagement", 16, "r"], ["Prime", 16, "r"], ["Taxes", 14, "r"], ["Accessoires", 14, "r"]];
  if (interne) cols.push(["Commission", 14, "r"], ["À reverser", 16, "r"], ["Solde dû", 14, "r"]);
  B.push({ t: "table", cols, rows: co.compagnies.map(c => { const r = [c.compagnie, F.pct(c.participation_pct, 4), F.fcfa(c.engagement), F.fcfa(c.prime), F.fcfa(c.taxes), F.fcfa(c.accessoires)]; if (interne) r.push(F.fcfa(c.commission), F.fcfa(c.a_reverser), F.fcfa(c.solde)); return r; }) });
  B.push({ t: "note", texte: "Coassurance : chaque assureur couvre directement le risque pour sa quote-part, sous la conduite de l'apériteur, selon les conditions validées. Elle se distingue de la réassurance (cession d'engagements d'un assureur à un réassureur, sans lien avec l'assuré) et du courtage (intermédiation sans prise de risque)." });
  return B;
}

function documentCoassurance(dc, ctx) { return { meta: enTete(dc, "TABLEAU DE COASSURANCE", ctx.definitif, ctx.courtier), blocs: [{ t: "h", n: null, texte: `Tableau de coassurance — contrat ${dc.numero} — ${dc.client ? dc.client.raison_sociale : ""}` }, ...tableauCoass(dc, false)] }; }

function ficheInterne(dc, ctx) {
  const ca = dc.calcul; const B = [{ t: "alerte", texte: "DOCUMENT INTERNE — NE PAS TRANSMETTRE AU CLIENT (contient les commissions du courtier)." }];
  B.push({ t: "h", n: null, texte: `Fiche de synthèse — ${dc.numero}` });
  B.push({ t: "kv", rows: [["Client", dc.client ? dc.client.raison_sociale : "—"], ["Statut", dc.statut_libelle], ["Période", `${F.date(dc.date_effet)} → ${F.date(dc.date_echeance)}`], ["Capitaux DM", F.fcfa(ca.totaux.dm_total)], ["Capital PE", F.fcfa(ca.totaux.pe_capital)], ["Prime nette calculée", F.fcfa(ca.prime_nette_calculee)], ["Prime nette retenue", `${F.fcfa(ca.prime_nette)} (${ca.source_prime})`], ["Statut de la prime", dc.prime_statut === "acceptee" ? `Acceptée — ${dc.prime_acceptee_ref}` : "Simulation interne"], ["Prime totale TTC", F.fcfa(ca.prime_totale)], ["Commission de courtage", `${F.fcfa(ca.commission)} (${F.pct(ca.taux_commission)})`]] });
  if (dc.prime_negociee && dc.prime_negociee.montant) B.push({ t: "kv", rows: [["Prime négociée", F.fcfa(dc.prime_negociee.montant)], ["Justification", dc.prime_negociee.justification], ["Saisie par", dc.prime_negociee.saisie_par_nom || ""], ["Validée par", dc.prime_negociee.validee ? dc.prime_negociee.validee_par_nom : "NON VALIDÉE"]] });
  B.push({ t: "h2", texte: "Détail de la tarification" });
  B.push({ t: "table", cols: [["Garantie", 22], ["Assiette", 16, "r"], ["Taux", 10, "r"], ["Brute", 13, "r"], ["Majo.", 11, "r"], ["Réduc.", 11, "r"], ["Prime", 17, "r"]], rows: ca.garanties.map(g => [g.code, F.fcfa(g.capital_assiette), F.taux(g.taux, g.taux_unite), F.fcfa(g.prime_brute), F.fcfa(g.majoration), F.fcfa(g.reduction), F.fcfa(g.prime)]) });
  B.push({ t: "h2", texte: "Placement et commissions" });
  B.push(...tableauCoass(dc, true));
  if (ca.alertes.length || dc.coassurance.alertes.length) { B.push({ t: "h2", texte: "Points d'attention" }); B.push({ t: "liste", items: [...ca.alertes, ...dc.coassurance.alertes] }); }
  return { meta: enTete(dc, "FICHE DE SYNTHÈSE INTERNE", false, ctx.courtier), blocs: B };
}

module.exports = { TYPES, police, documentCoassurance, ficheInterne };
