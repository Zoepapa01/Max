// Tests de bout en bout : persistance, filtres, doublons, import, prospection, dossiers, droits.
// Usage : node tests/e2e.js <dossier node_modules contenant leaflet/xlsx/jspdf>
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const LIBS = process.argv[2]; const DIST = path.join(__dirname, "..", "dist"); const SHOTS = process.argv[3] || DIST;
const CDN = { "leaflet/1.9.4/leaflet.js": "leaflet/dist/leaflet.js", "xlsx/0.18.5/xlsx.full.min.js": "xlsx/dist/xlsx.full.min.js", "jspdf/2.5.1/jspdf.umd.min.js": "jspdf/dist/jspdf.umd.min.js", "jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js": "jspdf-autotable/dist/jspdf.plugin.autotable.min.js" };
const srv = http.createServer((q, r) => { const f = path.join(DIST, q.url.split("?")[0]); if (fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": f.endsWith(".json") ? "application/json" : "text/html; charset=utf-8" }); r.end(fs.readFileSync(f)); } else { r.writeHead(404); r.end(); } }).listen(8765);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("  ✓", m); } else { fail++; console.log("  ✗", m); } };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.route("https://cdnjs.cloudflare.com/ajax/libs/**", (route) => { const k = route.request().url().split("/ajax/libs/")[1]; route.fulfill({ path: path.join(LIBS, CDN[k]), contentType: "application/javascript" }); });
  await ctx.route("https://fonts.googleapis.com/**", r => r.fulfill({ body: "", contentType: "text/css" }));
  await ctx.addInitScript({ path: path.join(__dirname, "mock-claude.js") });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", e => errors.push(e.message + " | " + (e.stack || "").split("\n").slice(1, 4).join(" "))); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const URL = "http://localhost:8765/test.html";
  await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("mock:role", "admin"); }); await page.goto(URL + "#annuaire");
  await page.waitForSelector("text=L'annuaire est vide");
  console.log("Annuaire vide"); ok(true, "état vide affiché sans fausse entreprise");

  console.log("Création d'une fiche");
  await page.click("[data-act=new-entreprise] >> nth=0");
  await page.fill("#ef-rs", "TEST Alpha Transit SARL"); await page.fill("#ef-act", "Transit");
  await page.selectOption("#ef-sect", "Transport et logistique"); await page.fill("#ef-tel", "+229 01 97 00 00 01");
  await page.fill("#ef-ifu", "123"); await page.fill("#ef-src", "Saisie de test");
  await page.click("#ef-save"); await page.waitForTimeout(200);
  ok(await page.isVisible("text=L'IFU doit comporter 13 chiffres."), "validation IFU 13 chiffres");
  await page.fill("#ef-ifu", "3202400000001"); await page.fill("#ef-quart", "Cadjèhoun"); await page.fill("#ef-lat", "6.355"); await page.fill("#ef-lon", "2.39");
  await page.click("#ef-save"); await page.waitForSelector("h1:has-text('TEST Alpha Transit SARL')");
  ok(page.url().includes("#fiche-"), "fiche créée et ouverte");

  console.log("Import CSV avec doublon");
  const csv = "Raison sociale;Activité;Commune;Quartier;Téléphone;IFU;Latitude;Longitude\nTEST Beta Pharmacie;Pharmacie;Porto-Novo;Ouando;+229 01 66 00 00 02;;6.49;2.62\nTEST Gamma Hôtel;Hôtel;Cotonou;Haie Vive;0197000003;;6.36;2.40\nTEST ALPHA TRANSIT;Transit;Cotonou;;97000001;;;\n";
  fs.writeFileSync("/tmp/claude-imp.csv", csv);
  await page.goto(URL + "#import"); await page.setInputFiles("#imp-file", "/tmp/claude-imp.csv");
  await page.waitForSelector("text=2. Vérifier");
  ok(await page.isVisible(".pill:has-text('Nouvelle : 2')"), "2 nouvelles fiches détectées");
  ok(await page.locator(".pill:has-text('Doublon')").filter({ hasText: /certain : 0|probable : 1|certain : 1/ }).count() > 0, "doublon (même téléphone, format 8/10 chiffres) signalé");
  ok((await page.inputValue("#map-raisonSociale")) === "Raison sociale" && (await page.inputValue("#map-telephone")) === "Téléphone", "correspondance automatique des colonnes");
  await page.click("[data-act=imp-run]"); await page.waitForSelector("text=terminé");
  await page.goto(URL + "#annuaire"); await page.waitForSelector("#ann-count");
  ok((await page.textContent("#ann-count")).startsWith("3 entreprises"), "3 entreprises dans l'annuaire (doublon écarté)");

  console.log("Import GeoJSON OpenStreetMap");
  const gj = { type: "FeatureCollection", features: [{ type: "Feature", id: "node/1", properties: { "@id": "node/1", name: "TEST Delta Banque", amenity: "bank", phone: "+229 21 00 00 04" }, geometry: { type: "Point", coordinates: [2.42, 6.37] } }] };
  fs.writeFileSync("/tmp/claude-osm.geojson", JSON.stringify(gj));
  await page.goto(URL + "#import"); await page.setInputFiles("#imp-file", "/tmp/claude-osm.geojson"); await page.waitForSelector("text=Format reconnu");
  await page.click("[data-act=imp-run]"); await page.waitForSelector("text=terminé");
  const delta = await page.evaluate(() => [...S.entreprises.values()].find(e => e.raisonSociale === "TEST Delta Banque"));
  ok(delta && delta.secteur === "Banque, finance et assurance" && delta.ville === "Cotonou" && delta.licence.includes("ODbL") && delta.id === "osm-node-1", "OSM : secteur, commune, licence et identifiant stable");

  console.log("Filtres et recherche");
  await page.goto(URL + "#annuaire"); await page.fill("#f-q", "pharma"); await page.waitForTimeout(400);
  ok((await page.textContent("#ann-count")).startsWith("1 entreprise"), "recherche plein texte « pharma »");
  await page.fill("#f-q", "0197000003"); await page.waitForTimeout(400);
  ok((await page.textContent("#ann-count")).startsWith("1 entreprise"), "recherche par téléphone");
  await page.fill("#f-q", ""); await page.waitForTimeout(300); await page.selectOption("#f-ville", "Porto-Novo"); await page.waitForTimeout(300);
  ok((await page.textContent("#ann-count")).startsWith("1 entreprise"), "filtre ville Porto-Novo");
  await page.selectOption("#f-ville", ""); await page.selectOption("#f-secteur", "Transport et logistique"); await page.waitForTimeout(300);
  ok((await page.textContent("#ann-count")).startsWith("1 entreprise"), "filtre secteur");
  await page.click("[data-act=reset-filters]"); await page.waitForTimeout(200);

  console.log("Persistance après rechargement");
  await page.reload(); await page.waitForFunction(() => S.loaded.entreprises && document.querySelector("#ann-count")?.textContent.startsWith("4"), null, { timeout: 5000 }).catch(() => {});
  ok((await page.textContent("#ann-count")).startsWith("4 entreprises"), "les 4 fiches sont relues depuis la base après rechargement");

  console.log("Prospection");
  const alphaId = await page.evaluate(() => [...S.entreprises.values()].find(e => e.raisonSociale.startsWith("TEST Alpha")).id);
  await page.goto(URL + "#fiche-" + alphaId); await page.click("[data-act=fiche-tab][data-t=prospection]");
  await page.selectOption("#pr-statut", "interesse"); await page.fill("#pr-potentiel", "2500000"); await page.click("#pr-form button[type=submit]");
  await page.waitForSelector("text=Suivi enregistré.");
  await page.click("[data-act=new-activite] >> nth=0"); await page.selectOption("#af-type", "rdv");
  await page.fill("#af-objet", "Visite de l'entrepôt"); const d = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.fill("#af-date", d + "T10:00"); await page.fill("#af-relance", d); await page.selectOption("#af-statut", "rdv_fixe");
  await page.click("#af-save"); await page.waitForSelector("text=Activité enregistrée.");
  await page.goto(URL + "#agenda"); await page.waitForSelector("text=Demain");
  ok(await page.isVisible("text=Visite de l'entrepôt"), "rendez-vous visible dans l'agenda");
  ok(await page.evaluate(id => S.prospects.get(id).statut === "rdv_fixe", alphaId), "statut passé à « Rendez-vous fixé »");

  console.log("Proposition d'e-mail avec validation humaine");
  const betaId = await page.evaluate(() => [...S.entreprises.values()].find(e => e.raisonSociale.startsWith("TEST Beta")).id);
  await page.goto(URL + "#fiche-" + betaId); await page.click("[data-act=draft-email]");
  ok((await page.inputValue("#em-corps")).includes("TEST Beta Pharmacie") === false && (await page.inputValue("#em-sujet")).includes("TEST Beta Pharmacie"), "modèle personnalisé avec la raison sociale");
  await page.click("#em-validate"); ok(await page.isVisible("text=Cochez la case de relecture"), "validation refusée sans relecture");
  await page.check("#em-ok"); await page.click("#em-validate"); await page.waitForSelector("text=E-mail validé");
  ok(await page.evaluate(id => [...S.activites.values()].some(a => a.entrepriseId === id && a.type === "email" && a.emailStatut), betaId), "e-mail journalisé comme validé (non envoyé)");
  await page.click("[data-close] >> nth=0");

  console.log("Refus de prospection");
  const gammaId = await page.evaluate(() => [...S.entreprises.values()].find(e => e.raisonSociale.startsWith("TEST Gamma")).id);
  await page.goto(URL + "#fiche-" + gammaId); await page.click("[data-act=fiche-tab][data-t=prospection]");
  await page.click("[data-act=optout-on]"); await page.fill("#oo-motif", "Refus au téléphone"); await page.click("#oo-ok"); await page.waitForSelector("text=Refus de prospection enregistré.");
  await page.waitForTimeout(300);
  ok(await page.isDisabled("[data-act=draft-email]"), "proposition d'e-mail bloquée après refus");

  console.log("Dossier d'assurance");
  await page.goto(URL + "#fiche-" + alphaId); await page.click("[data-act=new-dossier] >> nth=0");
  await page.click("#nd-ok"); ok(await page.isVisible("text=Sélectionnez au moins une branche"), "au moins une branche exigée");
  await page.check("input[name=branches][value=transport]"); await page.check("input[name=branches][value=flotte]"); await page.click("#nd-ok");
  await page.waitForSelector("text=Questionnaire — Transport de marchandises");
  ok(await page.isVisible("dd:has-text('3202400000001')"), "IFU repris automatiquement de la fiche");
  ok((await page.inputValue("#dx-prime")) === "2500000", "potentiel repris comme prime estimée");
  await page.fill("#q-transport-2", "Port de Cotonou → Niamey");
  await page.click("[data-act=rp-add][data-k=capitaux]"); await page.fill("#rp-capitaux-0-libelle", "Camions (5)"); await page.fill("#rp-capitaux-0-montant", "150000000");
  await page.click("[data-act=rp-add][data-k=sinistres]"); await page.fill("#rp-sinistres-0-nature", "Accident sur RNIE 2");
  ok((await page.inputValue("#q-transport-2")) === "Port de Cotonou → Niamey", "saisie conservée après ajout de lignes");
  await page.click("[data-act=save-dossier] >> nth=0"); await page.waitForSelector("text=Dossier enregistré.");
  const dosId = await page.evaluate(() => [...S.dossiers.keys()][0]);
  await page.reload(); await page.waitForSelector("text=Questionnaire — Transport de marchandises");
  ok((await page.inputValue("#q-transport-2")) === "Port de Cotonou → Niamey" && (await page.inputValue("#rp-capitaux-0-montant")) === "150000000", "dossier relu depuis la base après rechargement");
  ok(await page.evaluate(id => S.prospects.get(id).statut === "analyse", alphaId), "prospect passé en « Analyse des besoins »");
  await page.fill("#cx-cie", "Compagnie Test"); await page.fill("#cx-pol", "POL-TEST-001"); await page.fill("#cx-eff", "2026-12-01"); await page.fill("#cx-ech", "2027-11-30"); await page.fill("#cx-prime", "3000000"); await page.fill("#cx-com", "450000");
  await page.click("[data-act=save-dossier] >> nth=0"); await page.waitForSelector("text=l'entreprise est désormais cliente");
  ok(await page.evaluate(id => S.prospects.get(id).statut === "conclu" && S.prospects.get(id).client === true, alphaId), "conversion automatique en client");

  console.log("Tableau de bord");
  await page.goto(URL + "#tableau"); await page.waitForSelector(".kpis");
  const kp = await page.textContent(".kpis");
  ok(kp.includes("Contrats conclus") && /3\s?000\s?000 FCFA/.test(kp.replace(/ | /g, " ")) && /450\s?000 FCFA/.test(kp.replace(/ | /g, " ")), "primes et commissions au tableau de bord");
  await page.screenshot({ path: path.join(SHOTS, "shot-dashboard.png"), fullPage: false });

  console.log("Doublons, carte, exports, journal");
  await page.goto(URL + "#doublons"); await page.waitForSelector("h1");
  await page.goto(URL + "#annuaire"); await page.click("[data-act=ann-mode][data-m=carte]"); await page.waitForTimeout(800);
  ok(await page.locator("#map .leaflet-interactive, #map canvas").count() > 0, "carte affichée avec marqueurs");
  await page.screenshot({ path: path.join(SHOTS, "shot-carte.png") });
  await page.click("[data-act=ann-mode][data-m=liste]");
  await page.click("[data-act=export-annuaire][data-fmt=xlsx]"); await page.click("[data-act=export-annuaire][data-fmt=pdf]"); await page.click("[data-act=export-annuaire][data-fmt=csv]"); await page.waitForTimeout(600);
  const dl = await page.evaluate(() => window.__downloads.map(d => d.filename));
  ok(dl.some(f => f.endsWith(".xlsx")) && dl.some(f => f.endsWith(".pdf")) && dl.some(f => f.endsWith(".csv")), "exports Excel, PDF et CSV produits");
  await page.goto(URL + "#admin"); await page.waitForSelector("text=Journal des modifications");
  ok(await page.locator("td:has-text('conversion en client')").count() > 0, "journal des modifications alimenté");
  await page.click("[data-act=backup]"); await page.waitForSelector("text=Sauvegarde créée.");
  await page.waitForTimeout(400);
  ok(await page.locator("[data-act=backup-dl]").count() === 1, "sauvegarde enregistrée");
  await page.goto(URL + "#prospection"); await page.waitForSelector(".board"); await page.screenshot({ path: path.join(SHOTS, "shot-pipeline.png") });
  await page.goto(URL + "#dossier-" + dosId); await page.waitForSelector("text=Contrat souscrit (Module 5)"); await page.click("[data-act=pdf-dossier]"); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.__downloads.length)) >= 4, "synthèse PDF du dossier produite");


  console.log("Dossier client (kit)");
  await page.goto(URL + "#fiche-" + alphaId); await page.click("[data-act=new-site]"); await page.click("#ns-ok"); await page.waitForSelector("#kit-step");
  ok((await page.inputValue("#k_client_raisonIfu")).includes("3202400000001"), "raison sociale et IFU repris de la fiche");
  await page.fill("#k_client_batiments", "Entrepôt 1 200 m², charpente métallique");
  await page.click("[data-act=kit-step][data-s=biens]"); await page.click("[data-act=kit-row-add][data-t=biens]");
  ok((await page.inputValue("#k_biens_0_code")) === "B-01", "code bien attribué automatiquement");
  await page.fill("#k_biens_0_description", "Chariot élévateur"); await page.fill("#k_biens_0_qte", "2"); await page.fill("#k_biens_0_pu", "12500000"); await page.fill("#k_biens_0_source", "Facture 2025");
  ok((await page.textContent("[data-calc='biens.0.total']")).replace(/\s/g, "") === "25000000", "valeur totale = quantité × valeur unitaire");
  await page.click("[data-act=kit-step][data-s=capitaux]"); await page.click("[data-act=kit-cap-from-biens]"); await page.click("[data-act=kit-cap-pe]");
  ok((await page.textContent("[data-calc='capitaux.0.inventaire']")).replace(/\s/g, "") === "25000000", "valeur d'inventaire reprise dans les capitaux");
  await page.fill("#k_capitaux_0_propose", "30000000");
  ok((await page.textContent("[data-calc='capitaux.0.ecart']")).replace(/\s/g, "") === "+5000000" && await page.isVisible("text=écart de"), "écart calculé et signalé tant qu'il n'est pas justifié");
  await page.fill("#k_capitaux_1_propose", "40000000");
  await page.click("[data-act=kit-step][data-s=consultation]"); await page.click("[data-act=kit-dem-from-cap]");
  ok((await page.textContent("[data-calc='demandes.0.capital']")).replace(/\s/g, "") === "30000000", "capital proposé repris dans la demande de cotation");
  await page.click("[data-act=kit-step][data-s=visite]");
  await page.fill("#k_visite_constats_0_constat", "Absence de mur coupe-feu"); await page.selectOption("#k_visite_constats_0_priorite", "Élevée");
  await page.setInputFiles("input[data-photo-for='C-01']", path.join(SHOTS, "shot-mobile.png")); await page.waitForTimeout(800);
  ok(await page.locator("[data-photos='C-01'] img").count() === 1, "photo compressée et rattachée au constat");
  await page.click("[data-act=kit-step][data-s=offres]");
  await page.click("[data-act=kit-row-add][data-t=synthese]"); await page.fill("#k_offres_synthese_0_assureur", "Assureur A"); await page.fill("#k_offres_synthese_0_prime", "900000");
  await page.click("[data-act=kit-row-add][data-t=synthese]"); await page.fill("#k_offres_synthese_1_assureur", "Assureur B"); await page.fill("#k_offres_synthese_1_prime", "750000");
  await page.click("[data-act=kit-det-fill]"); await page.waitForTimeout(200);
  ok(await page.locator("text=Comparatif par garantie").count() === 1 && await page.isVisible("text=la moins chère"), "comparatif par garantie et meilleure offre");
  await page.waitForTimeout(1800);
  ok((await page.textContent("#kit-save")).startsWith("Enregistré"), "enregistrement automatique");
  await page.click("[data-act=kit-pdf]"); await page.click("[data-act=kit-xlsx]"); await page.waitForTimeout(800);
  const kd = await page.evaluate(() => window.__downloads.map(d => d.filename));
  ok(kd.some(f => /SDT-001_dossier\.pdf$/.test(f)) && kd.some(f => /SDT-001_.*\.xlsx$/.test(f)), "dossier PDF (avec photos) et export Excel");
  await page.screenshot({ path: path.join(SHOTS, "shot-kit-offres.png") });
  await page.reload(); await page.waitForSelector("#kit-step");
  await page.click("[data-act=kit-step][data-s=client]");
  ok((await page.inputValue("#k_client_batiments")).startsWith("Entrepôt 1 200"), "dossier client relu depuis la base après rechargement");
  await page.click("[data-act=kit-step][data-s=capitaux]"); await page.screenshot({ path: path.join(SHOTS, "shot-kit-capitaux.png") });

  console.log("Droits : lecture seule");
  await page.evaluate(() => localStorage.setItem("mock:role", "lecture")); await page.goto(URL + "#annuaire"); await page.reload(); await page.waitForSelector("#ann-count");
  ok(await page.isVisible("text=Accès en lecture seule"), "bandeau lecture seule");
  ok(await page.evaluate(() => S.prospects.size === 0 && S.dossiers.size === 0), "aucune donnée confidentielle lisible");
  await page.goto(URL + "#fiche-" + alphaId); await page.waitForSelector("h1");
  ok(await page.locator("[data-t=prospection]").count() === 0, "onglet prospection masqué");
  console.log("Droits : commercial");
  await page.evaluate(() => localStorage.setItem("mock:role", "commercial")); await page.goto(URL + "#admin"); await page.reload(); await page.waitForSelector("h1");
  ok(await page.isVisible("text=Votre rôle : ") && (await page.locator("h3:text-is('Sauvegardes')").count()) === 0, "commercial : pas d'accès aux paramètres ni aux sauvegardes");

  console.log("Mobile");
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(URL + "#annuaire"); await page.waitForSelector("#ann-count");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!overflow, "pas de défilement horizontal sur smartphone");
  await page.screenshot({ path: path.join(SHOTS, "shot-mobile.png") });
  await page.emulateMedia({ colorScheme: "dark" }); await page.setViewportSize({ width: 1360, height: 900 }); await page.goto(URL + "#fiche-" + alphaId); await page.waitForSelector("h1"); await page.screenshot({ path: path.join(SHOTS, "shot-fiche-sombre.png") });

  console.log("\nErreurs console :", errors.length ? errors : "aucune");
  console.log(`\n${pass} réussis, ${fail} échoués`);
  await browser.close(); srv.close(); process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
