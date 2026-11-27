/* Coassurance : répartition par section (global, site, garantie ou tranche), contrôles de placement, quotes-parts financières.
   Distinctions juridiques (rappel affiché dans l'application) :
   - coassurance : plusieurs assureurs couvrent directement le même risque, chacun pour sa quote-part, sans solidarité, sous la conduite d'un apériteur ;
   - réassurance : un assureur cède une partie de ses engagements à un réassureur ; l'assuré n'a de lien qu'avec l'assureur ;
   - courtage : le courtier (Tadagbé) est un intermédiaire mandaté par le client ; il ne porte aucun risque. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(require("./calcul.js")); else root.TPMCoass = factory(root.TPMCalcul); })(typeof self !== "undefined" ? self : this, function (C) {
  const num = v => (v === null || v === undefined || v === "" || isNaN(+v)) ? 0 : +v;
  const EPS = 1e-6;

  /* Capital et prime d'une section, tirés du calcul de tarification. */
  function valeursSection(sec, calc) {
    if (sec.type === "tranche") return { capital: Math.round(num(sec.capital)), prime: Math.round(num(sec.prime)) };
    if (sec.type === "site") return { capital: calc.totaux.dm_par_site[sec.ref] || 0, prime: calc.par_site[sec.ref] || 0 };
    if (sec.type === "garantie") { const g = calc.garanties.find(x => x.code === sec.ref); return { capital: g ? g.capital_assiette : 0, prime: calc.par_garantie[sec.ref] || 0 }; }
    return { capital: calc.totaux.engagement_total, prime: calc.prime_nette };
  }

  /* mode : "accepte" (quotes-parts acceptées, seules opposables) ou "propose" (simulation sur quotes-parts proposées). */
  function calculer({ sections, placements, calcul, parametres, quittance, reversements, mode }) {
    mode = mode || "accepte"; const p = parametres || {}; const secs = (sections && sections.length) ? sections : [{ code: "GLOBAL", libelle: "Ensemble du contrat", type: "global", integrale: true }];
    const pls = placements || []; const resSections = []; const parCie = {}; const alertes = [];
    const types = new Set(secs.map(s => s.type));
    if (types.has("global") && secs.length > 1 && !secs.every(s => s.type === "global" || s.type === "tranche")) alertes.push("Une section « Ensemble du contrat » coexiste avec des sections par site ou garantie : risque de double comptabilisation.");
    for (const sec of secs) {
      const v = valeursSection(sec, calcul); const lignes = pls.filter(x => (x.section || "GLOBAL") === sec.code);
      const totAcc = lignes.filter(x => x.statut === "accepte").reduce((s, x) => s + num(x.part_acceptee), 0);
      const totProp = lignes.filter(x => x.statut !== "refuse").reduce((s, x) => s + num(x.part_proposee), 0);
      const attente = lignes.filter(x => x.statut === "en_attente").length, refus = lignes.filter(x => x.statut === "refuse").length;
      const aperiteurs = lignes.filter(x => x.role === "aperiteur" && x.statut !== "refuse").length;
      const tot = mode === "propose" ? totProp : totAcc;
      let etat = Math.abs(tot - 100) < EPS ? "complet" : tot > 100 ? "surplacement" : "incomplet";
      if (mode === "accepte" && etat === "complet" && attente) etat = "complet_attente";
      const partDe = x => mode === "propose" ? (x.statut === "refuse" ? 0 : num(x.part_proposee)) : (x.statut === "accepte" ? num(x.part_acceptee) : 0);
      const poids = {}; lignes.forEach(x => { if (partDe(x) > 0) poids[x.id] = partDe(x); });
      const primeAllouee = Math.round(v.prime * Math.min(tot, 100) / 100);
      const repPrime = C.repartir(primeAllouee, poids), repCap = C.repartir(Math.round(v.capital * Math.min(tot, 100) / 100), poids);
      const detail = lignes.map(x => {
        const part = partDe(x); const prime = repPrime[x.id] || 0; const comPct = x.commission_pct !== null && x.commission_pct !== undefined && x.commission_pct !== "" ? num(x.commission_pct) : num(p.taux_commission);
        const commission = Math.round(prime * comPct / 100); const fraisAp = x.role === "aperiteur" ? 0 : Math.round(prime * num(x.frais_aperition_pct !== undefined && x.frais_aperition_pct !== null && x.frais_aperition_pct !== "" ? x.frais_aperition_pct : p.frais_aperition_pct) / 100);
        return { placement_id: x.id, compagnie_id: x.compagnie_id, compagnie: x.compagnie_nom || x.compagnie_id, role: x.role, statut: x.statut, part_proposee: num(x.part_proposee), part_acceptee: num(x.part_acceptee), part, engagement: repCap[x.id] || 0, prime, commission_pct: comPct, commission, frais_aperition: fraisAp, date_confirmation: x.date_confirmation || "", justificatif: x.justificatif || "" };
      });
      const sansJustif = detail.filter(x => x.statut === "accepte" && (!x.justificatif || !x.date_confirmation));
      if (sec.integrale !== false && etat !== "complet") alertes.push(`Section « ${sec.libelle || sec.code} » : placement ${etat === "surplacement" ? "supérieur à" : "inférieur à"} 100 % (${tot.toFixed(2).replace(".", ",")} %)${attente ? `, ${attente} accord(s) en attente` : ""}.`);
      if (lignes.length > 1 && aperiteurs !== 1) alertes.push(`Section « ${sec.libelle || sec.code} » : un et un seul apériteur doit être désigné.`);
      if (mode === "accepte" && sansJustif.length) alertes.push(`Section « ${sec.libelle || sec.code} » : ${sansJustif.length} acceptation(s) sans justificatif ou date de confirmation.`);
      resSections.push({ code: sec.code, libelle: sec.libelle || sec.code, type: sec.type, ref: sec.ref || null, integrale: sec.integrale !== false, capital: v.capital, prime: v.prime, total_accepte: totAcc, total_propose: totProp, total: tot, etat, en_attente: attente, refus, lignes: detail, acceptations_sans_justificatif: sansJustif.length });
      for (const l of detail) {
        const c = parCie[l.compagnie_id] || (parCie[l.compagnie_id] = { compagnie_id: l.compagnie_id, compagnie: l.compagnie, roles: new Set(), engagement: 0, prime: 0, commission: 0, frais_aperition_payes: 0, frais_aperition_recus: 0, taxes: 0, accessoires: 0 });
        c.roles.add(l.role); c.engagement += l.engagement; c.prime += l.prime; c.commission += l.commission; c.frais_aperition_payes += l.frais_aperition;
      }
      // Frais d'apérition versés par les coassureurs à l'apériteur de la section.
      const ap = detail.find(x => x.role === "aperiteur" && x.part > 0); const totFrais = detail.reduce((s, x) => s + x.frais_aperition, 0);
      if (ap && totFrais) parCie[ap.compagnie_id].frais_aperition_recus += totFrais;
    }
    const cies = Object.values(parCie); const primeTot = cies.reduce((s, c) => s + c.prime, 0);
    const placementComplet = resSections.filter(s => s.integrale).every(s => s.etat === "complet");
    // Taxes au prorata des primes ; accessoires (frais de police) à l'apériteur (ou à l'assureur unique), seulement si le placement est complet.
    const repTaxes = C.repartir(primeTot >= calcul.prime_nette ? calcul.taxes : Math.round(calcul.taxes * primeTot / (calcul.prime_nette || 1)), Object.fromEntries(cies.map(c => [c.compagnie_id, c.prime])));
    const chefDeFile = cies.find(c => c.roles.has("aperiteur")) || cies.find(c => c.roles.has("unique")) || (cies.length === 1 ? cies[0] : null);
    const vers = {}; (reversements || []).forEach(r => vers[r.compagnie_id] = (vers[r.compagnie_id] || 0) + num(r.montant));
    const resCies = cies.map(c => {
      c.taxes = repTaxes[c.compagnie_id] || 0; c.accessoires = (chefDeFile && chefDeFile.compagnie_id === c.compagnie_id && placementComplet) ? calcul.accessoires : 0;
      const aReverser = c.prime + c.taxes + c.accessoires - c.commission;
      return { compagnie_id: c.compagnie_id, compagnie: c.compagnie, roles: [...c.roles], participation_pct: calcul.prime_nette ? Math.round(c.prime / calcul.prime_nette * 1e6) / 1e4 : 0,
        engagement: c.engagement, prime: c.prime, commission: c.commission, frais_aperition_payes: c.frais_aperition_payes, frais_aperition_recus: c.frais_aperition_recus, taxes: c.taxes, accessoires: c.accessoires,
        a_reverser: aReverser, net_compagnie: c.prime + c.accessoires - c.commission - c.frais_aperition_payes + c.frais_aperition_recus, deja_reverse: vers[c.compagnie_id] || 0, solde: aReverser - (vers[c.compagnie_id] || 0) };
    });
    const quittanceUnique = quittance === "unique";
    if (quittanceUnique && !chefDeFile) alertes.push("Quittance unique : aucun apériteur désigné pour encaisser.");
    return { mode, sections: resSections, compagnies: resCies, placement_complet: placementComplet, quittance: quittanceUnique ? "unique" : "separee",
      encaisseur: quittanceUnique && chefDeFile ? chefDeFile.compagnie_id : null,
      totaux: { prime: primeTot, commission: resCies.reduce((s, c) => s + c.commission, 0), taxes: resCies.reduce((s, c) => s + c.taxes, 0), a_reverser: resCies.reduce((s, c) => s + c.a_reverser, 0), solde: resCies.reduce((s, c) => s + c.solde, 0) }, alertes };
  }
  return { calculer, valeursSection };
});
