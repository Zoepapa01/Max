/* Test de bout en bout de l'API : scénario complet d'un dossier fictif, droits d'accès, documents PDF, persistance. */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "tpm-test-"));
process.env.TPM_DATA_DIR = DIR; process.env.TPM_ENV = "test";
const { creerServeur } = require("../src/app");
const db = require("../src/db");
const { MDP_DEMO } = require("../src/seed");

let base, srv;
const today = new Date().toISOString().slice(0, 10);
const plusJours = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

async function demarrer() { const s = creerServeur(); srv = s.srv; await new Promise(ok => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`; return s.info; }
async function arreter() { await new Promise(ok => srv.close(ok)); db.get().close(); }
async function login(l, pw = MDP_DEMO) {
  const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login: l, mot_de_passe: pw }) });
  const j = await r.json(); if (r.status !== 200) return { status: r.status, j };
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const call = async (m, p, body, opts = {}) => { const h = { Cookie: cookie }; if (m !== "GET" && !opts.sansCsrf) h["X-CSRF-Token"] = j.csrf; if (body !== undefined) h["Content-Type"] = "application/json"; const res = await fetch(base + p, { method: m, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); const ct = res.headers.get("content-type") || ""; return { status: res.status, body: ct.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()), headers: res.headers }; };
  return { j, get: p => call("GET", p), post: (p, b, o) => call("POST", p, b ?? {}, o), put: (p, b) => call("PUT", p, b), del: p => call("DELETE", p) };
}
const ok = (r, msg) => { assert.ok(r.status >= 200 && r.status < 300, `${msg || ""} → ${r.status} ${JSON.stringify(r.body && r.body.erreur ? r.body : "").slice(0, 600)}`); return r.body; };
const refus = (r, status, msg) => { assert.equal(r.status, status, `${msg || ""} → attendu ${status}, reçu ${r.status} ${String(JSON.stringify(r.body)).slice(0, 300)}`); return r.body; };
const pdfTexte = buf => { const f = path.join(DIR, "t.pdf"); fs.writeFileSync(f, buf); return execFileSync("pdftotext", ["-layout", f, "-"]).toString("utf8"); };
const aPdftotext = (() => { try { execFileSync("pdftotext", ["-v"], { stdio: "ignore" }); return true; } catch { return false; } })();

const U = {}; let ids = {}; let D;
test.before(async () => { ids = (await demarrer()).demo; for (const l of ["admin", "commercial", "gestionnaire", "technique", "validateur", "alpha"]) U[l] = await login(l); });
test.after(async () => { try { await arreter(); } catch {} });

test("authentification : mot de passe faux refusé, accès sans session refusé, CSRF exigé", async () => {
  refus({ status: (await login("admin", "faux")).status }, 401);
  refus(await (async () => { const r = await fetch(base + "/api/clients"); return { status: r.status, body: await r.json() }; })(), 401);
  refus(await U.commercial.post("/api/clients", { raison_sociale: "X" }, { sansCsrf: true }), 403, "sans CSRF");
});

test("1. client : création, chiffrement des données sensibles, import CRM", async () => {
  const c = ok(await U.commercial.post("/api/clients", { raison_sociale: "INDUSTRIE FICTIVE DU BÉNIN SARL (FICTIF)", forme_juridique: "SARL", rccm: "RB/COT/FICTIF", ifu: "1234567890123", ville: "Cotonou", activite_principale: "Agro-industrie", chiffre_affaires: 2500000000, effectif: 80, fictif: true, parties: { assure: "INDUSTRIE FICTIVE DU BÉNIN SARL", beneficiaire: "Banque fictive (créancier nanti)" } }));
  ids.client = c.id; assert.equal(c.ifu, "1234567890123");
  const brut = db.one("SELECT ifu, rccm FROM clients WHERE id=?", c.id); assert.ok(brut.ifu.startsWith("enc:v1:") && brut.rccm.startsWith("enc:v1:"), "IFU/RCCM chiffrés en base");
  const imp = ok(await U.commercial.post("/api/integration/crm/entreprises", [{ id: "crm-42", raisonSociale: "ENTREPRISE CRM FICTIVE", ifu: "999", ville: "Porto-Novo", activite: "Commerce" }]));
  assert.equal(imp[0].crm_id, "crm-42");
  const imp2 = ok(await U.commercial.post("/api/integration/crm/entreprises", { id: "crm-42", raisonSociale: "ENTREPRISE CRM FICTIVE (MAJ)" }));
  assert.equal(imp2[0].id, imp[0].id, "pas de doublon à la réimportation");
  refus(await U.validateur.post("/api/clients", { raison_sociale: "Y" }), 403, "validateur ne crée pas de client");
});

test("2-5. dossier : sites, biens, capitaux, garanties, franchises et limites", async () => {
  ids.dossier = ok(await U.commercial.post("/api/dossiers", { client_id: ids.client, branche: "DAB_PE", date_effet: today, date_echeance: plusJours(45), objet: "Assurance des biens et pertes d'exploitation (FICTIF)", fictif: true,
    pe: { methode: "marge_brute", chiffre_affaires: 2.5e9, charges_variables: 1.5e9, charges_fixes: 700e6, benefice_exploitation: 300e6, duree_indemnisation_mois: 18, frais_supplementaires: 50e6, franchise_type: "temporelle", franchise_jours: 3 } })).id;
  refus(await U.commercial.post("/api/dossiers", { branche: "FLOTTE" }), 400, "branche non encore paramétrée");
  const sA = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/sites`, { nom: "Usine principale (FICTIF)", ville: "Cotonou", gps_lat: 6.3703, gps_lon: 2.3912, batiment: "Structure métallique", annee_construction: 2010, surface: 5000, materiaux: "Acier, bardage", valeur_reconstruction: 500e6, protection: "Extincteurs, RIA (déclaratif fictif)" })).id;
  const sB = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/sites`, { nom: "Entrepôt (FICTIF)", ville: "Porto-Novo" })).id;
  refus(await U.commercial.post(`/api/dossiers/${ids.dossier}/sites`, { nom: "X", gps_lat: 120 }), 400, "GPS invalide");
  ids.sA = sA; ids.sB = sB;
  const biens = [[sA, "Bâtiments", 500e6, ["INC", "EXP"]], [sA, "Machines et équipements", 300e6, ["INC", "EXP", "BDM"]], [sA, "Marchandises et stocks", 200e6, ["INC", "VOL"]], [sB, "Bâtiments", 100e6, ["INC"]], [sB, "Marchandises et stocks", 50e6, ["INC", "VOL"]]];
  for (const [s, cat, cap, g] of biens) ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/sites/${s}/biens`, { categorie: cat, description: `${cat} (FICTIF)`, quantite: 1, valeur_declaree: cap, base_evaluation: "Valeur à neuf", capital_assure: cap, garanties: g, franchise: cat === "Machines et équipements" ? "10 % du sinistre, min. 500 000 FCFA (FICTIF)" : null }));
  ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/sites/${sA}/biens`, { categorie: "Œuvres d'art (catégorie libre)", capital_assure: 1 }));
  const dd = ok(await U.commercial.get(`/api/dossiers/${ids.dossier}`)); const bid = dd.sites[0].biens.at(-1).id;
  ok(await U.commercial.del(`/api/dossiers/${ids.dossier}/sites/${sA}/biens/${bid}`));
  ok(await U.commercial.put(`/api/dossiers/${ids.dossier}/garanties`, [
    { code: "INC", taux: 1.2, taux_unite: "pm", majoration_pct: 10, reduction_pct: 5, prime_minimale: 50000, franchise: "250 000 FCFA (FICTIF)", limite: "Capitaux déclarés" },
    { code: "EXP", taux: 0.2, taux_unite: "pm" }, { code: "VOL", taux: 0.5, taux_unite: "pm", prime_minimale: 150000, sous_limite: "Espèces : 1 000 000 FCFA (FICTIF)" },
    { code: "BDM", taux: 2.5, taux_unite: "pm" }, { code: "PE", taux: 0.9, taux_unite: "pm", franchise: "3 jours ouvrés (FICTIF)" }, { code: "VAN", taux: 0.1, taux_unite: "pm" }]));
  ok(await U.commercial.del(`/api/dossiers/${ids.dossier}/garanties/VAN`));
  refus(await U.commercial.put(`/api/dossiers/${ids.dossier}/garanties`, { code: "INC", reduction_pct: 150 }), 400);
  D = ok(await U.commercial.get(`/api/dossiers/${ids.dossier}`));
  assert.equal(D.sites.length, 2); assert.equal(D.calcul.totaux.dm_total, 1.15e9); assert.equal(D.calcul.totaux.dm_par_site[sA], 1e9); assert.equal(D.calcul.totaux.pe_capital, 1.55e9);
  assert.equal(D.calcul.totaux.dm_par_categorie["Bâtiments"], 600e6);
});

test("6. prime indicative (paramètres FICTIFS de test)", async () => {
  const c = D.calcul; assert.equal(c.prime_nette, 3897100); assert.equal(c.taxes, 390710); assert.equal(c.prime_totale, 4297810); assert.equal(c.commission, 584565);
  assert.equal(c.par_site[ids.sA], 2284000); assert.equal(c.par_site[ids.sB], 218100);
  assert.equal(D.prime_statut, "simulation");
});

test("7. placement : droits, quotes-parts, contrôle des 100 %", async () => {
  refus(await U.commercial.post(`/api/dossiers/${ids.dossier}/placements`, { compagnie_id: ids.alpha }), 403, "commercial ne place pas");
  ok(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}`, { mode: "coassurance", quittance: "unique" }));
  ids.pA = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/placements`, { compagnie_id: ids.alpha, role: "aperiteur", part_proposee: 50 })).id;
  ids.pB = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/placements`, { compagnie_id: ids.beta, role: "coassureur", part_proposee: 30, commission_pct: 12 })).id;
  ids.pG = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/placements`, { compagnie_id: ids.gamma, role: "coassureur", part_proposee: 20 })).id;
  refus(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/placements/${ids.pB}`, { statut: "accepte", part_acceptee: 30 }), 400, "acceptation sans justificatif");
  refus(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/placements/${ids.pB}`, { part_proposee: 130 }), 400);
  const d = ok(await U.gestionnaire.get(`/api/dossiers/${ids.dossier}`));
  assert.equal(d.coassurance.placement_complet, false); assert.equal(d.coassurance.sections[0].en_attente, 3); assert.equal(d.simulation.sections[0].total, 100);
});

test("workflow : brouillon → consultation → offres reçues ; blocages avant accords", async () => {
  ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "consultation" }));
  ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "offres_recues" }));
  const r = refus(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "accords_obtenus" }), 409);
  assert.ok(r.details.some(m => m.includes("100 %"))); assert.ok(r.details.some(m => m.includes("simulation")));
  const r2 = refus(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "accords_obtenus" }), 409);
  assert.ok(r2.details.some(m => m.includes("validateur")));
});

test("partenaire assureur : accès limité à sa compagnie, sans commissions", async () => {
  const d = ok(await U.alpha.get(`/api/dossiers/${ids.dossier}`));
  assert.ok(d.placements.every(p => p.compagnie_id === ids.alpha)); assert.equal(d.calcul.commission, undefined); assert.equal(d.client.ifu, undefined);
  assert.ok(d.coassurance.sections[0].lignes.every(l => l.compagnie_id === ids.alpha && l.commission === undefined));
  refus(await U.alpha.put(`/api/dossiers/${ids.dossier}/placements/${ids.pB}`, { statut: "accepte", part_acceptee: 30, justificatif: "x", date_confirmation: today }), 403, "réponse pour une autre compagnie");
  ok(await U.alpha.put(`/api/dossiers/${ids.dossier}/placements/${ids.pA}`, { statut: "accepte", part_acceptee: 50, justificatif: "Lettre d'acceptation ALPHA FICTIVE n°1", date_confirmation: today, role: "coassureur" }));
  const pa = db.one("SELECT role FROM placements WHERE id=?", ids.pA); assert.equal(pa.role, "aperiteur", "le partenaire ne peut pas changer son rôle");
  refus(await U.alpha.get("/api/clients"), 403); refus(await U.alpha.post(`/api/dossiers/${ids.dossier}/documents`, { type: "projet_police" }), 403);
  const autre = ok(await U.commercial.post("/api/dossiers", { client_id: ids.client, date_effet: today, date_echeance: plusJours(365) })).id;
  refus(await U.alpha.get(`/api/dossiers/${autre}`), 403, "dossier sans placement chez Alpha");
  assert.ok(!(ok(await U.alpha.get("/api/dossiers"))).some(x => x.id === autre));
});

test("placement incomplet puis complet ; prime négociée avec séparation des tâches ; accords obtenus", async () => {
  ok(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/placements/${ids.pB}`, { statut: "accepte", part_acceptee: 30, justificatif: "Courriel BETA FICTIF du jour", date_confirmation: today }));
  ok(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/placements/${ids.pG}`, { statut: "accepte", part_acceptee: 15, justificatif: "Courriel GAMMA FICTIF", date_confirmation: today }));
  let d = ok(await U.gestionnaire.get(`/api/dossiers/${ids.dossier}`)); assert.equal(d.coassurance.sections[0].etat, "incomplet"); assert.equal(d.coassurance.sections[0].total, 95);
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "placement_incomplet" }));
  ok(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/placements/${ids.pG}`, { part_acceptee: 20 }));
  ok(await U.technique.post(`/api/dossiers/${ids.dossier}/prime/negocier`, { montant: 3800000, justification: "Offre négociée avec l'apériteur (FICTIF)" }));
  refus(await U.technique.post(`/api/dossiers/${ids.dossier}/prime/valider`), 403, "le responsable technique ne valide pas");
  ok(await U.admin.post(`/api/dossiers/${ids.dossier}/prime/negocier`, { montant: 3800000, justification: "Offre négociée (FICTIF)" }));
  refus(await U.admin.post(`/api/dossiers/${ids.dossier}/prime/valider`), 403, "auteur ≠ validateur");
  ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/prime/valider`));
  refus(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/prime/accepter`, {}), 400, "référence d'accord requise");
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/prime/accepter`, { reference: "Offre ALPHA FICTIVE réf. OF-2026-01" }));
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/reversements`, { compagnie_id: ids.alpha, montant: 1000000, date: today, reference: "VIR-FICTIF-1" }));
  d = ok(await U.gestionnaire.get(`/api/dossiers/${ids.dossier}`));
  assert.equal(d.calcul.prime_nette, 3800000); assert.equal(d.calcul.prime_totale, 4191000); assert.equal(d.coassurance.placement_complet, true);
  const c = Object.fromEntries(d.coassurance.compagnies.map(x => [x.compagnie_id, x]));
  assert.deepEqual([c[ids.alpha].prime, c[ids.beta].prime, c[ids.gamma].prime], [1900000, 1140000, 760000]);
  assert.deepEqual([c[ids.alpha].a_reverser, c[ids.beta].a_reverser, c[ids.gamma].a_reverser], [1815500, 1117500, 722200]);
  assert.equal(c[ids.alpha].solde, 815500);
  ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "accords_obtenus", commentaire: "Accords écrits vérifiés" }));
  refus(await U.commercial.put(`/api/dossiers/${ids.dossier}/garanties`, { code: "INC", taux: 2 }), 409, "données techniques figées après accords");
});

test("8. projet de police PDF / Word : contenu, filigrane, absence de commissions, versions", async () => {
  ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "projet_police" }));
  const r = refus(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "attente_signature" }), 409); assert.ok(r.details.some(m => m.includes("projet de police")));
  const doc1 = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/documents`, { type: "projet_police", format: "pdf" }));
  const doc2 = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/documents`, { type: "projet_police", format: "pdf" }));
  assert.equal(doc1.version, 1); assert.equal(doc2.version, 2); assert.equal(doc1.statut, "projet");
  const pdf = await U.commercial.get(`/api/documents/${doc2.id}/telecharger`); assert.equal(pdf.status, 200); assert.equal(pdf.body.subarray(0, 5).toString(), "%PDF-");
  ids.docPdf = doc2.id;
  if (aPdftotext) {
    const t = pdfTexte(pdf.body);
    for (const s of ["PROJET DE POLICE D'ASSURANCE", "Sommaire", "PROJET — NON CONTRACTUEL", "3. Identification des parties", "6. Sites assurés", "8. Biens et capitaux assurés", "9. Garanties souscrites", "19. Prime, taxes et conditions de paiement", "20. Tableau de coassurance", "24. Signatures des parties habilitées", "Usine principale (FICTIF)", "1 150 000 000 FCFA", "1 550 000 000 FCFA", "3 800 000 FCFA", "4 191 000 FCFA", "ALPHA ASSURANCES IARD (FICTIF)", "Apériteur", "n'est pas une compagnie d'assurance", "Page 1 /"])
      assert.ok(t.includes(s), `PDF : « ${s} » absent`);
    assert.ok(!/commission/i.test(t.replace(/Commission/g, "")) || !t.includes("570 000"), "aucune commission dans le document client");
    assert.ok(!t.includes("585 000") && !t.includes("535 800") && !t.toLowerCase().includes("commission de courtage"), "commissions absentes du projet de police");
    assert.ok(t.includes("Agrément non justifié"), "agrément non justifié de GAMMA signalé");
    const pages = (t.match(/Page \d+ \/ (\d+)/) || [])[1]; assert.ok(+pages >= 5, "pagination");
    fs.writeFileSync(path.join(DIR, "projet_police.txt"), t);
  }
  const w = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/documents`, { type: "projet_police", format: "doc" }));
  const word = await U.commercial.get(`/api/documents/${w.id}/telecharger`); const html = word.body.toString("utf8");
  assert.ok(html.includes("urn:schemas-microsoft-com:office:word") && html.includes("PROJET — NON CONTRACTUEL") && html.includes("Tableau de coassurance"));
  const ap = await U.commercial.get(`/api/dossiers/${ids.dossier}/apercu/projet_police`); assert.ok(ap.body.toString().includes("Aperçu avant téléchargement"));
  const fi = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/documents`, { type: "fiche_interne", format: "pdf" }));
  if (aPdftotext) { const t = pdfTexte((await U.gestionnaire.get(`/api/documents/${fi.id}/telecharger`)).body); assert.ok(t.includes("570 000 FCFA") && t.includes("DOCUMENT INTERNE")); }
  refus(await U.alpha.get(`/api/documents/${fi.id}/telecharger`), 403, "fiche interne interdite au partenaire");
  refus(await U.commercial.post(`/api/dossiers/${ids.dossier}/documents`, { type: "police_definitive" }), 409, "pas de police définitive avant vigueur");
  ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/documents`, { type: "tableau_coassurance", format: "pdf" }));
});

test("signatures (pouvoirs vérifiés), paiement, conformité CIMA, mise en vigueur", async () => {
  ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "attente_signature" }));
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/signatures`, { partie: "souscripteur", signataire: "Représentant Fictif", qualite: "Gérant", date: today, reference_document: "Exemplaire signé n°1 (FICTIF)" }));
  const sa = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/signatures`, { partie: "compagnie", compagnie_id: ids.alpha, signataire: "Directeur Technique Fictif Alpha", qualite: "DT", date: today, reference_document: "Exemplaire Alpha", pour_compte_de: [ids.gamma], mandat_reference: "Mandat d'apérition FICTIF" }));
  assert.equal(sa.pouvoir_verifie, true); assert.equal(sa.mandat_verifie, true);
  const sb = ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/signatures`, { partie: "compagnie", compagnie_id: ids.beta, signataire: "Personne non habilitée", date: today, reference_document: "Exemplaire Beta" }));
  assert.equal(sb.pouvoir_verifie, false);
  let r = refus(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "attente_paiement" }), 409);
  assert.ok(r.details.some(m => m.includes("BETA") && m.includes("pouvoir")));
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/signatures`, { partie: "compagnie", compagnie_id: ids.beta, signataire: "Directeur Général Fictif Beta", date: today, reference_document: "Exemplaire Beta" }));
  ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "attente_paiement" }));
  r = refus(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "en_vigueur" }), 409);
  assert.ok(r.details.some(m => m.includes("Paiement"))); assert.ok(r.details.some(m => m.includes("CIMA"))); assert.ok(r.details.some(m => m.includes("formalités")));
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/paiement`, { mode: "paiement", montant: 4000000, date: today, reference: "VIR-FICTIF-2", formalites_ok: true }));
  refus(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/paiement`, { mode: "derogation", justification: "x", reference: "y" }), 403, "dérogation réservée au validateur");
  r = refus(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "en_vigueur" }), 409); assert.ok(r.details.some(m => m.includes("inférieur")));
  ok(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/paiement`, { mode: "paiement", montant: 4191000, date: today, reference: "VIR-FICTIF-2" }));
  const ctr = ok(await U.validateur.get("/api/conformite/controles")); assert.equal(ctr.length, 8);
  refus(await U.gestionnaire.put(`/api/dossiers/${ids.dossier}/conformite/${ctr[0].id}`, { statut: "conforme", commentaire: "x" }), 403);
  refus(await U.validateur.put(`/api/dossiers/${ids.dossier}/conformite/${ctr[0].id}`, { statut: "conforme" }), 400, "justification requise");
  for (const k of ctr) ok(await U.validateur.put(`/api/dossiers/${ids.dossier}/conformite/${k.id}`, { statut: k.article === "Art. 548" ? "non_applicable" : "conforme", commentaire: "Vérification FICTIVE de test" }));
  refus(await U.gestionnaire.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "en_vigueur" }), 409);
  const d = ok(await U.validateur.post(`/api/dossiers/${ids.dossier}/statut`, { vers: "en_vigueur", commentaire: "Toutes conditions réunies" }));
  assert.equal(d.statut, "en_vigueur"); assert.equal(d.verrouille, 1);
  const def = d.documents.find(x => x.type === "police_definitive"); assert.ok(def, "police définitive générée"); assert.equal(def.statut, "definitif");
  if (aPdftotext) { const t = pdfTexte((await U.commercial.get(`/api/documents/${def.id}/telecharger`)).body); assert.ok(t.includes("POLICE D'ASSURANCE") && !t.includes("NON CONTRACTUEL") && t.includes("Pouvoir de signature vérifié")); }
});

test("police définitive verrouillée ; avenant avec reprise des données et prorata ; renouvellement ; alertes", async () => {
  refus(await U.commercial.put(`/api/dossiers/${ids.dossier}/sites/${ids.sA}`, { nom: "Modif silencieuse" }), 409);
  refus(await U.commercial.put(`/api/dossiers/${ids.dossier}`, { conditions_particulieres: "Modif silencieuse" }), 409);
  refus(await U.commercial.post(`/api/dossiers/${ids.dossier}/avenant`, { motif: "Ajout de capital" }), 400, "date d'effet requise");
  const av = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/avenant`, { motif: "Augmentation des stocks (FICTIF)", date_effet: today })).id;
  let a = ok(await U.commercial.get(`/api/dossiers/${av}`));
  assert.equal(a.nature, "avenant"); assert.match(a.numero, /-AV1$/); assert.equal(a.sites.length, 2); assert.equal(a.calcul.totaux.dm_total, 1.15e9);
  assert.equal(a.placements.length, 3); assert.ok(a.placements.every(p => p.statut === "en_attente"));
  const sA2 = a.sites.find(s => s.nom.startsWith("Usine")); const stock = sA2.biens.find(b => b.categorie === "Marchandises et stocks");
  ok(await U.commercial.put(`/api/dossiers/${av}/sites/${sA2.id}/biens/${stock.id}`, { capital_assure: 300e6 }));
  a = ok(await U.commercial.get(`/api/dossiers/${av}`));
  assert.ok(a.prorata_avenant); assert.equal(a.prorata_avenant.prime_parent, 3800000);
  const orig = ok(await U.commercial.get(`/api/dossiers/${ids.dossier}`)); assert.equal(orig.calcul.totaux.dm_total, 1.15e9, "contrat d'origine inchangé");
  const al = ok(await U.commercial.get("/api/alertes")); const x = al.find(z => z.id === ids.dossier); assert.ok(x); assert.equal(x.seuil, 60);
  const rn = ok(await U.commercial.post(`/api/dossiers/${ids.dossier}/renouveler`)).id; const R = ok(await U.commercial.get(`/api/dossiers/${rn}`));
  assert.equal(R.nature, "renouvellement"); assert.equal(R.date_effet.slice(0, 4), String(+today.slice(0, 4) + 1));
});

test("administration : audit, sauvegarde, utilisateurs, paramètres versionnés", async () => {
  const au = ok(await U.validateur.get("/api/audit")); assert.ok(au.some(x => x.action === "workflow.transition") && au.some(x => x.action === "prime.negociee_validee") && au.some(x => x.action === "connexion.echec"));
  refus(await U.commercial.get("/api/audit"), 403);
  const s = ok(await U.admin.post("/api/admin/sauvegarde")); assert.ok(s.taille > 0); refus(await U.gestionnaire.post("/api/admin/sauvegarde"), 403);
  refus(await U.admin.post("/api/utilisateurs", { login: "faible", nom: "F", role: "commercial", mot_de_passe: "123" }), 400);
  ok(await U.admin.post("/api/utilisateurs", { login: "nouveau", nom: "Nouveau", role: "commercial", mot_de_passe: "Provisoire-2026" }));
  const n = await login("nouveau", "Provisoire-2026"); refus(await n.get("/api/dossiers"), 403, "changement de mot de passe obligatoire");
  ok(await n.post("/api/auth/mot-de-passe", { ancien: "Provisoire-2026", nouveau: "Definitif-2026x" })); ok(await n.get("/api/dossiers"));
  refus(await U.technique.put("/api/parametres/tarification", { valeur: { taux_taxe: 5 } }), 400, "justification requise");
  const p = ok(await U.technique.put("/api/parametres/tarification", { valeur: { taux_taxe: 5, frais_police: 0, taux_commission: 10 }, justification: "Test de versionnement (FICTIF)" }));
  assert.equal(p.version, 2);
  const ancien = ok(await U.commercial.get(`/api/dossiers/${ids.dossier}`)); assert.equal(ancien.calcul.taux_taxe, 10, "les dossiers existants gardent la version de paramètres figée");
  refus(await U.commercial.put("/api/parametres/tarification", { valeur: {}, justification: "x" }), 403);
});

test("bibliothèque : une clause validée n'est jamais modifiée en place ; validation justifiée et par une autre personne", async () => {
  const g = ok(await U.technique.post("/api/garanties", { code: "TEST", intitule: "Garantie test (FICTIF)", compagnie_id: ids.alpha, definition: "Texte fictif" }));
  assert.equal(g.statut, "projet");
  refus(await U.validateur.post(`/api/garanties/${g.id}/valider`, {}), 400, "source requise");
  refus(await U.technique.post(`/api/garanties/${g.id}/valider`, { source_document: "x" }), 403);
  const v = ok(await U.validateur.post(`/api/garanties/${g.id}/valider`, { source_document: "CG fictives" })); assert.equal(v.statut, "validee");
  const v2 = ok(await U.technique.put(`/api/garanties/${g.id}`, { definition: "Nouveau texte" })); assert.equal(v2.version, 2); assert.equal(v2.statut, "projet");
  const orig = (ok(await U.technique.get("/api/garanties"))).find(x => x.id === g.id); assert.equal(orig.definition, "Texte fictif"); assert.equal(orig.statut, "validee");
  const imp = ok(await U.technique.post("/api/garanties/import", { garanties: [{ code: "IMP1", intitule: "Importée (FICTIF)", compagnie_id: ids.beta }] }));
  assert.equal((ok(await U.technique.get("/api/garanties"))).find(x => x.id === imp.importees[0]).statut, "projet");
});

test("10. persistance : arrêt puis redémarrage du serveur, dossier rouvert à l'identique", async () => {
  const avant = ok(await U.commercial.get(`/api/dossiers/${ids.dossier}`));
  await arreter(); await demarrer();
  const c = await login("commercial"); const apres = ok(await c.get(`/api/dossiers/${ids.dossier}`));
  for (const k of ["numero", "statut", "verrouille"]) assert.equal(apres[k], avant[k]);
  assert.deepEqual(apres.calcul, avant.calcul); assert.deepEqual(apres.coassurance, avant.coassurance); assert.equal(apres.documents.length, avant.documents.length);
  const pdf = await c.get(`/api/documents/${ids.docPdf}/telecharger`); assert.equal(pdf.status, 200);
  assert.equal(require("crypto").createHash("sha256").update(pdf.body).digest("hex"), pdf.headers.get("x-empreinte-sha256"), "empreinte du document conservée");
});
