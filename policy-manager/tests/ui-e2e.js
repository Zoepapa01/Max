/* Test de bout en bout de l'interface (Playwright) : parcours V1 complet avec données FICTIVES.
   Usage : node tests/ui-e2e.js [dossier_captures]   (nécessite le paquet « playwright » et Chromium) */
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert/strict"), { execFileSync } = require("child_process");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "tpm-ui-")); process.env.TPM_DATA_DIR = DIR; process.env.TPM_ENV = "test";
const OUT = path.resolve(process.argv[2] || path.join(DIR, "captures")); fs.mkdirSync(OUT, { recursive: true });
const { chromium, devices } = require("playwright");
const { creerServeur } = require("../src/app");
const MDP = require("../src/seed").MDP_DEMO;
const etapes = []; const ok = m => { etapes.push(m); console.log("✔", m); };

(async () => {
  const { srv } = creerServeur(); await new Promise(r => srv.listen(0, "127.0.0.1", r)); const BASE = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); const erreurs = []; p.on("pageerror", e => erreurs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !m.text().includes("401")) erreurs.push(m.text()); });
  const shot = async (nom, page = p) => { await page.screenshot({ path: path.join(OUT, nom + ".png"), fullPage: true }); };
  const login = async (l, page = p) => { await page.goto(BASE + "/"); await page.waitForSelector("#login-form"); await page.fill("#f_login", l); await page.fill("#f_mot_de_passe", MDP); await page.click("#login-form button[type=submit]"); await page.waitForSelector("nav.side"); };
  const logout = async () => { await p.click("[data-act=logout]"); await p.waitForSelector("#login-form"); };
  const attendre = async () => { await p.waitForLoadState("networkidle"); await p.waitForTimeout(150); };
  const modalOk = async sel => { await p.click(sel); await p.waitForSelector("#modal", { state: "hidden" }); await attendre(); };
  const onglet = async (id, t) => { await p.goto(`${BASE}/#/dossiers/${id}/${t}`); await p.waitForSelector("#onglet"); await attendre(); };

  // 1. Client
  await login("commercial"); await shot("01-tableau-de-bord"); ok("Connexion (commercial)");
  await p.goto(BASE + "/#/clients/nouveau"); await p.waitForSelector("#f-client");
  await p.fill("#f_raison_sociale", "BRASSERIE FICTIVE DU LITTORAL SA (FICTIF)"); await p.selectOption("#f_forme_juridique", "SA"); await p.fill("#f_ifu", "3201900000000"); await p.fill("#f_ville", "Cotonou"); await p.fill("#f_activite_principale", "Production de boissons"); await p.fill("#f_chiffre_affaires", "1200000000");
  await p.click("#f-client button[type=submit]"); await p.waitForURL(/#\/clients\/\d+$/); await attendre();
  const clientId = p.url().split("/").pop(); ok("1. Création d'un client");
  // 2. Dossier
  await p.click("[data-act=nouveau-dossier]"); await p.waitForSelector("#f-nd"); await modalOk("[data-act=nouveau-dossier-ok]");
  await p.waitForURL(/#\/dossiers\/\d+$/); const id = p.url().split("/").pop(); ok(`Création du dossier ${id} pour le client ${clientId}`);
  // 4. Garanties
  await onglet(id, "garanties");
  for (const c of ["INC", "VOL", "PE"]) { await p.selectOption("#g-add", c); await p.click("[data-act=g-add]"); await attendre(); }
  for (const [c, t] of [["INC", "1"], ["VOL", "2"], ["PE", "0.5"]]) await p.fill(`tr[data-code="${c}"] [data-f=taux]`, t);
  await p.fill(`tr[data-code="INC"] [data-f=franchise]`, "200 000 FCFA (FICTIF)"); await p.fill(`tr[data-code="VOL"] [data-f=sous_limite]`, "Espèces 500 000 FCFA (FICTIF)");
  await p.click("[data-act=g-sauver]"); await attendre(); await shot("02-garanties"); ok("4-5. Sélection des garanties, taux, franchises et limites");
  // 2-3. Sites et biens
  await onglet(id, "sites");
  for (const [nom, ville] of [["Usine de Cotonou (FICTIF)", "Cotonou"], ["Dépôt de Porto-Novo (FICTIF)", "Porto-Novo"]]) { await p.click("main [data-act=site]:not([data-id])"); await p.fill("#f_nom", nom); await p.fill("#f_ville", ville); await p.fill("#f_gps_lat", "6.37"); await p.fill("#f_gps_lon", "2.42"); await modalOk("[data-act=site-ok]"); }
  const sites = await p.$$eval(".site-card [data-act=bien]", els => els.map(e => e.dataset.site)); assert.equal(sites.length, 2);
  const ajoutBien = async (site, cat, cap, gars) => { await p.click(`.site-card [data-act=bien][data-site="${site}"]:not([data-id])`); await p.fill("#f_categorie", cat); await p.fill("#f_capital_assure", String(cap)); for (const g of ["INC", "VOL"]) { const cb = p.locator(`#f-bien input[name=garanties][value=${g}]`); if (gars.includes(g)) await cb.check(); else await cb.uncheck(); } await modalOk("[data-act=bien-ok]"); };
  await ajoutBien(sites[0], "Bâtiments", 400000000, ["INC"]); await ajoutBien(sites[0], "Marchandises et stocks", 60000000, ["INC", "VOL"]); await ajoutBien(sites[1], "Marchandises et stocks", 40000000, ["INC", "VOL"]); await ajoutBien(sites[1], "Cuves de fermentation (catégorie libre)", 0, ["INC"]);
  await shot("03-sites-et-biens"); ok("2-3. Deux sites assurés, biens et capitaux (catégorie libre incluse)");
  const totalTxt = await p.textContent(".panel table.t tr.tot"); assert.ok(totalTxt.includes("500 000 000"), "total DM du contrat"); ok("Totaux par site, catégorie et contrat : 500 000 000 FCFA");
  // Pertes d'exploitation
  await onglet(id, "pe"); await p.fill("#f_chiffre_affaires", "1200000000"); await p.fill("#f_charges_variables", "600000000"); await p.fill("#f_duree_indemnisation_mois", "12");
  assert.ok((await p.textContent("#pe-res")).includes("600 000 000"), "aperçu du capital PE en direct"); await p.click("[data-act=pe-ok]"); await attendre(); ok("Pertes d'exploitation : capital 600 000 000 FCFA (base distincte)");
  // 6. Tarification
  await onglet(id, "tarification"); const tar = await p.textContent("#onglet"); await shot("04-tarification");
  for (const s of ["1 000 000 FCFA", "101 000 FCFA", "1 111 000 FCFA", "150 000 FCFA", "Simulation interne"]) assert.ok(tar.includes(s), "tarification : " + s);
  ok("6. Prime indicative : nette 1 000 000, taxes 101 000, TTC 1 111 000, commission 150 000 (paramètres FICTIFS)");
  // 10. Workflow : consultation
  await onglet(id, "synthese"); await p.click("[data-act=transition][data-vers=consultation]"); await modalOk("[data-act=transition-ok]");
  assert.ok((await p.textContent(".tete")).includes("Consultation des assureurs")); ok("10. Workflow : Brouillon → Consultation des assureurs");
  await p.click("[data-act=transition][data-vers=offres_recues]"); await modalOk("[data-act=transition-ok]"); ok("10. Workflow : → Offres reçues");
  await logout();
  // 7. Placement (gestionnaire)
  await login("gestionnaire"); await onglet(id, "placement");
  await p.selectOption("#f_mode", "coassurance"); await p.click("[data-act=mode-ok]"); await attendre();
  const ajoutPl = async (cie, role, part, accepte) => { await p.click("[data-act=pl][data-section=GLOBAL]"); await p.selectOption("#f_compagnie_id", { label: cie }); await p.selectOption("#f_role", role); await p.fill("#f_part_proposee", String(part)); if (accepte) { await p.selectOption("#f_statut", "accepte"); await p.fill("#f_part_acceptee", String(part)); await p.fill("#f_justificatif", "Courriel d'accord FICTIF"); await p.fill("#f_date_confirmation", new Date().toISOString().slice(0, 10)); } await modalOk("[data-act=pl-ok]"); };
  await ajoutPl("ALPHA ASSURANCES IARD (FICTIF)", "aperiteur", 60, true); await ajoutPl("BETA ASSURANCES (FICTIF)", "coassureur", 40, false);
  let pl = await p.textContent("#onglet"); assert.ok(pl.includes("Placement incomplet") && pl.includes("En attente")); await shot("05-placement-incomplet"); ok("7. Placement incomplet et accord en attente affichés distinctement");
  await p.click(".panel tr:has-text('BETA') [data-act=pl]"); await p.selectOption("#f_statut", "accepte"); await p.fill("#f_part_acceptee", "40"); await p.fill("#f_justificatif", "Lettre BETA FICTIVE"); await p.fill("#f_date_confirmation", new Date().toISOString().slice(0, 10)); await modalOk("[data-act=pl-ok]");
  pl = await p.textContent("#onglet"); assert.ok(pl.includes("Placement complet")); assert.ok(pl.includes("600 000 FCFA") && pl.includes("400 000 FCFA"), "quotes-parts de prime 60/40"); await shot("06-placement-coassurance"); ok("7. Coassurance 60 % / 40 % : placement complet, quotes-parts de prime 600 000 / 400 000 FCFA");
  // 8. Projet de police
  await onglet(id, "documents"); await p.click("[data-act=apercu][data-type=projet_police]"); const fr = p.frameLocator("iframe.apercu");
  await fr.locator("text=PROJET — NON CONTRACTUEL").first().waitFor(); const ap = await fr.locator("body").textContent();
  assert.ok(ap.includes("Tableau de coassurance") && ap.includes("BRASSERIE FICTIVE") && !ap.includes("Commission")); await shot("07-apercu-police"); ok("8. Aperçu avant téléchargement (filigrane, coassurance, sans commission)");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#modal [data-act=doc][data-format=pdf]")]); const fpdf = path.join(OUT, "projet-de-police.pdf"); await dl.saveAs(fpdf);
  try { const t = execFileSync("pdftotext", ["-layout", fpdf, "-"]).toString(); for (const s of ["PROJET DE POLICE D'ASSURANCE", "Sommaire", "PROJET — NON CONTRACTUEL", "Usine de Cotonou (FICTIF)", "1 111 000 FCFA", "ALPHA ASSURANCES IARD (FICTIF)", "24. Signatures des parties habilitées"]) assert.ok(t.includes(s), "PDF : " + s); assert.ok(!t.includes("150 000 FCFA"), "commission absente"); ok("8. Projet de police PDF téléchargé et vérifié (" + (t.match(/Page 1 \/ (\d+)/) || [])[1] + " pages)"); } catch (e) { if (e.code === "ENOENT") ok("8. PDF téléchargé (pdftotext indisponible pour vérifier le texte)"); else throw e; }
  await attendre(); assert.ok((await p.textContent("#onglet")).includes("Projet de police")); await shot("08-documents");
  // 9. Persistance
  await p.reload(); await p.waitForSelector("#onglet"); await onglet(id, "placement"); assert.ok((await p.textContent("#onglet")).includes("Placement complet")); ok("9. Dossier rouvert après rechargement : données conservées");
  await logout();
  // Droits : partenaire assureur
  await login("alpha"); await p.goto(BASE + "/#/dossiers"); await attendre(); assert.ok((await p.textContent("main")).includes("BRASSERIE")); await onglet(id, "placement");
  const vp = await p.textContent("#onglet"); assert.ok(vp.includes("ALPHA") && !vp.includes("BETA ASSURANCES") && !vp.includes("Commission")); await shot("09-vue-partenaire-assureur");
  assert.equal(await p.locator("nav.side a[href='#/clients']").count(), 0); ok("Droits : le partenaire Alpha ne voit que sa participation, sans commissions ni annuaire clients");
  await logout();
  // Mobile et tablette
  for (const [nom, dev] of [["iphone", devices["iPhone 13"]], ["tablette", { viewport: { width: 800, height: 1280 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const c2 = await b.newContext({ ...dev }); const m = await c2.newPage(); await login("gestionnaire", m);
    await m.goto(`${BASE}/#/dossiers/${id}/synthese`); await m.waitForSelector("#onglet"); await m.waitForLoadState("networkidle");
    const sw = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(sw <= 1, `${nom} : pas de défilement horizontal de page (${sw}px)`);
    await shot(`10-${nom}-synthese`, m); await m.goto(`${BASE}/#/dossiers/${id}/placement`); await m.waitForSelector("#onglet"); await m.waitForLoadState("networkidle"); await shot(`11-${nom}-placement`, m); await c2.close();
  }
  ok("Affichage smartphone (iPhone) et tablette sans débordement horizontal");
  const man = await (await fetch(BASE + "/manifest.webmanifest")).json(); assert.equal(man.display, "standalone"); const swr = await fetch(BASE + "/sw.js"); assert.equal(swr.status, 200); ok("PWA : manifeste et service worker servis");
  assert.deepEqual(erreurs, [], "aucune erreur JavaScript"); ok("Aucune erreur JavaScript dans la console");
  await b.close(); srv.close(); fs.writeFileSync(path.join(OUT, "resultats.txt"), etapes.map(e => "✔ " + e).join("\n") + "\n");
  console.log(`\n${etapes.length} étapes réussies. Captures : ${OUT}`); process.exit(0);
})().catch(e => { console.error("✘", e.message); process.exit(1); });
