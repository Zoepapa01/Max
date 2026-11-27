/* Tests unitaires du moteur de tarification, de la coassurance et du workflow — valeurs attendues calculées à la main. */
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../src/core/calcul"), K = require("../src/core/coassurance"), W = require("../src/core/workflow"), F = require("../src/core/format");

const DOSSIER = {
  sites: [
    { id: 1, nom: "Site A", biens: [{ id: 11, categorie: "Bâtiments", capital_assure: 500e6, garanties: ["INC", "EXP"] }, { id: 12, categorie: "Machines et équipements", capital_assure: 300e6, garanties: ["INC", "EXP", "BDM"] }, { id: 13, categorie: "Marchandises et stocks", capital_assure: 200e6, garanties: ["INC", "VOL"] }] },
    { id: 2, nom: "Site B", biens: [{ id: 21, categorie: "Bâtiments", capital_assure: 100e6, garanties: ["INC"] }, { id: 22, categorie: "Marchandises et stocks", capital_assure: 50e6, garanties: ["INC", "VOL"] }] }],
  garanties: [
    { code: "INC", assiette: "DM", taux: 1.2, taux_unite: "pm", majoration_pct: 10, reduction_pct: 5, prime_minimale: 50000 },
    { code: "EXP", assiette: "DM", taux: 0.2, taux_unite: "pm" },
    { code: "VOL", assiette: "DM", taux: 0.5, taux_unite: "pm", prime_minimale: 150000 },
    { code: "BDM", assiette: "DM", taux: 2.5, taux_unite: "pm" },
    { code: "PE", assiette: "PE", taux: 0.9, taux_unite: "pm" }],
  pe: { methode: "marge_brute", chiffre_affaires: 2.5e9, charges_variables: 1.5e9, charges_fixes: 700e6, benefice_exploitation: 300e6, duree_indemnisation_mois: 18, frais_supplementaires: 50e6 },
  parametres: { frais_police: 10000, taux_taxe: 10, taux_commission: 15 }
};

test("totaux DM par site, catégorie et contrat ; PE séparé (pas de double comptabilisation)", () => {
  const r = C.calculerDossier(DOSSIER);
  assert.deepEqual(r.totaux.dm_par_site, { 1: 1e9, 2: 150e6 });
  assert.deepEqual(r.totaux.dm_par_categorie, { "Bâtiments": 600e6, "Machines et équipements": 300e6, "Marchandises et stocks": 250e6 });
  assert.equal(r.totaux.dm_total, 1.15e9);
  assert.equal(r.totaux.pe_capital, 1.55e9); // 1 000 M de marge brute × 18/12 + 50 M de frais supplémentaires
  assert.equal(r.totaux.engagement_total, 2.7e9);
  assert.equal(r.pe.alertes.length, 0);
});

test("prime par garantie : taux ‰, majoration, réduction, prime minimale", () => {
  const r = C.calculerDossier(DOSSIER); const g = Object.fromEntries(r.garanties.map(x => [x.code, x]));
  assert.equal(g.INC.prime_brute, 1380000); assert.equal(g.INC.majoration, 138000); assert.equal(g.INC.reduction, 75900); assert.equal(g.INC.prime, 1442100);
  assert.equal(g.EXP.prime, 160000); assert.equal(g.EXP.capital_assiette, 800e6);
  assert.equal(g.VOL.prime_avant_minimum, 125000); assert.equal(g.VOL.prime, 150000);
  assert.equal(g.BDM.prime, 750000); assert.equal(g.PE.capital_assiette, 1.55e9); assert.equal(g.PE.prime, 1395000);
  assert.ok(r.alertes.some(a => a.includes("VOL") && a.includes("minimale")));
});

test("prime par site, prime nette, taxes, total et commission", () => {
  const r = C.calculerDossier(DOSSIER);
  assert.deepEqual(r.par_site, { 1: 2284000, 2: 218100, _CONTRAT: 1395000 });
  assert.equal(r.prime_nette, 3897100); assert.equal(r.accessoires, 10000); assert.equal(r.taxes, 390710); assert.equal(r.prime_totale, 4297810); assert.equal(r.commission, 584565);
  assert.equal(Object.values(r.par_site).reduce((a, b) => a + b, 0), r.prime_nette);
});

test("taux en pourcentage et surcharge de taux par site", () => {
  const r = C.calculerDossier({ sites: [{ id: 1, biens: [{ id: 1, capital_assure: 1e6 }] }, { id: 2, biens: [{ id: 2, capital_assure: 1e6 }] }], garanties: [{ code: "X", taux: 0.5, taux_unite: "pct", taux_sites: { 2: 1 } }], parametres: { taux_taxe: 0 } });
  assert.equal(r.par_site[1], 5000); assert.equal(r.par_site[2], 10000); assert.equal(r.prime_nette, 15000);
});

test("prime négociée : appliquée seulement après validation, répartie sans écart d'arrondi", () => {
  const nv = C.calculerDossier({ ...DOSSIER, prime_negociee: { montant: 3800000, validee: false } });
  assert.equal(nv.prime_nette, 3897100); assert.ok(nv.alertes.some(a => a.includes("non validée")));
  const v = C.calculerDossier({ ...DOSSIER, prime_negociee: { montant: 3800000, validee: true } });
  assert.equal(v.prime_nette, 3800000); assert.equal(v.source_prime, "négociée"); assert.equal(v.taxes, 381000); assert.equal(v.prime_totale, 4191000); assert.equal(v.commission, 570000);
  assert.equal(Object.values(v.par_site).reduce((a, b) => a + b, 0), 3800000);
  assert.equal(Object.values(v.par_garantie).reduce((a, b) => a + b, 0), 3800000);
});

test("pertes d'exploitation : méthodes et contrôle de cohérence", () => {
  assert.equal(C.capitalPE({ methode: "charges_fixes_benefice", charges_fixes: 600, benefice_exploitation: 600, duree_indemnisation_mois: 6 }).capital, 600);
  assert.equal(C.capitalPE({ methode: "manuel", capital_manuel: 123456 }).capital, 123456);
  const inco = C.capitalPE({ chiffre_affaires: 1000, charges_variables: 400, charges_fixes: 300, benefice_exploitation: 100 });
  assert.ok(inco.alertes[0].startsWith("Incohérence"));
  assert.equal(C.capitalPE({ chiffre_affaires: 1200, charges_variables: 0, frais_supplementaires: 50, fse_inclus_capital: false }).capital, 1200);
});

test("répartition au plus fort reste : somme exacte", () => {
  const r = C.repartir(100, { a: 1, b: 1, c: 1 }); assert.equal(r.a + r.b + r.c, 100);
  assert.deepEqual(C.repartir(10, { a: 0, b: 0 }), { a: 0, b: 0 });
});

test("prorata temporis d'avenant", () => {
  assert.equal(C.prorata(365000, "2026-07-02", "2026-01-01", "2027-01-01", "prorata_temporis"), 183000);
  assert.equal(C.prorata(365000, "2026-07-02", "2026-01-01", "2027-01-01", "aucun"), 365000);
  assert.equal(C.prorata(-100000, "2027-01-01", "2026-01-01", "2027-01-01"), 0);
});

const calc = C.calculerDossier({ ...DOSSIER, prime_negociee: { montant: 3800000, validee: true } });
const PL = [
  { id: 1, section: "GLOBAL", compagnie_id: 10, compagnie_nom: "Alpha", role: "aperiteur", part_proposee: 50, part_acceptee: 50, statut: "accepte", justificatif: "Lettre A", date_confirmation: "2026-11-01" },
  { id: 2, section: "GLOBAL", compagnie_id: 20, compagnie_nom: "Beta", role: "coassureur", part_proposee: 30, part_acceptee: 30, statut: "accepte", commission_pct: 12, justificatif: "Mail B", date_confirmation: "2026-11-02" },
  { id: 3, section: "GLOBAL", compagnie_id: 30, compagnie_nom: "Gamma", role: "coassureur", part_proposee: 20, part_acceptee: 20, statut: "accepte", justificatif: "Mail G", date_confirmation: "2026-11-03" }];
const PARAMS = { taux_commission: 15, frais_aperition_pct: 5 };

test("coassurance : quotes-parts de prime, engagement, commission, frais d'apérition, taxes, reversement, solde", () => {
  const r = K.calculer({ placements: PL, calcul: calc, parametres: PARAMS, quittance: "unique", reversements: [{ compagnie_id: 10, montant: 1000000 }] });
  assert.equal(r.placement_complet, true); assert.equal(r.sections[0].etat, "complet");
  const c = Object.fromEntries(r.compagnies.map(x => [x.compagnie, x]));
  assert.deepEqual([c.Alpha.prime, c.Beta.prime, c.Gamma.prime], [1900000, 1140000, 760000]);
  assert.deepEqual([c.Alpha.engagement, c.Beta.engagement, c.Gamma.engagement], [1.35e9, 810e6, 540e6]);
  assert.deepEqual([c.Alpha.commission, c.Beta.commission, c.Gamma.commission], [285000, 136800, 114000]);
  assert.deepEqual([c.Alpha.frais_aperition_recus, c.Beta.frais_aperition_payes, c.Gamma.frais_aperition_payes], [95000, 57000, 38000]);
  assert.deepEqual([c.Alpha.taxes, c.Beta.taxes, c.Gamma.taxes], [190500, 114300, 76200]);
  assert.deepEqual([c.Alpha.accessoires, c.Beta.accessoires], [10000, 0]);
  assert.deepEqual([c.Alpha.a_reverser, c.Beta.a_reverser, c.Gamma.a_reverser], [1815500, 1117500, 722200]);
  assert.equal(c.Alpha.solde, 815500);
  assert.equal(r.totaux.a_reverser + r.totaux.commission, calc.prime_totale);
  assert.equal(r.encaisseur, 10);
});

test("coassurance : placement incomplet, accords en attente, refus et surplacement signalés", () => {
  const inc = K.calculer({ placements: [PL[0], { ...PL[1], statut: "en_attente" }, { ...PL[2], statut: "refuse" }], calcul: calc, parametres: PARAMS });
  assert.equal(inc.placement_complet, false); assert.equal(inc.sections[0].etat, "incomplet"); assert.equal(inc.sections[0].en_attente, 1); assert.equal(inc.sections[0].refus, 1);
  const sim = K.calculer({ placements: [PL[0], { ...PL[1], statut: "en_attente" }, { ...PL[2], statut: "refuse" }], calcul: calc, parametres: PARAMS, mode: "propose" });
  assert.equal(sim.sections[0].total, 80);
  const sur = K.calculer({ placements: [PL[0], { ...PL[1], part_acceptee: 40 }, PL[2]], calcul: calc, parametres: PARAMS });
  assert.equal(sur.sections[0].etat, "surplacement");
  const sansJ = K.calculer({ placements: [PL[0], { ...PL[1], justificatif: "" }, PL[2]], calcul: calc, parametres: PARAMS });
  assert.ok(sansJ.alertes.some(a => a.includes("sans justificatif")));
});

test("coassurance : répartitions différentes par site", () => {
  const sections = [{ code: "S1", libelle: "Site A", type: "site", ref: "1", integrale: true }, { code: "S2", libelle: "Site B", type: "site", ref: "2", integrale: true }, { code: "PE", libelle: "PE", type: "garantie", ref: "PE", integrale: true }];
  const pls = [{ id: 1, section: "S1", compagnie_id: 10, role: "aperiteur", part_acceptee: 100, statut: "accepte", justificatif: "x", date_confirmation: "2026-01-01" },
    { id: 2, section: "S2", compagnie_id: 10, role: "aperiteur", part_acceptee: 60, statut: "accepte", justificatif: "x", date_confirmation: "2026-01-01" }, { id: 3, section: "S2", compagnie_id: 20, role: "coassureur", part_acceptee: 40, statut: "accepte", justificatif: "x", date_confirmation: "2026-01-01" },
    { id: 4, section: "PE", compagnie_id: 20, role: "aperiteur", part_acceptee: 100, statut: "accepte", justificatif: "x", date_confirmation: "2026-01-01" }];
  const c0 = C.calculerDossier(DOSSIER);
  const r = K.calculer({ sections, placements: pls, calcul: c0, parametres: { taux_commission: 10 } });
  assert.equal(r.placement_complet, true);
  const a = r.compagnies.find(x => x.compagnie_id === 10), b = r.compagnies.find(x => x.compagnie_id === 20);
  assert.equal(a.prime, 2284000 + Math.round(218100 * 0.6)); assert.equal(b.prime, 218100 - Math.round(218100 * 0.6) + 1395000);
  assert.equal(a.prime + b.prime, c0.prime_nette);
  assert.equal(a.engagement, 1e9 + 90e6); assert.equal(b.engagement, 60e6 + 1.55e9);
});

test("workflow : transitions interdites, rôles, contrôles bloquants", () => {
  const base = { dossier: { statut: "brouillon", client_id: 1, date_effet: "2026-01-01", date_echeance: "2026-12-31" }, sites: [{ biens: [{}] }], garanties: [{ code: "INC" }], role: "commercial" };
  assert.deepEqual(W.controles(base, "consultation"), []);
  assert.ok(W.controles({ ...base, sites: [] }, "consultation").some(m => m.includes("site")));
  assert.ok(W.controles(base, "en_vigueur")[0].includes("non autorisée"));
  const co = K.calculer({ placements: PL, calcul: calc, parametres: PARAMS });
  const ctx = { ...base, dossier: { ...base.dossier, statut: "offres_recues", mode: "coassurance", prime_statut: "acceptee" }, coass: co, calcul: calc };
  assert.ok(W.controles(ctx, "accords_obtenus").some(m => m.includes("validateur")));
  assert.deepEqual(W.controles({ ...ctx, role: "validateur" }, "accords_obtenus"), []);
  assert.ok(W.controles({ ...ctx, role: "validateur", dossier: { ...ctx.dossier, prime_statut: "simulation" } }, "accords_obtenus").some(m => m.includes("simulation")));
  const ps = { ...ctx, role: "validateur", dossier: { ...ctx.dossier, statut: "projet_police" }, documents: [{ type: "projet_police" }], clausesNonValidees: ["VAN"] };
  assert.ok(W.controles(ps, "attente_signature").some(m => m.includes("VAN")));
  const ev = { ...ctx, role: "validateur", dossier: { ...ctx.dossier, statut: "attente_paiement", formalites_ok: 1, date_effet: "2026-01-01" }, documents: [{ type: "projet_police" }], signatures: [{ partie: "souscripteur", date: "2026-01-01" }, ...[10, 20, 30].map(id => ({ partie: "compagnie", compagnie_id: id, date: "2026-01-01", pouvoir_verifie: true }))], paiement: { mode: "paiement", montant: calc.prime_totale, date: "2026-01-01", reference: "VIR-1" }, conformite: [{ article: "Art. 4", statut: "conforme" }], today: "2026-02-01" };
  assert.deepEqual(W.controles(ev, "en_vigueur"), []);
  assert.ok(W.controles({ ...ev, paiement: { mode: "paiement", montant: 1, date: "2026-01-01", reference: "x" } }, "en_vigueur").some(m => m.includes("inférieur")));
  assert.ok(W.controles({ ...ev, paiement: { mode: "derogation", justification: "" } }, "en_vigueur").some(m => m.includes("Dérogation")));
  assert.ok(W.controles({ ...ev, conformite: [{ article: "Art. 13", statut: "a_verifier" }] }, "en_vigueur").some(m => m.includes("CIMA")));
  assert.ok(W.controles({ ...ev, today: "2025-12-01" }, "en_vigueur").some(m => m.includes("date d'effet")));
});

test("format FCFA", () => { assert.equal(F.fcfa(4297810), "4 297 810 FCFA"); assert.equal(F.taux(1.2, "pm"), "1,2 ‰"); assert.equal(F.date("2026-11-27"), "27/11/2026"); });
