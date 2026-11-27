/* =====================================================================
   Doublons, import, exports, administration (Module 7), feuille de route, démarrage
   ===================================================================== */

/* ---------- Doublons ---------- */
VIEWS.doublons = function () {
  const pairs = allDupPairs();
  const card = e => `<div><a href="#fiche-${esc(e.id)}" class="cell-title">${esc(e.raisonSociale)}</a><div class="cell-sub">${esc([e.activite, e.quartier, e.ville].filter(Boolean).join(" · "))}</div><div class="cell-sub num">${esc([e.telephone, e.ifu && "IFU " + e.ifu, e.rccm].filter(Boolean).join(" · "))}</div><div class="cell-sub">${esc(e.source || "")} · ${e.dateVerification ? "vérifié le " + fmtDate(e.dateVerification) : "non vérifié"}</div></div>`;
  return `<div class="page-head"><div><div class="eyebrow">Module 1</div><h1>Détection des doublons</h1><p class="sub">Rapprochement par IFU, RCCM, téléphone (format à 8 ou 10 chiffres), e-mail, nom normalisé (sans SARL, SA, Ets…) et proximité GPS. La fusion conserve la première fiche et la complète avec les champs vides de la seconde.</p></div></div>
  <div class="panel"><div class="panel-h"><h3>${pairs.length} paire(s) à examiner</h3></div>${pairs.length ? pairs.slice(0, 100).map(p => `<div class="dup-pair">${card(p.a)}${card(p.b)}<div class="stack" style="gap:6px;min-width:180px"><span class="small"><b>Score ${p.score}</b> · ${esc(p.reasons.join(", "))}</span>${S.canWrite ? `<button type="button" class="sm primary" data-act="merge" data-a="${esc(p.a.id)}" data-b="${esc(p.b.id)}">Fusionner dans la 1re</button><button type="button" class="sm" data-act="merge" data-a="${esc(p.b.id)}" data-b="${esc(p.a.id)}">Fusionner dans la 2de</button><button type="button" class="sm ghost" data-act="not-dup" data-k="${esc(p.k)}">Ce ne sont pas des doublons</button>` : ""}</div></div>`).join("") : `<div class="panel-b">${emptyState("Aucun doublon détecté", "L'annuaire ne contient pas de fiches suspectées d'être en double.")}</div>`}</div>`;
};
ACTIONS["merge"] = async d => {
  const a = S.entreprises.get(d.a), b = S.entreprises.get(d.b); if (!a || !b) return;
  if (!await confirmBox("Fusionner les fiches", `La fiche « ${b.raisonSociale} » sera supprimée après avoir complété « ${a.raisonSociale} ». Ses activités, son suivi et ses dossiers seront rattachés à la fiche conservée.`, "Fusionner", false)) return;
  const m = { ...a }; delete m.id;
  for (const [k, v] of Object.entries(b)) if (k !== "id" && (m[k] == null || m[k] === "") && v != null && v !== "") m[k] = v;
  m.sourcesFusionnees = [...(a.sourcesFusionnees || []), { source: b.source, ref: b.sourceRef || b.id, le: today() }];
  if (!await saveDoc("entreprises", a.id, m, "fusion", `${a.raisonSociale} ← ${b.raisonSociale}`)) return;
  for (const act of S.activites.values()) if (act.entrepriseId === b.id) { const x = { ...act, entrepriseId: a.id, entrepriseNom: a.raisonSociale }; delete x.id; await saveDoc("activites", act.id, x, "rattachement", a.raisonSociale, { silentAudit: true }); }
  for (const dos of S.dossiers.values()) if (dos.entrepriseId === b.id) { const x = { ...dos, entrepriseId: a.id }; delete x.id; await saveDoc("dossiers", dos.id, x, "rattachement", a.raisonSociale, { silentAudit: true }); }
  const pb = prospectOf(b.id); if (pb && !prospectOf(a.id)) { const x = { ...pb, entrepriseNom: a.raisonSociale }; delete x.id; await saveDoc("prospects", a.id, x, "rattachement", a.raisonSociale, { silentAudit: true }); }
  if (pb) await S.db.collection("prospects").doc(b.id).delete().catch(() => {});
  await deleteDoc("entreprises", b.id, b.raisonSociale);
  toast("Fiches fusionnées.");
};
ACTIONS["not-dup"] = async d => {
  if (!requireWrite()) return;
  const next = [...S.ignores, d.k];
  try { await S.db.doc("meta/doublons").set({ ignores: next, updatedAt: nowIso() }); S.ignores = new Set(next); logAudit("doublon écarté", { col: "meta", id: "doublons", label: d.k }); render(true); } catch (e) { toast(dbErr(e), true); }
};

/* ---------- Import ---------- */
const FIELDS = [
  ["raisonSociale", "Raison sociale", ["raison sociale", "raison", "nom", "name", "entreprise", "societe", "denomination", "company", "nom commercial"]],
  ["activite", "Activité économique", ["activite", "activity", "objet", "categorie", "category", "type", "metier"]],
  ["secteur", "Secteur d'activité", ["secteur", "sector", "branche", "industrie"]],
  ["adresse", "Adresse", ["adresse", "address", "rue", "localisation"]],
  ["quartier", "Quartier", ["quartier", "arrondissement", "district", "zone"]],
  ["ville", "Commune / ville", ["ville", "commune", "city", "localite", "town"]],
  ["lat", "Latitude", ["latitude", "lat", "y"]],
  ["lon", "Longitude", ["longitude", "lon", "lng", "long", "x"]],
  ["telephone", "Téléphone", ["telephone", "tel", "phone", "mobile", "contact", "numero"]],
  ["email", "E-mail", ["email", "e mail", "mail", "courriel"]],
  ["siteWeb", "Site Internet", ["site", "site web", "website", "web", "url", "internet"]],
  ["responsable", "Responsable", ["responsable", "dirigeant", "gerant", "directeur", "manager", "contact principal", "dg"]],
  ["rccm", "RCCM", ["rccm", "registre", "registre du commerce"]],
  ["ifu", "IFU", ["ifu", "identifiant fiscal", "nif"]],
  ["effectif", "Nombre de salariés", ["effectif", "salaries", "employes", "employees", "nombre de salaries"]],
  ["chiffreAffaires", "Chiffre d'affaires", ["chiffre d affaires", "ca", "revenue", "chiffre"]],
  ["sourceRef", "Référence source", ["reference", "ref", "id", "identifiant", "source id"]],
  ["dateVerification", "Date de vérification", ["date de verification", "verification", "date maj", "mis a jour"]],
];
const OSM_ACT = {
  "shop=supermarket": ["Supermarché", "Commerce et distribution"], "shop=convenience": ["Alimentation générale", "Commerce et distribution"], "shop=hardware": ["Quincaillerie", "Commerce et distribution"], "shop=car": ["Concession automobile", "Commerce et distribution"], "shop=car_repair": ["Garage automobile", "Services aux entreprises"], "shop=car_parts": ["Pièces automobiles", "Commerce et distribution"], "shop=clothes": ["Prêt-à-porter", "Commerce et distribution"], "shop=electronics": ["Électronique", "Commerce et distribution"], "shop=mobile_phone": ["Téléphonie mobile", "Télécoms, informatique et médias"], "shop=bakery": ["Boulangerie", "Agriculture et agro-industrie"], "shop=furniture": ["Ameublement", "Commerce et distribution"], "shop=beauty": ["Institut de beauté", "Services aux entreprises"], "shop=hairdresser": ["Salon de coiffure", "Artisanat"], "shop=cosmetics": ["Cosmétiques", "Commerce et distribution"], "shop=wholesale": ["Commerce de gros", "Commerce et distribution"], "shop=doityourself": ["Matériaux et bricolage", "BTP et immobilier"], "shop=optician": ["Opticien", "Santé et pharmacie"], "shop=computer": ["Informatique", "Télécoms, informatique et médias"], "shop=books": ["Librairie", "Commerce et distribution"], "shop=beverages": ["Boissons", "Commerce et distribution"], "shop=tyres": ["Pneumatiques", "Commerce et distribution"],
  "amenity=bank": ["Banque", "Banque, finance et assurance"], "amenity=microfinance": ["Microfinance", "Banque, finance et assurance"], "amenity=bureau_de_change": ["Bureau de change", "Banque, finance et assurance"], "amenity=pharmacy": ["Pharmacie", "Santé et pharmacie"], "amenity=clinic": ["Clinique", "Santé et pharmacie"], "amenity=hospital": ["Hôpital", "Santé et pharmacie"], "amenity=doctors": ["Cabinet médical", "Santé et pharmacie"], "amenity=dentist": ["Cabinet dentaire", "Santé et pharmacie"], "amenity=restaurant": ["Restaurant", "Hôtellerie, restauration et tourisme"], "amenity=fast_food": ["Restauration rapide", "Hôtellerie, restauration et tourisme"], "amenity=cafe": ["Café", "Hôtellerie, restauration et tourisme"], "amenity=bar": ["Bar", "Hôtellerie, restauration et tourisme"], "amenity=fuel": ["Station-service", "Énergie et carburants"], "amenity=school": ["École", "Éducation et formation"], "amenity=university": ["Université", "Éducation et formation"], "amenity=college": ["Établissement d'enseignement", "Éducation et formation"], "amenity=kindergarten": ["École maternelle", "Éducation et formation"], "amenity=car_rental": ["Location de véhicules", "Transport et logistique"], "amenity=marketplace": ["Marché", "Commerce et distribution"],
  "tourism=hotel": ["Hôtel", "Hôtellerie, restauration et tourisme"], "tourism=guest_house": ["Maison d'hôtes", "Hôtellerie, restauration et tourisme"], "tourism=motel": ["Motel", "Hôtellerie, restauration et tourisme"],
  "office=insurance": ["Assurance", "Banque, finance et assurance"], "office=lawyer": ["Cabinet d'avocats", "Services aux entreprises"], "office=accountant": ["Cabinet comptable", "Services aux entreprises"], "office=company": ["Entreprise", "Services aux entreprises"], "office=logistics": ["Logistique", "Transport et logistique"], "office=telecommunication": ["Télécommunications", "Télécoms, informatique et médias"], "office=it": ["Services informatiques", "Télécoms, informatique et médias"], "office=estate_agent": ["Agence immobilière", "BTP et immobilier"], "office=ngo": ["ONG", "Associations, ONG et institutions"], "office=government": ["Administration", "Associations, ONG et institutions"], "office=construction_company": ["Entreprise de construction", "BTP et immobilier"], "office=financial": ["Services financiers", "Banque, finance et assurance"], "office=travel_agent": ["Agence de voyages", "Hôtellerie, restauration et tourisme"], "office=newspaper": ["Presse", "Télécoms, informatique et médias"],
  "craft=tailor": ["Couture", "Artisanat"], "craft=carpenter": ["Menuiserie", "Artisanat"], "craft=metal_construction": ["Construction métallique", "Industrie et transformation"], "craft=electrician": ["Électricité", "BTP et immobilier"], "craft=plumber": ["Plomberie", "BTP et immobilier"], "craft=welder": ["Soudure", "Artisanat"],
  "industrial=factory": ["Usine", "Industrie et transformation"], "man_made=works": ["Usine", "Industrie et transformation"], "industrial=warehouse": ["Entrepôt", "Transport et logistique"],
};
const OVERTURE_SECT = [[/bank|financ|insur|atm|money/, "Banque, finance et assurance"], [/hotel|restaurant|food|bar|cafe|lodging|tour/, "Hôtellerie, restauration et tourisme"], [/hospital|clinic|pharma|doctor|dentist|health|medical/, "Santé et pharmacie"], [/school|universit|college|education/, "Éducation et formation"], [/gas_station|fuel|energy/, "Énergie et carburants"], [/transport|logistic|freight|shipping|car_rental|taxi/, "Transport et logistique"], [/construct|contractor|real_estate|hardware/, "BTP et immobilier"], [/store|shop|retail|market|supermarket|wholesale/, "Commerce et distribution"], [/telecom|software|it_service|computer|media/, "Télécoms, informatique et médias"], [/farm|agri/, "Agriculture et agro-industrie"], [/manufact|factory|industr/, "Industrie et transformation"], [/ngo|non_profit|government|embassy/, "Associations, ONG et institutions"]];

function guessVille(lat, lon, txt) {
  const t = norm(txt || "");
  if (t) { const hit = COMMUNES.find(c => norm(c.c) === t || t.includes(norm(c.c))); if (hit) return hit.c; }
  if (lat != null) { let best = null, bd = 1e12; for (const [v, c] of Object.entries(CENTRES)) { const d = distM({ lat, lon }, { lat: c[0], lon: c[1] }); if (d < bd) { bd = d; best = v; } } if (bd < 12000) return best; }
  return "";
}
function centroid(g) {
  if (!g) return [null, null];
  if (g.type === "Point") return [g.coordinates[1], g.coordinates[0]];
  const pts = []; const walk = a => { if (typeof a[0] === "number") pts.push(a); else a.forEach(walk); }; walk(g.coordinates);
  if (!pts.length) return [null, null];
  return [pts.reduce((s, p) => s + p[1], 0) / pts.length, pts.reduce((s, p) => s + p[0], 0) / pts.length];
}
function fromOsm(tags, lat, lon, ref) {
  let act = null;
  for (const k of ["shop", "amenity", "office", "tourism", "craft", "industrial", "man_made", "healthcare"]) if (tags[k]) { act = OSM_ACT[`${k}=${tags[k]}`] || [`${k} : ${tags[k]}`.replace(/_/g, " "), k === "shop" ? "Commerce et distribution" : k === "craft" ? "Artisanat" : k === "office" ? "Services aux entreprises" : "Autre"]; break; }
  const adr = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ") || tags["addr:full"] || "";
  return { raisonSociale: tags.name || tags["name:fr"] || tags.brand || "", activite: act ? act[0] : "", secteur: act ? act[1] : "", adresse: adr, quartier: tags["addr:suburb"] || tags["addr:quarter"] || tags["addr:neighbourhood"] || "", ville: guessVille(lat, lon, tags["addr:city"]), lat, lon, telephone: tags.phone || tags["contact:phone"] || tags["contact:mobile"] || "", email: tags.email || tags["contact:email"] || "", siteWeb: tags.website || tags["contact:website"] || "", responsable: "", rccm: tags["ref:RCCM"] || "", ifu: tags["ref:IFU"] || "", effectif: null, chiffreAffaires: null, sourceRef: ref, source: "OpenStreetMap", licence: "ODbL — © contributeurs OpenStreetMap" };
}
function fromOverture(p, lat, lon) {
  const cat = (p.categories && p.categories.primary) || p["categories.primary"] || "";
  const sect = (OVERTURE_SECT.find(([re]) => re.test(cat)) || [null, "Autre"])[1];
  const adr0 = (p.addresses && p.addresses[0]) || {};
  const first = v => Array.isArray(v) ? v[0] : (typeof v === "string" && v.startsWith("[") ? (JSON.parse(v)[0] || "") : v);
  return { raisonSociale: (p.names && p.names.primary) || p["names.primary"] || p.name || "", activite: cat.replace(/_/g, " "), secteur: sect, adresse: adr0.freeform || "", quartier: "", ville: guessVille(lat, lon, adr0.locality), lat, lon, telephone: first(p.phones) || "", email: first(p.emails) || "", siteWeb: first(p.websites) || "", responsable: "", rccm: "", ifu: "", effectif: null, chiffreAffaires: null, sourceRef: p.id ? "overture:" + p.id : "", source: "Overture Maps", licence: "CDLA-Permissive-2.0 / ODbL selon la source" };
}

let IMP = null;
const OVERPASS_Q = `[out:json][timeout:180];
area["name"="Cotonou"]["boundary"="administrative"]->.a;
area["name"="Porto-Novo"]["boundary"="administrative"]->.b;
(.a; .b;)->.villes;
(
  nwr["name"]["shop"](area.villes);
  nwr["name"]["office"](area.villes);
  nwr["name"]["craft"](area.villes);
  nwr["name"]["amenity"~"^(bank|microfinance|bureau_de_change|pharmacy|clinic|hospital|doctors|dentist|restaurant|fast_food|bar|cafe|fuel|school|university|college|car_rental|marketplace)$"](area.villes);
  nwr["name"]["tourism"~"^(hotel|guest_house|motel)$"](area.villes);
  nwr["name"]["industrial"](area.villes);
);
out center tags;`;

VIEWS.import = function () {
  const head = `<div class="page-head"><div><div class="eyebrow">Module 1</div><h1>Importer des données</h1><p class="sub">Fichiers Excel (.xlsx, .xls), CSV, exports GeoJSON ou JSON d'OpenStreetMap (Overpass) et d'Overture Maps. Chaque fiche importée garde sa source, sa licence et sa date de vérification ; les doublons sont signalés avant l'enregistrement.</p></div></div>`;
  if (!S.canWrite) return head + emptyState("Accès réservé", "L'import est réservé aux commerciaux et aux administrateurs.");
  if (!IMP) return head + `<div class="grid g2"><div class="panel"><div class="panel-h"><h3>1. Choisir un fichier</h3></div><div class="panel-b stack">
    <label>Fichier<input type="file" id="imp-file" accept=".csv,.xlsx,.xls,.json,.geojson,.txt"></label>
    <p class="muted small">CSV : séparateur virgule ou point-virgule, encodage UTF-8. Excel : la première feuille est lue, la première ligne doit contenir les intitulés de colonnes.</p></div></div>
    <div class="panel"><div class="panel-h"><h3>Récupérer les entreprises depuis OpenStreetMap</h3></div><div class="panel-b stack small">
    <p>1. Ouvrez <a href="https://overpass-turbo.eu/" target="_blank" rel="noopener">overpass-turbo.eu</a> et collez la requête ci-dessous (Cotonou et Porto-Novo).</p>
    <pre class="code" id="ovp">${esc(OVERPASS_Q)}</pre><div><button type="button" class="sm" data-act="copy-ovp">Copier la requête</button></div>
    <p>2. Cliquez sur « Exécuter », puis « Exporter » → « GeoJSON » (ou « données brutes »). 3. Importez le fichier ici. Pour étendre à d'autres communes, remplacez les noms de zones.</p>
    <p class="muted">Données OSM sous licence ODbL : l'attribution « © contributeurs OpenStreetMap » est conservée sur chaque fiche. Overture Maps : exportez le thème <i>places</i> filtré sur le Bénin au format GeoJSON.</p></div></div></div>`;
  return head + importStep2();
};
ACTIONS["copy-ovp"] = async () => { try { await navigator.clipboard.writeText(OVERPASS_Q); toast("Requête copiée."); } catch (e) { const r = document.createRange(); r.selectNodeContents($("#ovp")); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Requête sélectionnée : copiez-la avec Ctrl+C."); } };
VIEWS.import.after = function () {
  const inp = $("#imp-file"); if (inp) inp.addEventListener("change", () => inp.files[0] && readImportFile(inp.files[0]));
  const f = $("#imp-form"); if (f) f.addEventListener("change", ev => { if (ev.target.id === "imp-dupmode") { IMP.dupMode = ev.target.value; return; } readImportForm(); render(true); });
};
async function readImportFile(file) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  try {
    let kind = "table", rows = [], headers = [];
    if (ext === "json" || ext === "geojson") {
      const j = JSON.parse(await file.text());
      if (j.type === "FeatureCollection") {
        const isOverture = j.features.some(f => f.properties && (f.properties.names || f.properties["names.primary"] || f.properties.categories));
        kind = isOverture ? "overture" : "osm";
        rows = j.features.map(f => { const [lat, lon] = centroid(f.geometry); const p = f.properties || {}; if (isOverture) return fromOverture(p, lat, lon); const tags = p.tags || p; const ref = p["@id"] || p.id || f.id || ""; return fromOsm(tags, lat, lon, ref ? "osm:" + String(ref).replace(/^osm:/, "") : ""); });
      } else if (Array.isArray(j.elements)) {
        kind = "osm"; rows = j.elements.filter(e => e.tags).map(e => { const lat = e.lat ?? (e.center && e.center.lat) ?? null, lon = e.lon ?? (e.center && e.center.lon) ?? null; return fromOsm(e.tags, lat, lon, `osm:${e.type}/${e.id}`); });
      } else if (Array.isArray(j)) { rows = j; headers = Object.keys(j[0] || {}); }
      else throw new Error("format");
    } else {
      if (typeof XLSX === "undefined") throw new Error("xlsx");
      let wb;
      if (ext === "csv" || ext === "txt") { const txt = await file.text(); const l1 = txt.split(/\r?\n/)[0] || ""; wb = XLSX.read(txt, { type: "string", FS: (l1.split(";").length > l1.split(",").length) ? ";" : "," }); }
      else wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]]; rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
      headers = rows.length ? Object.keys(rows[0]) : [];
    }
    if (!rows.length) { toast("Le fichier ne contient aucune ligne exploitable.", true); return; }
    const mapping = {};
    if (kind === "table") for (const [k, , syn] of FIELDS) { const h = headers.find(h => syn.includes(norm(h).replace(/\s+/g, " ")) || norm(h) === norm(k)); if (h) mapping[k] = h; }
    IMP = { fileName: file.name, kind, rows, headers, mapping, source: kind === "osm" ? "OpenStreetMap" : kind === "overture" ? "Overture Maps" : file.name.replace(/\.[^.]+$/, ""), dateVerif: today(), villeDefaut: "", secteurDefaut: "", dupMode: "skip", progress: null };
    render(true);
  } catch (e) { toast(e.message === "xlsx" ? "La bibliothèque de lecture Excel n'est pas chargée." : "Fichier illisible : vérifiez le format (CSV, Excel, GeoJSON ou JSON Overpass).", true); }
}
function readImportForm() {
  const f = $("#imp-form"); if (!f) return;
  IMP.source = $("#imp-source").value.trim(); IMP.dateVerif = $("#imp-date").value; IMP.villeDefaut = $("#imp-ville").value; IMP.secteurDefaut = $("#imp-secteur").value; IMP.dupMode = $("#imp-dupmode").value;
  if (IMP.kind === "table") for (const [k] of FIELDS) { const el = $("#map-" + k); if (el) IMP.mapping[k] = el.value; }
}
function importRecords() {
  const out = []; const seen = new Map();
  IMP.rows.forEach((r, i) => {
    let x;
    if (IMP.kind === "table") { x = {}; for (const [k] of FIELDS) { const h = IMP.mapping[k]; x[k] = h ? String(r[h] ?? "").trim() : ""; } x.lat = toNum(x.lat); x.lon = toNum(x.lon); x.effectif = toNum(x.effectif); x.chiffreAffaires = toNum(x.chiffreAffaires); x.ifu = (x.ifu || "").replace(/\s/g, ""); const v = COMMUNES.find(c => norm(c.c) === norm(x.ville)); x.ville = v ? v.c : (x.ville ? guessVille(x.lat, x.lon, x.ville) || x.ville : ""); if (x.secteur && !SECTEURS.includes(x.secteur)) { const s = SECTEURS.find(s => norm(s).includes(norm(x.secteur))); x.secteur = s || "Autre"; } }
    else x = { ...r };
    x.source = IMP.source || x.source; x.dateVerification = x.dateVerification || IMP.dateVerif;
    if (!x.ville && IMP.villeDefaut) x.ville = IMP.villeDefaut; if (!x.secteur && IMP.secteurDefaut) x.secteur = IMP.secteurDefaut;
    x.departement = DEP_OF[x.ville] || ""; x.nomNorm = norm(x.raisonSociale);
    const id = x.sourceRef && /^(osm|overture):/.test(x.sourceRef) ? x.sourceRef.replace(/[^A-Za-z0-9_-]/g, "-") : null;
    let statut = "nouveau", motif = "";
    if (!x.raisonSociale) { statut = "invalide"; motif = "raison sociale absente"; }
    else if (x.lat != null && (x.lat < 6 || x.lat > 12.5 || x.lon < 0.7 || x.lon > 3.9)) { statut = "invalide"; motif = "coordonnées hors Bénin"; }
    else if (id && S.entreprises.has(id)) { statut = "maj"; motif = "déjà importée : complément des champs vides"; }
    else { const d = findDupsFor(x, null); if (d.length) { statut = d[0].score >= 100 ? "doublon" : "probable"; motif = `${d[0].e.raisonSociale} (${d[0].reasons.join(", ")})`; }
      const k = x.nomNorm + "|" + (x.ville || "") + "|" + phoneKey(x.telephone); if (statut === "nouveau" && seen.has(k)) { statut = "doublon"; motif = "en double dans le fichier (ligne " + (seen.get(k) + 2) + ")"; } seen.set(k, i); }
    out.push({ x, id, statut, motif, ligne: i + 2 });
  });
  return out;
}
function importStep2() {
  const recs = importRecords(); const cnt = s => recs.filter(r => r.statut === s).length;
  const lab = { nouveau: ["Nouvelle", "s-ok"], maj: ["Mise à jour", "s-info"], probable: ["Doublon probable", "s-warn"], doublon: ["Doublon certain", "s-bad"], invalide: ["Invalide", "s-neutral"] };
  const mapping = IMP.kind === "table" ? `<fieldset class="span-all"><legend>Correspondance des colonnes</legend><div class="grid g4">${FIELDS.map(([k, l]) => `<label>${esc(l)}<select id="map-${k}">${opt("", "— ignorer —", IMP.mapping[k])}${IMP.headers.map(h => opt(h, h, IMP.mapping[k])).join("")}</select></label>`).join("")}</div></fieldset>` : `<div class="banner info span-all small"><div>Format reconnu : <b>${IMP.kind === "osm" ? "OpenStreetMap" : "Overture Maps"}</b>. Les champs sont associés automatiquement (nom, activité, adresse, téléphone, e-mail, site, coordonnées).</div></div>`;
  const pr = IMP.progress;
  return `<div class="panel"><div class="panel-h"><h3>2. Vérifier « ${esc(IMP.fileName)} » — ${fmtNum(recs.length)} ligne(s)</h3><button type="button" class="sm ghost" data-act="imp-cancel">Changer de fichier</button></div><div class="panel-b">
    <form id="imp-form" class="grid g4" onsubmit="return false">
      <label>Source *<input id="imp-source" value="${esc(IMP.source)}"></label>
      <label>Date de vérification<input type="date" id="imp-date" value="${esc(IMP.dateVerif)}"></label>
      <label>Commune si absente${villeSelect("imp-ville", IMP.villeDefaut, "— ne pas remplir —", "imp-ville")}</label>
      <label>Secteur si absent<select id="imp-secteur">${opt("", "— ne pas remplir —", IMP.secteurDefaut)}${SECTEURS.map(s => opt(s, s, IMP.secteurDefaut)).join("")}</select></label>
      ${mapping}
      <label class="span2">Doublons probables<select id="imp-dupmode">${opt("skip", "Ne pas les importer (recommandé)", IMP.dupMode)}${opt("import", "Les importer quand même (à fusionner ensuite)", IMP.dupMode)}</select></label>
    </form>
    <div class="row" style="margin-top:12px;gap:8px">${Object.entries(lab).map(([k, [l, c]]) => `<span class="pill ${c}">${l} : ${cnt(k)}</span>`).join("")}</div>
    ${pr ? `<div style="margin-top:14px"><div class="progress"><div style="width:${(pr.done / pr.total * 100).toFixed(1)}%"></div></div><p class="small muted" style="margin-top:6px">${pr.done} / ${pr.total} enregistrée(s)${pr.errors ? ` · ${pr.errors} erreur(s)` : ""}${pr.finished ? " · terminé" : ""}</p></div>` : ""}
    <div class="actions" style="margin-top:14px"><button type="button" class="primary" data-act="imp-run" ${pr && !pr.finished ? "disabled" : ""}>Importer ${cnt("nouveau") + cnt("maj") + (IMP.dupMode === "import" ? cnt("probable") : 0)} fiche(s)</button></div></div>
    <div class="table-wrap"><table><thead><tr><th>Ligne</th><th>Résultat</th><th>Raison sociale</th><th class="hide-sm">Activité / secteur</th><th>Commune</th><th class="hide-sm">Téléphone</th><th class="hide-sm">GPS</th></tr></thead><tbody>${recs.slice(0, 200).map(r => `<tr><td class="num small">${r.ligne}</td><td><span class="pill ${lab[r.statut][1]}">${lab[r.statut][0]}</span>${r.motif ? `<div class="cell-sub">${esc(r.motif)}</div>` : ""}</td><td class="cell-title">${esc(r.x.raisonSociale || "—")}</td><td class="hide-sm small">${esc(r.x.activite || "")}<div class="cell-sub">${esc(r.x.secteur || "")}</div></td><td>${esc(r.x.ville || "—")}</td><td class="hide-sm num small">${esc(r.x.telephone || "")}</td><td class="hide-sm mono small">${r.x.lat != null ? Number(r.x.lat).toFixed(4) + ", " + Number(r.x.lon).toFixed(4) : ""}</td></tr>`).join("")}</tbody></table></div>${recs.length > 200 ? `<p class="muted small" style="padding:10px 16px">Aperçu limité aux 200 premières lignes.</p>` : ""}</div>`;
}
ACTIONS["imp-cancel"] = () => { IMP = null; render(true); };
ACTIONS["imp-run"] = async () => {
  if (!requireWrite()) return; readImportForm();
  if (!IMP.source) { toast("Indiquez la source des données.", true); return; }
  const recs = importRecords().filter(r => r.statut === "nouveau" || r.statut === "maj" || (r.statut === "probable" && IMP.dupMode === "import"));
  if (!recs.length) { toast("Aucune fiche à importer.", true); return; }
  IMP.progress = { done: 0, total: recs.length, errors: 0, finished: false }; render(true);
  const stamp = nowIso(); let idx = 0; let created = 0, updated = 0;
  const worker = async () => {
    while (idx < recs.length) {
      const r = recs[idx++]; const id = r.id || uid("e");
      let body = clean({ ...r.x, createdAt: stamp, createdBy: S.me.id, updatedAt: stamp, updatedBy: S.me.id, importFichier: IMP.fileName });
      if (r.statut === "maj") { const prev = { ...S.entreprises.get(id) }; delete prev.id; for (const [k, v] of Object.entries(body)) if (["createdAt", "createdBy"].includes(k) || (prev[k] != null && prev[k] !== "" && !["dateVerification", "updatedAt", "updatedBy"].includes(k))) delete body[k]; body = { ...prev, ...body }; }
      for (const k of Object.keys(body)) if (body[k] === "" || body[k] == null) delete body[k];
      try { await withRetry(() => S.db.collection("entreprises").doc(id).set(body)); r.statut === "maj" ? updated++ : created++; }
      catch (e) { IMP.progress.errors++; if (e.code === "quota_exceeded" || e.code === "invalid_argument") { toast(dbErr(e), true); idx = recs.length; } }
      IMP.progress.done++; if (IMP.progress.done % 10 === 0 || IMP.progress.done === recs.length) render(true);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  IMP.progress.finished = true;
  logAudit("import", { col: "entreprises", id: "import", label: IMP.fileName }, { source: IMP.source, crees: created, misesAJour: updated, erreurs: IMP.progress.errors });
  toast(`${created} fiche(s) créée(s), ${updated} mise(s) à jour.`); render(true);
};

/* ---------- Exports ---------- */
const ENT_COLS = [["raisonSociale", "Raison sociale"], ["activite", "Activité"], ["secteur", "Secteur"], ["adresse", "Adresse"], ["quartier", "Quartier"], ["ville", "Commune"], ["departement", "Département"], ["lat", "Latitude"], ["lon", "Longitude"], ["telephone", "Téléphone"], ["email", "E-mail"], ["siteWeb", "Site Internet"], ["responsable", "Responsable"], ["rccm", "RCCM"], ["ifu", "IFU"], ["effectif", "Salariés"], ["chiffreAffaires", "Chiffre d'affaires (FCFA)"], ["source", "Source"], ["licence", "Licence"], ["dateVerification", "Date de vérification"]];
function rowsFor(kind) {
  if (kind === "annuaire") return { title: "Annuaire des entreprises", cols: ENT_COLS.map(c => c[1]), rows: filteredEntreprises().map(e => ENT_COLS.map(([k]) => e[k] ?? "")), pdfCols: [0, 1, 5, 4, 9, 17, 19] };
  if (kind === "prospects") { const cols = ["Entreprise", "Commune", "Secteur", "Statut", "Commercial", "Prochaine relance", "Dernier contact", "Opposition", "Potentiel (FCFA)", "Assureur actuel"]; return { title: "Suivi de prospection", cols, rows: [...S.prospects.values()].filter(p => S.entreprises.has(p.id)).map(p => { const e = S.entreprises.get(p.id); return [e.raisonSociale, e.ville || "", e.secteur || "", STATUT[p.statut || "a_contacter"].l, personName(p.commercial), p.prochaineRelance || "", (p.dernierContact || "").slice(0, 10), p.optOut ? "OUI" : "", p.potentiel ?? "", p.assureurActuel || ""]; }), pdfCols: [0, 1, 3, 4, 5, 7] }; }
  if (kind === "activites") { const cols = ["Date", "Entreprise", "Type", "Objet", "Résultat", "Auteur", "Relance", "Contenu"]; return { title: "Journal des activités", cols, rows: [...S.activites.values()].map(a => [(a.date || "").slice(0, 16).replace("T", " "), a.entrepriseNom || entName(a.entrepriseId), ACT_TYPES[a.type]?.l || a.type, a.objet || "", a.resultat || "", personName(a.auteur), a.relance || "", a.contenu || ""]), pdfCols: [0, 1, 2, 3, 4, 5] }; }
  if (kind === "dossiers") { const cols = ["N°", "Entreprise", "Branches", "Statut", "Prime estimée", "Compagnie", "Police", "Effet", "Échéance", "Prime annuelle", "Commission", "Paiement"]; return { title: "Dossiers et contrats", cols, rows: [...S.dossiers.values()].map(d => { const c = d.contrat || {}; return [d.numero, d.entrepriseNom, (d.branches || []).map(b => BRANCHES[b]).join(", "), d.statut, d.primeEstimee ?? "", c.compagnie || "", c.police || "", c.effet || "", c.echeance || "", c.prime ?? "", c.commission ?? "", c.paiement || ""]; }), pdfCols: [0, 1, 3, 5, 6, 8, 9, 11] }; }
}
async function saveFile(filename, data) {
  if (!S.downloads) { toast("Le téléchargement de fichiers n'est pas disponible dans cette vue.", true); return; }
  try { await S.downloads.save({ filename, data }); toast("Fichier prêt : " + filename); }
  catch (e) { if (e && e.code === "declined") return; toast(e && e.code === "rate_limited" ? "Un téléchargement est déjà en attente de confirmation." : "Le téléchargement a échoué.", true); }
}
async function exportData(kind, fmt) {
  const conf = kind !== "annuaire";
  if (conf && !S.isAdmin) { toast("L'export des données confidentielles est réservé aux administrateurs.", true); return; }
  if (!S.canWrite && kind === "annuaire" && fmt !== "pdf") { /* lecture publique : export autorisé de l'annuaire */ }
  const { title, cols, rows, pdfCols } = rowsFor(kind);
  if (!rows.length) { toast("Aucune donnée à exporter.", true); return; }
  const base = `tadagbe-${kind}-${today()}`;
  if (fmt === "csv") { const q = v => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; await saveFile(base + ".csv", "﻿" + [cols, ...rows].map(r => r.map(q).join(";")).join("\r\n")); }
  else if (fmt === "xlsx") { const ws = XLSX.utils.aoa_to_sheet([cols, ...rows]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31)); const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }); await saveFile(base + ".xlsx", new Uint8Array(out)); }
  else if (fmt === "pdf") { const doc = pdfDoc(title, "landscape"); doc.autoTable({ startY: 30, head: [pdfCols.map(i => cols[i])], body: rows.map(r => pdfCols.map(i => String(r[i] ?? ""))), styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: [11, 93, 87] }, margin: { left: 12, right: 12 } }); pdfFooter(doc); await saveFile(base + ".pdf", doc.output("blob")); }
  logAudit("export", { col: kind, id: fmt, label: `${title} (${fmt.toUpperCase()}, ${rows.length} lignes)` });
}
function pdfDoc(title, orientation = "portrait") {
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  doc.setFillColor(11, 93, 87); doc.rect(0, 0, doc.internal.pageSize.getWidth(), 20, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text("Tadagbé Business CRM", 12, 9);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(title, 12, 15);
  doc.text("Édité le " + new Date().toLocaleDateString("fr-FR"), doc.internal.pageSize.getWidth() - 12, 15, { align: "right" });
  doc.setTextColor(20, 33, 31); return doc;
}
function pdfFooter(doc) { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7); doc.setTextColor(115, 132, 127); doc.text(`Document interne — ${i}/${n}`, doc.internal.pageSize.getWidth() - 12, doc.internal.pageSize.getHeight() - 6, { align: "right" }); } }
ACTIONS["export-annuaire"] = d => exportData("annuaire", d.fmt);
ACTIONS["export-prospects"] = d => exportData("prospects", d.fmt);
ACTIONS["export-dossiers"] = d => exportData("dossiers", d.fmt);
ACTIONS["export"] = d => exportData(d.kind, d.fmt);
ACTIONS["pdf-dossier"] = async d => {
  const x = readDossierForm() || S.dossiers.get(d.id); const e = x.entreprise || {}; const Q = questionnaires();
  const doc = pdfDoc(`Analyse des besoins — ${x.numero}`); let y = 30;
  doc.setFontSize(14); doc.setFont("helvetica", "bold"); doc.text(x.entrepriseNom || "", 12, y); y += 6;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text([e.activite, e.secteur, [e.adresse, e.quartier, e.ville].filter(Boolean).join(", ")].filter(Boolean).join(" · "), 12, y); y += 4;
  const at = (head, body) => { doc.autoTable({ startY: y + 2, head: [head], body, styles: { fontSize: 8.5 }, headStyles: { fillColor: [11, 93, 87] }, margin: { left: 12, right: 12 } }); y = doc.lastAutoTable.finalY + 4; };
  at(["Élément", "Valeur"], [["RCCM / IFU", [e.rccm, e.ifu].filter(Boolean).join(" / ") || "—"], ["Effectif", e.effectif ?? "—"], ["Chiffre d'affaires", e.chiffreAffaires != null ? fmtFcfa(e.chiffreAffaires) : "—"], ["Interlocuteur", x.interlocuteur || "—"], ["Statut du dossier", x.statut], ["Branches", (x.branches || []).map(b => BRANCHES[b]).join(", ")]]);
  for (const b of x.branches || []) at([BRANCHES[b], "Réponse"], (Q[b] || []).map(q => [q, ((x.reponses || {})[b] || {})[q] || "—"]));
  if ((x.capitaux || []).length) at(["Capital", "Branche", "Montant"], x.capitaux.map(r => [r.libelle || "", BRANCHES[r.branche] || "", fmtFcfa(r.montant)]));
  at(["Garanties souhaitées", "Franchises"], [[x.garanties || "—", x.franchises || "—"]]);
  if ((x.contratsExistants || []).length) at(["Assureur", "Branche", "Police", "Échéance", "Prime"], x.contratsExistants.map(r => [r.assureur || "", BRANCHES[r.branche] || "", r.police || "", r.echeance || "", fmtFcfa(r.prime)]));
  if ((x.sinistres || []).length) at(["Date", "Branche", "Nature", "Montant", "Statut"], x.sinistres.map(r => [r.date || "", BRANCHES[r.branche] || "", r.nature || "", fmtFcfa(r.montant), r.statut || ""]));
  pdfFooter(doc); await saveFile(`${x.numero}.pdf`, doc.output("blob"));
};

/* ---------- Administration ---------- */
VIEWS.admin = function () {
  const role = S.isAdmin ? "Administrateur" : S.canWrite ? "Commercial" : "Lecture seule";
  const p = S.params; const Q = questionnaires();
  const roles = `<div class="panel"><div class="panel-h"><h3>Authentification et droits d'accès</h3></div><div class="panel-b stack small">
    <p>Connexion par compte claude.ai. Votre rôle : <b>${role}</b>.</p>
    <div class="table-wrap"><table><thead><tr><th>Rôle</th><th>Niveau de partage</th><th>Droits</th></tr></thead><tbody>
      <tr><td><b>Administrateur</b></td><td>Propriétaire ou Éditeur</td><td>Tout, y compris paramètres, sauvegardes, restauration, exports confidentiels, suppression de fiches</td></tr>
      <tr><td><b>Commercial</b></td><td>Contributeur</td><td>Annuaire, prospection, agenda, dossiers d'assurance, import, export de l'annuaire</td></tr>
      <tr><td><b>Lecture seule</b></td><td>Lecteur / Commentateur</td><td>Annuaire public uniquement ; aucune donnée de prospection ni de dossier client</td></tr></tbody></table></div>
    <p class="muted">Les droits sont appliqués par la base de données elle-même (règles d'accès) et non seulement par l'interface. Pour ajouter un collaborateur, utilisez le menu « Partager » de l'application sur claude.ai et choisissez son niveau.</p></div></div>`;
  if (!S.isAdmin) return `<div class="page-head"><div><div class="eyebrow">Module 7</div><h1>Administration</h1></div></div>${roles}`;
  const params = `<div class="panel"><div class="panel-h"><h3>Rappels automatiques et paramètres</h3></div><div class="panel-b"><form id="par-form" class="grid g2">
    <label>Alerte avant une relance (jours)<input id="par-rel" inputmode="numeric" value="${esc(p.rappelRelanceJours)}"></label>
    <label>Alerte avant un rendez-vous (jours)<input id="par-rdv" inputmode="numeric" value="${esc(p.rappelRdvJours)}"></label>
    <label>Alertes avant échéance de contrat (jours, séparés par des virgules)<input id="par-ech" value="${esc((p.echeanceJours || []).join(", "))}"></label>
    <label>Taux de commission par défaut (%)<input id="par-taux" inputmode="decimal" value="${esc(p.tauxCommissionDefaut)}"></label>
    <label class="span2">Signature des e-mails<textarea id="par-sig" rows="3">${esc(p.signature)}</textarea></label>
    <label class="span2">Mention d'opposition ajoutée aux e-mails de prospection<textarea id="par-opp" rows="3">${esc(p.mentionOpposition)}</textarea></label>
    <div class="span-all"><button type="submit" class="primary">Enregistrer les paramètres</button></div></form></div></div>`;
  const quest = `<div class="panel"><div class="panel-h"><h3>Questionnaires par branche</h3><span class="muted small">une question par ligne</span></div><div class="panel-b"><form id="q-form" class="grid g2">${Object.entries(BRANCHES).map(([k, l]) => `<label>${esc(l)}<textarea id="qq-${k}" rows="5">${esc((Q[k] || []).join("\n"))}</textarea></label>`).join("")}<div class="span-all actions"><button type="submit" class="primary">Enregistrer les questionnaires</button><button type="button" data-act="q-reset">Rétablir les questionnaires par défaut</button></div></form></div></div>`;
  const exps = `<div class="panel"><div class="panel-h"><h3>Exports</h3></div><div class="panel-b"><div class="table-wrap"><table><tbody>${[["annuaire", "Annuaire public (filtres de l'annuaire appliqués)"], ["prospects", "Suivi de prospection (confidentiel)"], ["activites", "Journal des activités (confidentiel)"], ["dossiers", "Dossiers et contrats (confidentiel)"]].map(([k, l]) => `<tr><td>${esc(l)}</td><td class="r" style="white-space:nowrap"><button type="button" class="sm" data-act="export" data-kind="${k}" data-fmt="csv">CSV</button> <button type="button" class="sm" data-act="export" data-kind="${k}" data-fmt="xlsx">Excel</button> <button type="button" class="sm" data-act="export" data-kind="${k}" data-fmt="pdf">PDF</button></td></tr>`).join("")}</tbody></table></div><p class="muted small" style="margin-top:8px">Chaque export est inscrit au journal des modifications.</p></div></div>`;
  const backups = `<div class="panel"><div class="panel-h"><h3>Sauvegardes</h3><div class="actions"><button type="button" class="sm primary" data-act="backup">Créer une sauvegarde</button><label class="btn sm" style="flex-direction:row;cursor:pointer">Restaurer un fichier<input type="file" id="restore-file" accept=".json" hidden></label></div></div>${S.sauvegardes.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Contenu</th><th>Auteur</th><th></th></tr></thead><tbody>${S.sauvegardes.map(b => `<tr><td>${fmtDateTime(b.date)}</td><td class="small">${esc(Object.entries(b.counts || {}).map(([k, v]) => `${v} ${k}`).join(", "))}</td><td class="small">${esc(personName(b.auteur))}</td><td class="r" style="white-space:nowrap"><button type="button" class="sm" data-act="backup-dl" data-id="${esc(b.id)}">Télécharger</button> <button type="button" class="sm" data-act="backup-restore" data-id="${esc(b.id)}">Restaurer</button> <button type="button" class="sm ghost" data-act="backup-del" data-id="${esc(b.id)}">Supprimer</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="panel-b"><p class="muted small">Aucune sauvegarde. Une sauvegarde copie l'ensemble des données (annuaire, prospection, activités, dossiers, paramètres) dans un espace réservé aux administrateurs ; vous pouvez aussi la télécharger au format JSON.</p></div>`}</div>`;
  const rgpd = `<div class="panel"><div class="panel-h"><h3>Protection des données</h3></div><div class="panel-b stack small">
    <p>Séparation stricte : les fiches entreprises (données publiques) sont lisibles par tous les utilisateurs de l'application ; le suivi commercial, les activités et les dossiers clients sont stockés dans des collections distinctes, illisibles pour les comptes en lecture seule.</p>
    <p>Les refus de prospection sont datés, bloquent les propositions d'e-mail et sont signalés dans les listes. Référence : loi n° 2017-20 du 20 avril 2018 portant Code du numérique (livre V, protection des données à caractère personnel) et autorité de contrôle APDP. La déclaration du traitement auprès de l'APDP reste à effectuer par le cabinet.</p>
    <p class="muted">Pour effacer les données personnelles d'un responsable (droit à l'effacement), modifiez la fiche et videz les champs Responsable et E-mail, puis supprimez les activités concernées.</p></div></div>`;
  return `<div class="page-head"><div><div class="eyebrow">Module 7</div><h1>Administration</h1><p class="sub">Droits d'accès, paramètres des rappels, questionnaires, exports, sauvegardes et journal des modifications.</p></div></div>
  <div class="stack"><div class="grid g2">${roles}${rgpd}</div>${params}${quest}<div class="grid g2">${exps}${backups}</div>
  <div class="panel"><div class="panel-h"><h3>Journal des modifications</h3><input id="aud-q" type="search" placeholder="Filtrer (action, fiche…)" value="${esc(S.f.aq || "")}" style="width:240px"></div>${auditTable(S.audit.filter(a => !S.f.aq || norm(JSON.stringify(a)).includes(norm(S.f.aq))))}</div></div>`;
};
function auditTable(rows) {
  if (!rows.length) return `<div class="panel-b"><p class="muted small">Aucune opération enregistrée.</p></div>`;
  resolveProfiles(rows.map(r => r.auteur));
  return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Élément</th><th class="hide-sm">Détail</th></tr></thead><tbody>${rows.slice(0, 300).map(a => { const ch = a.details && a.details.changes ? Object.entries(a.details.changes).map(([k, v]) => `${k} : ${JSON.stringify(v.avant)} → ${JSON.stringify(v.apres)}`).join(" ; ") : a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : ""; return `<tr><td class="small num" style="white-space:nowrap">${fmtDateTime(a.ts)}</td><td class="small">${esc(personName(a.auteur))}</td><td>${esc(a.action)}</td><td class="small">${esc((a.cible && a.cible.label) || "")}<div class="cell-sub">${esc((a.cible && a.cible.col) || "")}</div></td><td class="hide-sm small muted" style="max-width:420px;overflow-wrap:anywhere">${esc(ch.slice(0, 400))}</td></tr>`; }).join("")}</tbody></table></div>`;
}
VIEWS.admin.after = function () {
  const aq = $("#aud-q"); if (aq) aq.addEventListener("input", debounce(() => { S.f.aq = aq.value; render(true); }, 250));
  const pf = $("#par-form"); if (pf) pf.addEventListener("submit", async ev => { ev.preventDefault(); S.formDirty = false;
    const next = { ...S.params, rappelRelanceJours: toNum($("#par-rel").value) ?? 1, rappelRdvJours: toNum($("#par-rdv").value) ?? 1, echeanceJours: $("#par-ech").value.split(",").map(toNum).filter(n => n != null && n >= 0).sort((a, b) => b - a), tauxCommissionDefaut: toNum($("#par-taux").value) ?? 15, signature: $("#par-sig").value, mentionOpposition: $("#par-opp").value };
    await saveParams(next, "paramètres modifiés"); });
  const qf = $("#q-form"); if (qf) qf.addEventListener("submit", async ev => { ev.preventDefault(); S.formDirty = false; const q = {}; for (const k of Object.keys(BRANCHES)) q[k] = $("#qq-" + k).value.split("\n").map(s => s.trim()).filter(Boolean); await saveParams({ ...S.params, questionnaires: q }, "questionnaires modifiés"); });
  const rf = $("#restore-file"); if (rf) rf.addEventListener("change", async () => { try { const j = JSON.parse(await rf.files[0].text()); await restoreBackup(j); } catch (e) { toast("Fichier de sauvegarde illisible.", true); } });
};
async function saveParams(next, action) {
  if (!requireWrite()) return;
  try { await withRetry(() => S.db.doc("config/parametres").set(clean(next))); S.params = next; logAudit(action, { col: "config", id: "parametres", label: "Paramètres" }); toast("Paramètres enregistrés."); render(true); }
  catch (e) { toast(e.code === "invalid_argument" ? "Seuls les administrateurs peuvent modifier les paramètres." : dbErr(e), true); }
}
ACTIONS["q-reset"] = () => saveParams({ ...S.params, questionnaires: null }, "questionnaires réinitialisés");

/* ---------- Sauvegarde / restauration ---------- */
const BACKUP_COLS = ["entreprises", "prospects", "activites", "dossiers", "sites", "photos", "config", "meta"];
async function collectAll() {
  const data = {};
  for (const c of BACKUP_COLS) { const snap = await S.db.collection(c).get(); data[c] = {}; snap.docs.forEach(d => { data[c][d.id] = d.data(); }); }
  return { app: "Tadagbé Business CRM", version: APP_VERSION, date: nowIso(), auteur: S.me.id, data };
}
ACTIONS["backup"] = async (d, btn) => {
  if (!S.isAdmin) return; btn.disabled = true; toast("Sauvegarde en cours…");
  try {
    const dump = await collectAll(); const txt = JSON.stringify(dump); const CH = 200000; const parts = Math.ceil(txt.length / CH); const bid = "b" + Date.now().toString(36);
    for (let i = 0; i < parts; i++) await withRetry(() => S.db.collection("sauvegardes").doc(`${bid}-p${i}`).set({ type: "part", backup: bid, i, data: txt.slice(i * CH, (i + 1) * CH) }));
    const counts = Object.fromEntries(Object.entries(dump.data).map(([k, v]) => [k, Object.keys(v).length]));
    await S.db.collection("sauvegardes").doc(bid).set({ type: "index", date: dump.date, auteur: S.me.id, parts, taille: txt.length, counts });
    logAudit("sauvegarde", { col: "sauvegardes", id: bid, label: "Sauvegarde complète" }, counts); toast("Sauvegarde créée.");
  } catch (e) { toast(dbErr(e), true); }
  btn.disabled = false;
};
async function loadBackup(bid) {
  const idx = S.sauvegardes.find(b => b.id === bid); let txt = "";
  for (let i = 0; i < idx.parts; i++) { const s = await S.db.collection("sauvegardes").doc(`${bid}-p${i}`).get(); txt += s.data().data; }
  return JSON.parse(txt);
}
ACTIONS["backup-dl"] = async d => { try { const j = await loadBackup(d.id); await saveFile(`tadagbe-sauvegarde-${j.date.slice(0, 10)}.json`, JSON.stringify(j, null, 1)); } catch (e) { toast("Lecture de la sauvegarde impossible.", true); } };
ACTIONS["backup-restore"] = async d => { try { await restoreBackup(await loadBackup(d.id)); } catch (e) { toast("Lecture de la sauvegarde impossible.", true); } };
ACTIONS["backup-del"] = async d => { if (!await confirmBox("Supprimer la sauvegarde", "Cette sauvegarde sera définitivement supprimée.", "Supprimer")) return; const idx = S.sauvegardes.find(b => b.id === d.id); for (let i = 0; i < idx.parts; i++) await S.db.collection("sauvegardes").doc(`${d.id}-p${i}`).delete().catch(() => {}); await S.db.collection("sauvegardes").doc(d.id).delete(); logAudit("sauvegarde supprimée", { col: "sauvegardes", id: d.id, label: fmtDateTime(idx.date) }); };
async function restoreBackup(j) {
  if (!S.isAdmin) { toast("Restauration réservée aux administrateurs.", true); return; }
  if (!j || j.app !== "Tadagbé Business CRM" || !j.data) { toast("Ce fichier n'est pas une sauvegarde de Tadagbé Business CRM.", true); return; }
  const n = Object.values(j.data).reduce((s, c) => s + Object.keys(c).length, 0);
  if (!await confirmBox("Restaurer la sauvegarde", `Restaurer ${n} documents de la sauvegarde du ${fmtDateTime(j.date)} ? Les fiches existantes portant le même identifiant seront remplacées ; les fiches créées depuis seront conservées.`, "Restaurer", false)) return;
  let done = 0; toast("Restauration en cours…");
  for (const [c, docs] of Object.entries(j.data)) { if (!BACKUP_COLS.includes(c)) continue; for (const [id, body] of Object.entries(docs)) { try { await withRetry(() => S.db.collection(c).doc(id).set(body)); done++; } catch (e) { } } }
  logAudit("restauration", { col: "sauvegardes", id: "restauration", label: `Sauvegarde du ${j.date}` }, { documents: done }); toast(`${done} document(s) restauré(s).`);
}

/* ---------- Feuille de route ---------- */
VIEWS.feuille = function () {
  const ok = ["Annuaire des entreprises : fiches complètes (raison sociale, activité, secteur, adresse, quartier, GPS, téléphone, e-mail, site, responsable, RCCM, IFU, effectif, chiffre d'affaires, source, licence, date de vérification)", "Recherche plein texte (nom, activité, quartier, téléphone, IFU, RCCM) et filtres par ville, secteur, statut, source, opposition, « mes prospects »", "Carte interactive des entreprises colorées par statut (fond Natural Earth, sans tuiles externes)", "Couverture Cotonou et Porto-Novo, référentiel des 77 communes et 12 départements pour l'extension nationale", "Import Excel, CSV, GeoJSON / JSON OpenStreetMap (Overpass) et Overture Maps, avec correspondance des colonnes, aperçu et contrôle des doublons", "Détection des doublons (IFU, RCCM, téléphone 8/10 chiffres, e-mail, nom normalisé, proximité GPS) et fusion des fiches", "Pipeline des 13 statuts de prospection, attribution aux commerciaux", "Journal des appels, e-mails, rendez-vous, comptes rendus et notes, avec prochaines relances", "Agenda commercial et rappels configurables (relances, rendez-vous, échéances), compteur d'alertes", "Propositions d'e-mails personnalisées (modèles et rédaction assistée par Claude), validation humaine obligatoire, aucun envoi automatique", "Refus de prospection daté, bloquant et tracé", "Dossiers d'assurance créés depuis la fiche avec reprise automatique des données, questionnaires par branche personnalisables, capitaux, garanties, franchises, contrats existants, sinistres, références de documents, synthèse PDF", "Dossiers clients : questionnaire, inventaire des biens, visite avec photos prises à la tablette, capitaux, demande de cotation et comparatif des offres, avec calculs, contrôles et enregistrement automatiques ; exports PDF et Excel", "Saisie du contrat souscrit (compagnie, police, effet, échéance, prime, commission, garanties, paiement) et conversion automatique en client", "Tableau de bord : indicateurs, entonnoir, résultats par ville, secteur et commercial, primes et commissions réalisées / prévisionnelles", "Base de données persistante partagée, authentification claude.ai, rôles administrateur / commercial / lecture appliqués par la base", "Journal des modifications, sauvegardes et restauration, exports CSV / Excel / PDF journalisés", "Séparation stricte données publiques / données confidentielles", "Interface responsive ordinateur, tablette, smartphone ; thème clair et sombre"];
  const todo = [["Module 1", ["Collecte automatique planifiée depuis Overpass / Overture (nécessite un serveur ou une tâche planifiée ; l'environnement actuel bloque ces hôtes)", "Intégration optionnelle de Google Places API côté serveur : stockage limité au place_id, affichage des détails à la demande, conformément aux conditions de Google", "Connexion aux registres officiels (RCCM, IFU) si une source réutilisable est ouverte", "Fond de carte détaillé (rues) via un serveur de tuiles autorisé"]],
    ["Module 2", ["Envoi d'e-mails depuis l'application (après validation) via la messagerie du cabinet", "Notifications push / e-mail des rappels", "Synchronisation avec un agenda externe (Google, Outlook)"]],
    ["Module 3", ["Dépôt de fichiers (pièces jointes) avec stockage confidentiel chiffré", "Éditeur de questionnaires avec types de champs (nombre, liste, oui/non)"]],
    ["Module 4", ["Annuaire des compagnies d'assurance partenaires (fiches, contacts, agréments)", "Envoi des demandes de cotation par e-mail depuis l'application"]],
    ["Module 5", ["Fiche client consolidée multi-contrats, avenants, encaissements et quittances", "Rappels de renouvellement par e-mail au client"]],
    ["Module 7", ["Gestion fine des utilisateurs dans l'application (aujourd'hui via le menu Partager)", "Sauvegardes automatiques planifiées", "Purge automatique des données au-delà des durées de conservation", "Hébergement dédié du cabinet si besoin (au-delà de quelques milliers de fiches par collection)"]]];
  return `<div class="page-head"><div><div class="eyebrow">Prototype ${APP_VERSION}</div><h1>Feuille de route</h1><p class="sub">Ce qui fonctionne dans cette version et ce qui reste à développer.</p></div></div>
  <div class="grid g2"><div class="panel"><div class="panel-h"><h3>Opérationnel</h3><span class="pill s-ok">${ok.length}</span></div><div class="panel-b"><ul class="roadmap">${ok.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
  <div class="panel"><div class="panel-h"><h3>À développer</h3></div><div class="panel-b stack">${todo.map(([m, xs]) => `<div><div class="eyebrow">${esc(m)}</div><ul class="roadmap">${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div></div></div>`;
};

/* ---------- Démarrage ---------- */
async function boot() {
  S.route = parseHash(); renderNav();
  let c = window.claude; for (let i = 0; i < 20 && !(c && c.use); i++) { await new Promise(r => setTimeout(r, 100)); c = window.claude; }
  if (!c || !c.use) { S.dbMissing = true; S.ready = true; render(true); return; }
  const use = n => c.use(n).catch(() => null);
  const [db, user, downloads, sample] = await Promise.all([use("db"), use("user"), use("downloads"), use("sample")]);
  Object.assign(S, { db, user, downloads, sample });
  if (user) {
    const me = await user.me(); S.me = me;
    S.isAdmin = !!(await user.canEdit());
    const cw = await user.can("data.write");
    S.canWrite = !!db && (S.isAdmin || cw === true || (cw === null && !!me.id));
  }
  if (!db) S.dbMissing = true; else subscribe();
  S.ready = true; render(true);
}
setInterval(() => { if (S.ready && S.canWrite) resolveProfiles([...S.prospects.values()].map(p => p.commercial).concat([...S.activites.values()].map(a => a.auteur))); }, 4000);
boot();
