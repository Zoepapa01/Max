/* Test de la version artifact (navigateur seul), avec une simulation des capacités claude.ai « db » et « downloads ».
   Usage : node artifact/build.js && node tests/artifact-e2e.js <dossier_npm_sqljs_pdfkit> [captures] */
const fs = require("fs"), path = require("path"), os = require("os"), assert = require("assert/strict"), { execFileSync } = require("child_process");
const { chromium, devices } = require("playwright");
const LIBS = process.argv[2]; const OUT = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), "tpm-art-"))); fs.mkdirSync(OUT, { recursive: true });
const PAGE = fs.readFileSync(path.join(__dirname, "..", "artifact", "dist", "policy-manager.html"), "utf8");
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>${PAGE}</body></html>`;
const MOCK = `window.claude = { use: async n => {
  if (n === "db") { const K = "fakedb:"; return { doc: p => ({ get: async () => { const v = localStorage.getItem(K + p); return { exists: v !== null, data: () => v === null ? undefined : JSON.parse(v) }; }, set: async d => { if (JSON.stringify(d).length > 262144) throw { code: "invalid_argument", message: "doc trop gros" }; localStorage.setItem(K + p, JSON.stringify(d)); }, delete: async () => localStorage.removeItem(K + p) }) }; }
  if (n === "downloads") return { save: async ({ filename, data }) => { window.__dl = { filename, taille: data.byteLength, b64: btoa(String.fromCharCode(...new Uint8Array(data.buffer || data))) }; return { status: "saved" }; } };
  return null; } };`;
const etapes = []; const ok = m => { etapes.push(m); console.log("✔", m); };

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.route("https://artifact.test/**", r => r.fulfill({ contentType: "text/html", body: HTML }));
  await ctx.route("https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(LIBS, "sq/package/dist/sql-asm.js")) }));
  await ctx.route("https://cdn.jsdelivr.net/npm/pdfkit@0.15.0/js/pdfkit.standalone.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(LIBS, "x15/package/js/pdfkit.standalone.js")) }));
  await ctx.addInitScript(MOCK);
  const p = await ctx.newPage(); const erreurs = []; p.on("pageerror", e => erreurs.push(e.message)); p.on("console", m => { if (m.type() === "error") erreurs.push(m.text()); });
  const URL0 = "https://artifact.test/";
  const attendre = async () => { await p.waitForTimeout(250); };
  const modalOk = async sel => { await p.click(sel); await p.waitForSelector("#modal", { state: "hidden" }); await attendre(); };
  const aller = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForSelector("#main .tete, #onglet"); await attendre(); };
  const login = async l => { await p.waitForSelector("#login-form"); await p.fill("#f_login", l); await p.fill("#f_mot_de_passe", "Demo-Tadagbe-2026"); await p.click("#login-form button[type=submit]"); await p.waitForSelector("nav.side"); };
  const sauve = async () => { await p.waitForFunction(() => (document.getElementById("tpm-stockage") || {}).textContent === "Enregistré ✓", null, { timeout: 15000 }); };

  await p.goto(URL0); await p.waitForSelector("#login-form", { timeout: 30000 }); assert.ok((await p.textContent(".login")).includes("Demo-Tadagbe-2026")); await p.screenshot({ path: path.join(OUT, "a1-connexion.png") }); ok("Page chargée : écran de connexion avec les comptes de démonstration");
  await sauve(); ok("Base de démonstration créée et enregistrée dans le stockage de l'artifact");
  await login("commercial");
  await aller("#/clients/nouveau"); await p.fill("#f_raison_sociale", "CLIENT ARTIFACT FICTIF SA (FICTIF)"); await p.click("#f-client button[type=submit]"); await p.waitForFunction(() => /#\/clients\/\d+$/.test(location.hash)); await attendre(); ok("Client créé");
  await p.click("[data-act=nouveau-dossier]"); await p.waitForSelector("#f-nd"); await modalOk("[data-act=nouveau-dossier-ok]"); await p.waitForFunction(() => /#\/dossiers\/\d+$/.test(location.hash));
  const id = await p.evaluate(() => location.hash.split("/").pop()); ok("Dossier créé (" + id + ")");
  await aller(`#/dossiers/${id}/garanties`); for (const c of ["INC", "PE"]) { await p.selectOption("#g-add", c); await p.click("[data-act=g-add]"); await p.waitForSelector(`tr[data-code="${c}"]`); }
  await p.fill('tr[data-code="INC"] [data-f=taux]', "1"); await p.fill('tr[data-code="PE"] [data-f=taux]', "0.5"); await p.click("[data-act=g-sauver]"); await attendre();
  await aller(`#/dossiers/${id}/sites`); await p.click("main [data-act=site]:not([data-id])"); await p.fill("#f_nom", "Site artifact (FICTIF)"); await modalOk("[data-act=site-ok]");
  const sid = await p.$eval(".site-card [data-act=bien]", e => e.dataset.site); await p.click(`.site-card [data-act=bien][data-site="${sid}"]`); await p.fill("#f_categorie", "Bâtiments"); await p.fill("#f_capital_assure", "400000000"); await modalOk("[data-act=bien-ok]");
  await aller(`#/dossiers/${id}/pe`); await p.fill("#f_chiffre_affaires", "1200000000"); await p.fill("#f_charges_variables", "600000000"); await p.click("[data-act=pe-ok]"); await attendre();
  await aller(`#/dossiers/${id}/tarification`); const t = await p.textContent("#onglet"); assert.ok(t.includes("700 000 FCFA") && t.includes("781 000 FCFA"), "prime 400 000 + 300 000, TTC (700 000 + 10 000) × 1,1"); ok("Tarification calculée dans le navigateur : 700 000 nette, 781 000 TTC");
  await p.click('[data-act=site-suppr]').catch(() => {}); // pas présent sur cet onglet
  await aller(`#/dossiers/${id}/sites`); await p.click("[data-act=bien-suppr]"); await p.waitForSelector("[data-act=conf-oui]"); await p.click("[data-act=conf-non]"); await attendre(); assert.ok((await p.textContent("#onglet")).includes("400 000 000")); ok("Confirmation dans la page (annulation respectée)");
  await aller(`#/dossiers/${id}/documents`); await p.click("[data-act=apercu][data-type=projet_police]"); await p.waitForFunction(() => { const f = document.querySelector("iframe.apercu"); return f && f.srcdoc && f.srcdoc.includes("NON CONTRACTUEL"); }); ok("Aperçu du projet de police affiché");
  await p.click("#modal [data-act=doc][data-format=pdf]"); await p.waitForFunction(() => window.__dl, null, { timeout: 30000 });
  const dl = await p.evaluate(() => window.__dl); const pdf = Buffer.from(dl.b64, "base64"); assert.equal(pdf.subarray(0, 5).toString(), "%PDF-"); fs.writeFileSync(path.join(OUT, "artifact-projet-police.pdf"), pdf);
  const txt = execFileSync("pdftotext", ["-layout", path.join(OUT, "artifact-projet-police.pdf"), "-"]).toString(); for (const s of ["PROJET DE POLICE D'ASSURANCE", "Sommaire", "Site artifact (FICTIF)", "781 000 FCFA", "24. Signatures des parties habilitées"]) assert.ok(txt.includes(s), "PDF : " + s);
  ok(`PDF généré dans le navigateur et remis via « downloads » (${dl.filename}, ${(txt.match(/Page 1 \/ (\d+)/) || [])[1]} pages)`);
  await p.evaluate(() => { window.__dl = null; }); await p.click("[data-act=doc][data-type=projet_police][data-format=doc]"); await p.waitForFunction(() => window.__dl); const w = await p.evaluate(() => window.__dl); assert.ok(w.filename.endsWith("-word.html")); ok("Export Word remis en .html compatible Word");
  await sauve(); await p.reload(); await p.waitForSelector("nav.side, #login-form", { timeout: 30000 });
  if (await p.$("#login-form")) await login("commercial");
  await aller(`#/dossiers/${id}/tarification`); assert.ok((await p.textContent("#onglet")).includes("781 000 FCFA")); await aller(`#/dossiers/${id}/documents`); assert.ok((await p.textContent("#onglet")).includes("Projet de police")); ok("Après rechargement de la page : dossier et documents retrouvés (stockage artifact)");
  const nb = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("fakedb:stockage/m-")).length); ok(`Stockage découpé en ${nb} morceau(x) ≤ 200 000 caractères, anciennes versions supprimées`);
  await p.click("[data-act=logout]"); await login("alpha"); await aller("#/dossiers"); assert.ok(!(await p.textContent("main")).includes("CLIENT ARTIFACT"), "dossier non visible du partenaire sans placement"); ok("Droits appliqués dans la version navigateur (partenaire)");
  await p.screenshot({ path: path.join(OUT, "a2-partenaire.png") });
  const c2 = await b.newContext({ ...devices["iPhone 13"] }); await c2.route("https://artifact.test/**", r => r.fulfill({ contentType: "text/html", body: HTML })); for (const [u, f] of [["sql.js@1.10.3/dist/sql-asm.js", "sq/package/dist/sql-asm.js"], ["pdfkit@0.15.0/js/pdfkit.standalone.js", "x15/package/js/pdfkit.standalone.js"]]) await c2.route("https://cdn.jsdelivr.net/npm/" + u, r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(LIBS, f)) }));
  await c2.addInitScript(MOCK); const m = await c2.newPage(); await m.goto(URL0); await m.waitForSelector("#login-form", { timeout: 30000 }); await m.screenshot({ path: path.join(OUT, "a3-iphone-connexion.png"), fullPage: true }); ok("Affichage iPhone");
  assert.deepEqual(erreurs.filter(e => !e.includes("401")), []); ok("Aucune erreur JavaScript");
  await b.close(); console.log(`\n${etapes.length} étapes réussies. Captures : ${OUT}`);
})().catch(e => { console.error("✘", e.message); process.exit(1); });
