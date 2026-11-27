/* Moteur de tarification indicative (serveur + navigateur).
   Règles :
   - prime ligne = capital du bien × taux de la garantie (taux en % ou ‰, éventuellement surchargé par site) ;
   - prime garantie = Σ lignes × (1 + majoration %) × (1 − réduction %), puis max(prime minimale) ;
   - les capitaux dommages matériels (DM) et la base pertes d'exploitation (PE) sont totalisés séparément ;
   - accessoires (frais de police), taxes et commission sont des paramètres versionnés, jamais des tarifs officiels codés en dur ;
   - les montants sont arrondis au franc ; les répartitions utilisent la méthode du plus fort reste afin que les sommes tombent juste. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.TPMCalcul = factory(); })(typeof self !== "undefined" ? self : this, function () {
  const num = v => (v === null || v === undefined || v === "" || isNaN(+v)) ? 0 : +v;
  const has = v => !(v === null || v === undefined || v === "" || isNaN(+v));
  const tauxDecimal = (t, u) => num(t) / (u === "pm" ? 1000 : 100);

  /* Répartit un entier `total` proportionnellement à `poids` (objet clé→poids) ; la somme des parts vaut exactement `total`. */
  function repartir(total, poids) {
    total = Math.round(num(total)); const cles = Object.keys(poids); const somme = cles.reduce((s, k) => s + Math.max(0, num(poids[k])), 0);
    const res = {}; if (!cles.length) return res;
    if (somme <= 0) { cles.forEach(k => res[k] = 0); return res; }
    let alloue = 0; const restes = [];
    for (const k of cles) { const exact = total * Math.max(0, num(poids[k])) / somme; const e = total >= 0 ? Math.floor(exact) : Math.ceil(exact); res[k] = e; alloue += e; restes.push([k, Math.abs(exact - e)]); }
    let diff = total - alloue; restes.sort((a, b) => b[1] - a[1]);
    for (let i = 0; diff !== 0 && i < restes.length * 2; i++) { const k = restes[i % restes.length][0]; const s = Math.sign(diff); res[k] += s; diff -= s; }
    return res;
  }

  /* Capital pertes d'exploitation selon la méthode retenue dans les conditions contractuelles validées. */
  function capitalPE(pe) {
    pe = pe || {}; const alertes = []; const periode = num(pe.duree_indemnisation_mois) || 12;
    const ca = num(pe.chiffre_affaires), cv = num(pe.charges_variables), cf = num(pe.charges_fixes), bn = num(pe.benefice_exploitation);
    const margeBrute = has(pe.marge_brute) ? num(pe.marge_brute) : (has(pe.chiffre_affaires) ? ca - cv : 0);
    const methode = pe.methode || "marge_brute"; let base = 0;
    if (methode === "marge_brute") base = margeBrute;
    else if (methode === "charges_fixes_benefice") base = cf + bn;
    else if (methode === "chiffre_affaires") base = ca;
    if (has(pe.chiffre_affaires) && has(pe.charges_variables) && has(pe.charges_fixes) && has(pe.benefice_exploitation) && Math.abs((ca - cv) - (cf + bn)) > 1)
      alertes.push(`Incohérence : CA − charges variables (${Math.round(ca - cv)}) ≠ charges fixes + bénéfice (${Math.round(cf + bn)}). Vérifier les données comptables.`);
    if (has(pe.marge_brute) && has(pe.chiffre_affaires) && has(pe.charges_variables) && Math.abs(margeBrute - (ca - cv)) > 1)
      alertes.push("La marge brute saisie diffère de CA − charges variables : la valeur saisie est retenue.");
    let capital = methode === "manuel" ? Math.round(num(pe.capital_manuel)) : Math.round(base * periode / 12);
    const fse = Math.round(num(pe.frais_supplementaires));
    if (fse && pe.fse_inclus_capital !== false && methode !== "manuel") capital += fse;
    if (pe.actif === false) capital = 0;
    return { methode, periode, marge_brute: Math.round(margeBrute), base_annuelle: Math.round(base), frais_supplementaires: fse, capital, alertes };
  }

  /* d = { sites:[{id, nom, biens:[{id, categorie, description, capital_assure, garanties:[codes]}]}],
           garanties:[{code, intitule, assiette, souscrite, taux, taux_unite, taux_sites, prime_minimale, majoration_pct, reduction_pct, capital_forfait}],
           pe:{...}, parametres:{frais_police, taux_taxe, taxe_base, taux_commission}, prime_negociee:{montant, validee} } */
  function calculerDossier(d) {
    d = d || {}; const sites = d.sites || [], gars = (d.garanties || []).filter(g => g.souscrite !== false), p = d.parametres || {};
    const alertes = []; const dmSite = {}, dmCat = {}; let dmTotal = 0;
    for (const s of sites) { dmSite[s.id] = 0; for (const b of (s.biens || [])) { const c = Math.round(num(b.capital_assure)); dmSite[s.id] += c; dmCat[b.categorie || "Non classé"] = (dmCat[b.categorie || "Non classé"] || 0) + c; dmTotal += c; } }
    const pe = capitalPE(d.pe); alertes.push(...pe.alertes);
    const lignes = [], resGar = [], parSite = {}, parGar = {};
    sites.forEach(s => parSite[s.id] = 0);
    for (const g of gars) {
      const assiette = g.assiette || "DM"; let brute = 0, capitalAssiette = 0; const poids = {};
      if (assiette === "DM") {
        for (const s of sites) for (const b of (s.biens || [])) {
          const applicable = !b.garanties || !b.garanties.length || b.garanties.includes(g.code); if (!applicable) continue;
          const t = (g.taux_sites && has(g.taux_sites[s.id])) ? num(g.taux_sites[s.id]) : num(g.taux);
          const cap = Math.round(num(b.capital_assure)); const pr = cap * tauxDecimal(t, g.taux_unite);
          capitalAssiette += cap; brute += pr; poids[s.id] = (poids[s.id] || 0) + (pr || cap * 1e-9);
          lignes.push({ site_id: s.id, bien_id: b.id, garantie: g.code, capital: cap, taux: t, taux_unite: g.taux_unite || "pct", prime_brute: pr });
        }
      } else {
        capitalAssiette = assiette === "PE" ? pe.capital : assiette === "CARENCE" ? Math.round(num(d.pe && d.pe.carence_limite)) : Math.round(num(g.capital_forfait));
        brute = capitalAssiette * tauxDecimal(g.taux, g.taux_unite); poids._CONTRAT = 1;
        lignes.push({ site_id: null, bien_id: null, garantie: g.code, capital: capitalAssiette, taux: num(g.taux), taux_unite: g.taux_unite || "pct", prime_brute: brute });
      }
      const maj = brute * num(g.majoration_pct) / 100; const apresMaj = brute + maj; const red = apresMaj * num(g.reduction_pct) / 100;
      const avantMin = apresMaj - red; const pmin = num(g.prime_minimale); const prime = Math.round(Math.max(avantMin, pmin));
      if (pmin && avantMin < pmin) alertes.push(`Garantie ${g.code} : prime minimale appliquée (${Math.round(pmin)} FCFA).`);
      if (!has(g.taux) && !pmin) alertes.push(`Garantie ${g.code} : aucun taux renseigné.`);
      resGar.push({ code: g.code, intitule: g.intitule || g.code, assiette, capital_assiette: capitalAssiette, taux: num(g.taux), taux_unite: g.taux_unite || "pct", prime_brute: Math.round(brute), majoration: Math.round(maj), reduction: Math.round(red), prime_avant_minimum: Math.round(avantMin), prime_minimale: pmin, prime, franchise: g.franchise || "", limite: g.limite || "", sous_limite: g.sous_limite || "" });
      parGar[g.code] = prime;
      const rep = repartir(prime, Object.keys(poids).length ? poids : { _CONTRAT: 1 });
      for (const [k, v] of Object.entries(rep)) parSite[k] = (parSite[k] || 0) + v;
    }
    const primeCalculee = resGar.reduce((s, g) => s + g.prime, 0);
    let primeRetenue = primeCalculee, source = "calculée";
    const pn = d.prime_negociee || {};
    if (has(pn.montant) && num(pn.montant) > 0) {
      if (pn.validee) { primeRetenue = Math.round(num(pn.montant)); source = "négociée"; }
      else alertes.push("Prime négociée saisie mais non validée : la prime calculée reste appliquée.");
    }
    let parSiteRetenu = parSite, parGarRetenu = parGar;
    if (source === "négociée") { parSiteRetenu = repartir(primeRetenue, primeCalculee ? parSite : Object.fromEntries(Object.keys(parSite).map(k => [k, 1]))); parGarRetenu = repartir(primeRetenue, primeCalculee ? parGar : Object.fromEntries(Object.keys(parGar).map(k => [k, 1]))); }
    const accessoires = Math.round(num(p.frais_police));
    const baseTaxe = p.taxe_base === "prime_nette" ? primeRetenue : primeRetenue + accessoires;
    const taxes = Math.round(baseTaxe * num(p.taux_taxe) / 100);
    const commission = Math.round(primeRetenue * num(p.taux_commission) / 100);
    if (!has(p.taux_taxe)) alertes.push("Taux de taxe non paramétré.");
    return { totaux: { dm_par_site: dmSite, dm_par_categorie: dmCat, dm_total: dmTotal, pe_capital: pe.capital, engagement_total: dmTotal + pe.capital },
      pe, lignes, garanties: resGar, par_site: parSiteRetenu, par_garantie: parGarRetenu, par_site_calcule: parSite,
      prime_nette_calculee: primeCalculee, prime_nette: primeRetenue, source_prime: source, accessoires, taxes, prime_totale: primeRetenue + accessoires + taxes,
      commission, taux_commission: num(p.taux_commission), taux_taxe: num(p.taux_taxe), alertes };
  }

  /* Prorata temporis (avenants) : jours restants / jours de la période, selon la méthode contractuelle paramétrée. */
  function prorata(ecartPrimeAnnuelle, dateEffetAvenant, dateDebut, dateFin, methode) {
    if (methode === "aucun") return Math.round(num(ecartPrimeAnnuelle));
    const j = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
    const total = j(dateFin) - j(dateDebut), reste = j(dateFin) - j(dateEffetAvenant);
    if (total <= 0 || reste < 0) return 0;
    return Math.round(num(ecartPrimeAnnuelle) * Math.min(reste, total) / total) + 0;
  }
  return { repartir, capitalPE, calculerDossier, prorata, tauxDecimal };
});
