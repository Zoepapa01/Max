/* =====================================================================
   Kit dossier client SDT — dossier par site en 6 étapes
   Client · Biens · Visite · Capitaux · Consultation · Offres
   (reprend le classeur « SDT_Kit_Dossier_Client » avec calculs, contrôles,
   photos, enregistrement automatique et exports Excel / PDF)
   ===================================================================== */
const KIT_Q = [
  ["reference", "Référence du dossier", "Attribuée automatiquement."],
  ["dateCharge", "Date et chargé du dossier", "Indiquer aussi le numéro de version avant consultation."],
  ["raisonIfu", "Raison sociale et IFU", "Préciser le nom commercial si différent."],
  ["interlocuteur", "Interlocuteur", "Nom, fonction, téléphone et e-mail."],
  ["adresse", "Adresse du site", "Commune, quartier, rue, coordonnées ou repère."],
  ["occupation", "Occupation du site", "Propriétaire, locataire ou autre. Joindre le bail si pertinent."],
  ["activite", "Activité et procédés", "Activité principale, horaires, équipements critiques et produits stockés."],
  ["batiments", "Bâtiments", "Surface, âge, structure, toiture, compartimentage et voisinage."],
  ["stocks", "Stocks et saisonnalité", "Nature, mode de stockage, valeur moyenne et pic annuel."],
  ["incendie", "Incendie et électricité", "Protections déclarées et dates des derniers contrôles."],
  ["inondation", "Inondation et autres aléas", "Antécédents, niveau du sol, drainage, entrée d'eau constatée."],
  ["sinistres", "Sinistres antérieurs", "Période documentée, dates, causes, montants et mesures prises."],
  ["contrat", "Contrat actuel et échéance", "Assureur, échéance, garanties et restrictions connues."],
  ["besoins", "Besoins et date d'effet", "Biens à couvrir, garanties prioritaires et franchises souhaitées."],
  ["pe", "Pertes d'exploitation", "Activité critique, marge brute à documenter et durée d'indemnisation souhaitée."],
  ["manquants", "Pièces et informations manquantes", "Plan, inventaire, états financiers utiles, justificatifs des valeurs, historique."],
];
const KIT_STEPS = [["client", "Client"], ["biens", "Biens"], ["visite", "Visite"], ["capitaux", "Capitaux"], ["consultation", "Consultation"], ["offres", "Offres"]];
const KIT_STATUTS = ["Collecte des informations", "Visite réalisée", "Capitaux validés", "En consultation", "Offres reçues", "Décision prise", "Classé"];
const KIT_CATEGORIES = ["Bâtiment", "Agencements et aménagements", "Matériel et équipements", "Matériel informatique", "Mobilier", "Marchandises et stocks", "Véhicules et engins", "Pertes d'exploitation", "Autre"];
const KIT_THEMES = ["Construction et séparation incendie", "Incendie et accès des secours", "Électricité et maintenance", "Stockage", "Inondation et drainage", "Intrusion et protection", "Continuité d'activité"];
const KIT_PRIO = ["Élevée", "Moyenne", "Faible"];
const KIT_GARANTIES = ["Incendie et risques annexes", "Dégâts des eaux", "Inondation", "Émeutes et mouvements populaires", "Vol et vandalisme", "Bris de machines", "Bris de glaces", "Dommages électriques", "Pertes d'exploitation", "Responsabilité civile", "Marchandises transportées", "Tous risques sauf"];
const KIT_STATUT_OFFRE = ["Acceptée", "Acceptée avec réserves", "Modifiée", "Refusée", "À confirmer"];

const KIT_COLS = {
  biens: [
    { k: "code", l: "Code bien", t: "code", w: 90 }, { k: "categorie", l: "Catégorie", t: "select", o: KIT_CATEGORIES, w: 170 },
    { k: "description", l: "Description / modèle", t: "text", w: 220 }, { k: "zone", l: "Zone du site", t: "text", w: 130 },
    { k: "qte", l: "Quantité", t: "num", w: 80 }, { k: "pu", l: "Valeur unitaire FCFA", t: "num", w: 140 },
    { k: "total", l: "Valeur totale FCFA", t: "calc", w: 140, f: (r) => kitBienTotal(r) },
    { k: "source", l: "Source, date et base de valorisation", t: "text", w: 240 },
  ],
  constats: [
    { k: "code", l: "Code constat", t: "code", w: 90 }, { k: "bien", l: "Code bien", t: "bien", w: 130 },
    { k: "theme", l: "Zone / thème", t: "text", w: 190, list: "dl-themes" }, { k: "constat", l: "Constat et preuve", t: "area", w: 240 },
    { k: "recommandation", l: "Recommandation", t: "area", w: 240 }, { k: "priorite", l: "Priorité", t: "select", o: KIT_PRIO, w: 110 },
    { k: "responsable", l: "Responsable", t: "text", w: 140 }, { k: "echeance", l: "Échéance", t: "date", w: 140 },
    { k: "photos", l: "Photos", t: "photos", w: 200 },
  ],
  capitaux: [
    { k: "code", l: "Code bien", t: "bien", w: 130 }, { k: "nature", l: "Nature du capital", t: "text", w: 200 },
    { k: "inventaire", l: "Valeur inventaire FCFA", t: "calc", w: 150, f: (r, x) => kitInventaire(x, r.code) },
    { k: "propose", l: "Capital proposé FCFA", t: "num", w: 150 },
    { k: "ecart", l: "Écart", t: "calc", w: 120, f: (r, x) => kitEcart(x, r) },
    { k: "base", l: "Base d'assurance / durée PE", t: "text", w: 190 },
    { k: "justificatif", l: "Justificatif ou motif de l'écart", t: "text", w: 220 }, { k: "validation", l: "Validation / date", t: "text", w: 140 },
  ],
  demandes: [
    { k: "code", l: "Code demande", t: "code", w: 100 }, { k: "bien", l: "Code bien", t: "capcode", w: 130 },
    { k: "garantie", l: "Garantie demandée", t: "text", w: 200, list: "dl-garanties" },
    { k: "capital", l: "Capital proposé FCFA", t: "calc", w: 150, f: (r, x) => kitCapitalPropose(x, r.bien) },
    { k: "limite", l: "Limite souhaitée FCFA", t: "num", w: 150 }, { k: "franchise", l: "Franchise souhaitée", t: "text", w: 160 },
    { k: "clauses", l: "Clauses / durée / conditions", t: "text", w: 210 }, { k: "piece", l: "Pièce ou constat associé", t: "text", w: 170 },
  ],
  synthese: [
    { k: "assureur", l: "Assureur", t: "text", w: 160, list: "dl-assureurs" }, { k: "ref", l: "Date / référence offre", t: "text", w: 150 },
    { k: "prime", l: "Prime annuelle TTC FCFA", t: "num", w: 150 }, { k: "validite", l: "Validité de l'offre", t: "date", w: 140 },
    { k: "perimetre", l: "Périmètre / prise d'effet", t: "text", w: 170 }, { k: "reserves", l: "Réserves principales", t: "area", w: 200 },
    { k: "motif", l: "Motif du choix / écart majeur", t: "area", w: 200 }, { k: "decision", l: "Décision / points à clarifier", t: "area", w: 200 },
  ],
  details: [
    { k: "assureur", l: "Assureur et réf. offre", t: "assureur", w: 160 }, { k: "demande", l: "Code demande", t: "demcode", w: 150 },
    { k: "garantie", l: "Garantie", t: "text", w: 180 }, { k: "statut", l: "Statut", t: "select", o: KIT_STATUT_OFFRE, w: 170 },
    { k: "capital", l: "Capital / limite FCFA", t: "num", w: 140 }, { k: "sousLimite", l: "Sous-limite", t: "text", w: 120 },
    { k: "franchise", l: "Franchise", t: "text", w: 140 }, { k: "exclusions", l: "Exclusions / conditions", t: "area", w: 200 }, { k: "ecart", l: "Écart et action à suivre", t: "area", w: 200 },
  ],
};
const KIT_PATH = { biens: "biens", constats: "visite.constats", capitaux: "capitaux", demandes: "consultation.demandes", synthese: "offres.synthese", details: "offres.details" };
const KIT_PREFIX = { biens: "B-", constats: "C-", demandes: "D-" };

/* ---------- Calculs (équivalents des formules du classeur, en plus strict) ---------- */
const kitNum = v => (typeof v === "number" && isFinite(v)) ? v : toNum(v);
function kitBienTotal(r) { const q = kitNum(r.qte), p = kitNum(r.pu); return r.code && q != null && p != null ? q * p : null; }
function kitCount(arr, code) { return code ? arr.filter(r => (r.code || "").trim().toUpperCase() === code.trim().toUpperCase()).length : 0; }
function kitInventaire(x, code) { if (!code || kitCount(x.biens, code) !== 1) return null; const b = x.biens.find(r => (r.code || "").trim().toUpperCase() === code.trim().toUpperCase()); return kitBienTotal(b); }
function kitCapitalPropose(x, code) { if (!code || kitCount(x.capitaux, code) !== 1) return null; return kitNum(x.capitaux.find(r => (r.code || "").trim().toUpperCase() === code.trim().toUpperCase()).propose); }
function kitEcart(x, r) { const i = kitInventaire(x, r.code), p = kitNum(r.propose); return i != null && p != null ? p - i : null; }
const kitSum = (arr, f) => arr.reduce((s, r) => s + (f(r) || 0), 0);
function kitNewSite(over = {}) {
  return { ref: "", version: 1, nomSite: "", statut: KIT_STATUTS[0], entrepriseId: null, entrepriseNom: "", charge: S.me.id || null, dateDossier: today(),
    client: {}, biens: [], visite: { date: "", visiteur: "", personnes: "", constats: KIT_THEMES.map((t, i) => ({ code: "C-" + String(i + 1).padStart(2, "0"), theme: t })) },
    capitaux: [], consultation: { dateEffet: "", dateLimite: "", annexes: "", demandes: [] }, offres: { synthese: [], details: [] }, ...over };
}
function kitNextRef() { let max = 0; for (const s of S.sites.values()) { const m = /SDT-(\d+)/.exec(s.ref || ""); if (m) max = Math.max(max, +m[1]); } return "SDT-" + String(max + 1).padStart(3, "0"); }
function kitNextCode(rows, prefix) { let max = 0; for (const r of rows) { const m = new RegExp("^" + prefix.replace("-", "\\-") + "(\\d+)$", "i").exec(r.code || ""); if (m) max = Math.max(max, +m[1]); } return prefix + String(max + 1).padStart(2, "0"); }
const getPath = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
function setPath(o, p, v) { const ks = p.split("."); let a = o; for (let i = 0; i < ks.length - 1; i++) { a = a[ks[i]] ??= (/^\d+$/.test(ks[i + 1]) ? [] : {}); } a[ks[ks.length - 1]] = v; }

/* ---------- Contrôles de complétude ---------- */
function kitChecks(x) {
  const out = { client: [], biens: [], visite: [], capitaux: [], consultation: [], offres: [] };
  const answered = KIT_Q.filter(([k]) => (x.client[k] || "").trim()).length;
  if (answered < KIT_Q.length) out.client.push(`${KIT_Q.length - answered} rubrique(s) du questionnaire non renseignée(s)`);
  const codes = new Map(); x.biens.forEach(b => { if (b.code) codes.set(b.code.toUpperCase(), (codes.get(b.code.toUpperCase()) || 0) + 1); });
  for (const [c, n] of codes) if (n > 1) out.biens.push(`code ${c} utilisé ${n} fois`);
  const nb = x.biens.filter(b => b.code || b.description);
  if (!nb.length) out.biens.push("inventaire vide");
  nb.forEach(b => { if (!b.code) out.biens.push(`bien « ${b.description || "?"} » sans code`); else if (kitBienTotal(b) == null) out.biens.push(`${b.code} : quantité ou valeur manquante`); else if (!(b.source || "").trim()) out.biens.push(`${b.code} : source de valorisation manquante`); });
  if (!x.visite.date || !x.visite.visiteur) out.visite.push("date ou visiteur non renseigné");
  const vides = x.visite.constats.filter(c => !(c.constat || "").trim()).length; if (vides) out.visite.push(`${vides} thème(s) sans constat`);
  x.visite.constats.filter(c => c.priorite === "Élevée" && !(c.recommandation || "").trim()).forEach(c => out.visite.push(`${c.code} : priorité élevée sans recommandation`));
  x.visite.constats.filter(c => c.bien && !codes.has(c.bien.toUpperCase())).forEach(c => out.visite.push(`${c.code} : code bien ${c.bien} absent de l'inventaire`));
  if (!x.capitaux.length) out.capitaux.push("aucun capital proposé");
  x.capitaux.forEach(r => {
    const isPE = /^PE-/i.test(r.code || "");
    if (!r.code) out.capitaux.push("ligne sans code bien");
    else if (!isPE && kitCount(x.biens, r.code) !== 1) out.capitaux.push(`${r.code} : introuvable ou en double dans l'inventaire`);
    if (kitNum(r.propose) == null) out.capitaux.push(`${r.code || "?"} : capital proposé manquant`);
    const e = kitEcart(x, r); if (e && !(r.justificatif || "").trim()) out.capitaux.push(`${r.code} : écart de ${fmtFcfa(e)} non justifié`);
    if (isPE && !(r.base || "").trim()) out.capitaux.push(`${r.code} : durée et base des pertes d'exploitation à documenter`);
    if (!(r.validation || "").trim()) out.capitaux.push(`${r.code || "?"} : non validé`);
  });
  const nonCouverts = x.biens.filter(b => b.code && kitCount(x.capitaux, b.code) === 0); if (nonCouverts.length) out.capitaux.push(`${nonCouverts.length} bien(s) de l'inventaire sans capital : ${nonCouverts.slice(0, 5).map(b => b.code).join(", ")}${nonCouverts.length > 5 ? "…" : ""}`);
  const c = x.consultation; if (!c.dateEffet || !c.dateLimite) out.consultation.push("date d'effet ou date limite manquante");
  if (!c.demandes.length) out.consultation.push("aucune demande de cotation");
  c.demandes.forEach(d => { if (!d.code) out.consultation.push("demande sans code"); if (d.bien && kitCapitalPropose(x, d.bien) == null) out.consultation.push(`${d.code} : capital introuvable pour ${d.bien}`); if (!d.garantie) out.consultation.push(`${d.code || "?"} : garantie non précisée`); });
  const o = x.offres; if (!o.synthese.length) out.offres.push("aucune offre saisie");
  o.synthese.forEach(s => { if (kitNum(s.prime) == null) out.offres.push(`${s.assureur || "?"} : prime manquante`); if (s.validite && s.validite < today()) out.offres.push(`${s.assureur} : offre expirée le ${fmtDate(s.validite)}`); });
  for (const s of o.synthese) { if (!s.assureur) continue; const manq = c.demandes.filter(d => !o.details.some(r => r.assureur === s.assureur && r.demande === d.code)); if (manq.length && c.demandes.length) out.offres.push(`${s.assureur} : ${manq.length} demande(s) sans réponse détaillée`); }
  o.details.filter(r => r.statut === "À confirmer").forEach(r => out.offres.push(`${r.assureur} / ${r.demande} : à confirmer`));
  return out;
}

/* ---------- Liste ---------- */
VIEWS.kit = function () {
  if (!S.canWrite) return needWriteView("Dossiers clients");
  const list = [...S.sites.values()].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  const rows = list.map(x => { x = kitNorm(x); const cap = kitSum(x.capitaux, r => kitNum(r.propose)); const primes = x.offres.synthese.map(s => kitNum(s.prime)).filter(v => v != null); const ch = kitChecks(x); const nAl = Object.values(ch).reduce((s, a) => s + a.length, 0);
    return `<tr class="click" data-act="open-site" data-id="${esc(x.id)}"><td><span class="mono small">${esc(x.ref)}</span><div class="cell-sub">v${esc(x.version)}</div></td><td><div class="cell-title">${esc(x.entrepriseNom || "—")}</div><div class="cell-sub">${esc(x.nomSite || "")}</div></td><td><span class="pill ${x.statut === "Décision prise" ? "s-ok" : x.statut === "Classé" ? "s-neutral" : "s-info"}">${esc(x.statut)}</span></td><td class="r num hide-sm">${fmtFcfa(cap)}</td><td class="r num hide-sm">${primes.length ? fmtFcfa(Math.min(...primes)) + `<div class="cell-sub">${primes.length} offre(s)</div>` : "—"}</td><td class="hide-sm">${nAl ? `<span class="pill s-warn">${nAl} point(s)</span>` : `<span class="pill s-ok">Complet</span>`}</td><td class="hide-sm small muted">${fmtDate(x.updatedAt)}</td></tr>`; }).join("");
  return `<div class="page-head"><div><div class="eyebrow">Courtage</div><h1>Dossiers clients</h1><p class="sub">Questionnaire, biens, visite, capitaux, cotation et offres dans un seul dossier. Tout est calculé et enregistré automatiquement.</p></div>
  <div class="actions"><button type="button" class="primary" data-act="new-site">Nouveau dossier client</button></div></div>
  <div class="panel">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Référence</th><th>Client</th><th>Statut</th><th class="r hide-sm">Capitaux proposés</th><th class="r hide-sm">Meilleure prime</th><th class="hide-sm">Contrôles</th><th class="hide-sm">Mis à jour</th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState("Aucun dossier client", "Créez votre premier dossier : choisissez l'entreprise et commencez la saisie.", `<button type="button" class="primary" data-act="new-site">Nouveau dossier client</button>`)}</div>`;
};
ACTIONS["open-site"] = d => go("site-" + d.id);
function kitNorm(x) { const b = kitNewSite(); return { ...b, ...x, client: { ...(x.client || {}) }, visite: { ...b.visite, ...(x.visite || {}), constats: (x.visite && x.visite.constats) || [] }, consultation: { ...b.consultation, ...(x.consultation || {}), demandes: (x.consultation && x.consultation.demandes) || [] }, offres: { synthese: (x.offres && x.offres.synthese) || [], details: (x.offres && x.offres.details) || [] }, biens: x.biens || [], capitaux: x.capitaux || [] }; }

function kitPrefillFromEntreprise(eid) {
  const e = S.entreprises.get(eid); if (!e) return {};
  const pr = prospectOf(eid) || {};
  return { entrepriseId: eid, entrepriseNom: e.raisonSociale, client: {
    raisonIfu: [e.raisonSociale, e.ifu ? "IFU " + e.ifu : ""].filter(Boolean).join(" — "),
    interlocuteur: [pr.interlocuteur || e.responsable, pr.contactDirect || e.telephone, e.email].filter(Boolean).join(" · "),
    adresse: [e.adresse, e.quartier, e.ville, e.lat != null ? `GPS ${Number(e.lat).toFixed(5)}, ${Number(e.lon).toFixed(5)}` : ""].filter(Boolean).join(", "),
    activite: e.activite || "", contrat: pr.assureurActuel ? "Assureur actuel : " + pr.assureurActuel : "" } };
}
ACTIONS["new-site"] = d => {
  if (!requireWrite()) return;
  const names = [...S.entreprises.values()].sort((a, b) => (a.raisonSociale || "").localeCompare(b.raisonSociale || "", "fr"));
  const pre = d.id ? S.entreprises.get(d.id) : null;
  openModal("Nouveau dossier client", `<div class="grid g2">
    <label class="span2">Entreprise (annuaire)<input id="ns-ent" list="dl-ents" value="${esc(pre ? pre.raisonSociale : "")}" placeholder="Tapez pour rechercher, ou saisissez un nom libre"></label>
    <label class="span2">Lieu assuré (facultatif)<input id="ns-site" placeholder="Ex. Entrepôt de Zongo"></label></div>
    <datalist id="dl-ents">${names.slice(0, 3000).map(e => `<option value="${esc(e.raisonSociale)}">${esc([e.ville, e.quartier].filter(Boolean).join(" · "))}</option>`).join("")}</datalist>
`,
    `<button type="button" data-close>Annuler</button><button type="button" class="primary" id="ns-ok">Ouvrir le dossier</button>`, "narrow");
  $("#ns-ok").onclick = async () => {
    const nom = $("#ns-ent").value.trim(); if (!nom) { toast("Indiquez l'entreprise.", true); return; }
    const ref = kitNextRef();
    const e = pre && pre.raisonSociale === nom ? pre : names.find(x => x.raisonSociale === nom);
    const pf = e ? kitPrefillFromEntreprise(e.id) : { entrepriseNom: nom, client: {} };
    const x = kitNewSite({ ...pf, ref, nomSite: $("#ns-site").value.trim() });
    x.client.reference = ref + (x.nomSite ? " — " + x.nomSite : "");
    x.client.dateCharge = `${fmtDate(today())} · ${S.me.name || "chargé"} · version 1`;
    const id = uid("s");
    if (await saveDoc("sites", id, x, "dossier client créé", `${ref} ${nom}`)) { closeModal(); go("site-" + id); }
  };
};

/* ---------- Dossier site : état local + enregistrement automatique ---------- */
const KS = { id: null, x: null, dirty: false, saving: false, again: false, timer: null, saved: null, err: false, step: "client", photos: new Map(), unsubPhotos: null, lastAudit: 0, remoteAt: null };
function kitLoad(id) {
  const src = S.sites.get(id); if (!src) return false;
  if (KS.id !== id) {
    if (KS.unsubPhotos) KS.unsubPhotos(); KS.photos = new Map();
    if (KS.dirty) kitSave();
    KS.id = id; KS.x = null; KS.dirty = false; KS.saving = false; KS.step = ls("kitstep:" + id) || "client";
    KS.unsubPhotos = S.db ? S.db.collection("photos").where("siteId", "==", id).onSnapshot(s => { KS.photos = new Map(s.docs.map(d => [d.id, { ...d.data(), id: d.id }])); if (S.route.view === "site") kitRefreshPhotos(); }, () => {}) : null;
  }
  if (!KS.x || (!KS.dirty && !KS.saving)) { KS.x = kitNorm(JSON.parse(JSON.stringify(src))); KS.remoteAt = src.updatedAt; }
  return true;
}
function kitStatus(txt, cls = "") { const el = $("#kit-save"); if (el) { el.textContent = txt; el.className = "small " + cls; } }
function kitChanged(structural) {
  KS.dirty = true; kitStatus("Modifications en cours…", "muted");
  clearTimeout(KS.timer); KS.timer = setTimeout(kitSave, 1200);
  if (structural) kitRenderStep(); else kitRecalc();
}
async function kitSave() {
  if (!KS.dirty || !KS.x) return;
  if (KS.saving) { KS.again = true; return; }
  if (!S.canWrite || S.readOnlyForced) { kitStatus("Lecture seule : non enregistré", ""); return; }
  KS.saving = true; KS.dirty = false; const id = KS.id;
  const body = clean({ ...KS.x, updatedAt: nowIso(), updatedBy: S.me.id || null }); delete body.id;
  try {
    await withRetry(() => S.db.collection("sites").doc(id).set(body));
    KS.saved = new Date(); KS.err = false; KS.remoteAt = body.updatedAt;
    S.sites.set(id, { ...body, id });
    kitStatus("Enregistré à " + KS.saved.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), "muted");
    if (Date.now() - KS.lastAudit > 5 * 60000) { KS.lastAudit = Date.now(); logAudit("dossier client modifié", { col: "sites", id, label: `${body.ref} ${body.entrepriseNom}` }); }
  } catch (e) { KS.dirty = true; KS.err = true; kitStatus("Échec de l'enregistrement — nouvel essai automatique", ""); toast(dbErr(e), true); setTimeout(kitSave, 5000); }
  KS.saving = false;
  if (KS.again || KS.dirty) { KS.again = false; setTimeout(kitSave, 300); }
}
window.addEventListener("hashchange", () => { if (KS.dirty) kitSave(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && KS.dirty) kitSave(); });

/* ---------- Vue dossier site ---------- */
VIEWS.site = function (id) {
  if (!S.canWrite) return needWriteView("Dossier site");
  if (!kitLoad(id)) return S.loaded.sites ? emptyState("Dossier introuvable", "Ce dossier n'existe pas ou a été supprimé.", `<button type="button" onclick="location.hash='kit'">Retour aux dossiers clients</button>`) : `<div class="loading">Chargement…</div>`;
  const x = KS.x;
  return `<div class="page-head"><div><div class="eyebrow"><a href="#kit">Dossiers clients</a> / <span class="mono">${esc(x.ref)}</span> · version ${esc(x.version)}</div><h1>${esc(x.entrepriseNom || "Client")}${x.nomSite ? ` <span class="muted" style="font-weight:500">— ${esc(x.nomSite)}</span>` : ""}</h1>
    <div class="row" style="gap:10px;margin-top:8px;align-items:center"><select id="kit-statut" style="width:auto" aria-label="Statut du dossier">${KIT_STATUTS.map(s => opt(s, s, x.statut)).join("")}</select>${x.entrepriseId ? `<a class="small" href="#fiche-${esc(x.entrepriseId)}">Fiche entreprise</a>` : ""}<span id="kit-save" class="small muted">${KS.saved ? "Enregistré" : "Enregistrement automatique"}</span></div></div>
    <div class="actions"><button type="button" data-act="kit-pdf">Dossier PDF</button><button type="button" data-act="kit-xlsx">Export Excel</button>${S.isAdmin ? `<button type="button" class="danger" data-act="kit-del">Supprimer</button>` : ""}</div></div>
  <div id="kit-summary"></div>
  <div class="tabs" role="tablist" id="kit-tabs"></div>
  <div id="kit-step"></div>
  <datalist id="dl-themes">${KIT_THEMES.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
  <datalist id="dl-garanties">${KIT_GARANTIES.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
  <datalist id="dl-assureurs">${kitKnownInsurers().map(t => `<option value="${esc(t)}">`).join("")}</datalist>`;
};
VIEWS.site.noAuto = true;
VIEWS.site.after = function () {
  if (!$("#kit-step")) return;
  kitRenderStep();
  $("#kit-statut").addEventListener("change", ev => { KS.x.statut = ev.target.value; kitChanged(false); });
  const root = $("#main");
  root.oninput = ev => { const p = ev.target.dataset.kp; if (!p) return; const t = ev.target.dataset.kt; setPath(KS.x, p, t === "num" ? toNum(ev.target.value) : ev.target.value); kitChanged(false); };
  root.onchange = ev => { const el = ev.target; if (el.dataset.kp && el.tagName === "SELECT") { setPath(KS.x, el.dataset.kp, el.value); kitChanged(false); } if (el.dataset.photoFor) kitAddPhotos(el.dataset.photoFor, el.files); };
};
function kitKnownInsurers() { const s = new Set(); for (const x of S.sites.values()) for (const o of ((x.offres || {}).synthese || [])) if (o.assureur) s.add(o.assureur); for (const d of S.dossiers.values()) if (d.contrat && d.contrat.compagnie) s.add(d.contrat.compagnie); return [...s].sort(); }

function kitTabs(ch) {
  $("#kit-tabs").innerHTML = KIT_STEPS.map(([k, l], i) => `<button type="button" role="tab" aria-selected="${KS.step === k}" data-act="kit-step" data-s="${k}">${i + 1}. ${esc(l)} ${ch[k].length ? `<span class="pill s-warn" style="padding:0 6px">${ch[k].length}</span>` : `<span class="pill s-ok" style="padding:0 6px">✓</span>`}</button>`).join("");
}
function kitRenderStep() {
  const x = KS.x; if (!x || !$("#kit-step")) return; const ch = kitChecks(x); kitTabs(ch);
  const f = { client: kitStepClient, biens: kitStepBiens, visite: kitStepVisite, capitaux: kitStepCapitaux, consultation: kitStepConsultation, offres: kitStepOffres }[KS.step];
  $("#kit-step").innerHTML = f(x) + `<div id="kit-checks">${kitChecklist(ch[KS.step])}</div>`;
  kitRecalc(); kitRefreshPhotos();
}
ACTIONS["kit-step"] = d => { KS.step = d.s; ls("kitstep:" + KS.id, d.s); kitRenderStep(); };
function kitChecklist(items) { return items.length ? `<div class="banner warn" style="margin-top:14px"><div><b>Reste à compléter :</b><ul style="margin:6px 0 0;padding-left:18px">${items.slice(0, 12).map(i => `<li>${esc(i)}</li>`).join("")}${items.length > 12 ? `<li>… et ${items.length - 12} autre(s)</li>` : ""}</ul></div></div>` : ""; }

function kitRecalc() {
  const x = KS.x; if (!x || !$("#kit-step")) return;
  const ch = kitChecks(x); kitTabs(ch); const ck = $("#kit-checks"); if (ck) ck.innerHTML = kitChecklist(ch[KS.step]);
  $$("[data-calc]").forEach(el => { const [tbl, i, k] = el.dataset.calc.split("."); const col = KIT_COLS[tbl].find(c => c.k === k); const row = getPath(x, KIT_PATH[tbl])[+i]; if (!row) return; const v = col.f(row, x); el.textContent = v == null ? "—" : (k === "ecart" && v > 0 ? "+" : "") + fmtNum(Math.round(v)); el.style.color = k === "ecart" && v ? (row.justificatif ? "var(--warn)" : "var(--bad)") : ""; });
  const inv = kitSum(x.biens, kitBienTotal), cap = kitSum(x.capitaux, r => kitNum(r.propose)), pe = kitSum(x.capitaux.filter(r => /^PE-/i.test(r.code || "")), r => kitNum(r.propose));
  const prio = x.visite.constats.filter(c => c.priorite === "Élevée").length; const primes = x.offres.synthese.filter(s => kitNum(s.prime) != null); const best = primes.sort((a, b) => kitNum(a.prime) - kitNum(b.prime))[0];
  const sum = $("#kit-summary"); if (sum) sum.innerHTML = `<div class="kpis"><div class="kpi"><span class="v">${fmtNum(inv)}</span><span class="l">Valeur d'inventaire (FCFA)</span><span class="d">${x.biens.filter(b => b.code).length} bien(s)</span></div><div class="kpi"><span class="v">${fmtNum(cap)}</span><span class="l">Capitaux proposés (FCFA)</span><span class="d">dont PE ${fmtNum(pe)}</span></div><div class="kpi"><span class="v">${x.visite.constats.filter(c => (c.constat || "").trim()).length}</span><span class="l">Constats de visite</span><span class="d">${prio} priorité(s) élevée(s) · ${KS.photos.size} photo(s)</span></div><div class="kpi"><span class="v">${x.consultation.demandes.length}</span><span class="l">Demandes de cotation</span><span class="d">${x.consultation.dateLimite ? "limite " + fmtDate(x.consultation.dateLimite) : "date limite à fixer"}</span></div><div class="kpi"><span class="v">${best ? fmtNum(kitNum(best.prime)) : "—"}</span><span class="l">Meilleure prime TTC</span><span class="d">${best ? esc(best.assureur || "") + ` · ${primes.length} offre(s)` : "aucune offre"}</span></div></div>`;
  const tot = $("#kit-tot-biens"); if (tot) tot.textContent = fmtFcfa(inv);
  const tc = $("#kit-tot-cap"); if (tc) tc.textContent = fmtFcfa(cap);
  const ti = $("#kit-tot-inv"); if (ti) ti.textContent = fmtFcfa(kitSum(x.capitaux, r => kitInventaire(x, r.code)));
}

/* ---------- Grille éditable générique ---------- */
function kitCell(tbl, i, c, row, x) {
  const path = `${KIT_PATH[tbl]}.${i}.${c.k}`; const id = "k_" + path.replace(/\./g, "_"); const v = row[c.k] ?? "";
  const base = `id="${id}" data-kp="${path}" aria-label="${esc(c.l)}"`;
  if (c.t === "calc") return `<span class="num" data-calc="${tbl}.${i}.${c.k}" style="display:block;text-align:right;font-weight:600">—</span>`;
  if (c.t === "num") return `<input ${base} data-kt="num" inputmode="decimal" class="num" style="text-align:right" value="${esc(v)}">`;
  if (c.t === "date") return `<input ${base} type="date" value="${esc(v)}">`;
  if (c.t === "area") return `<textarea ${base} rows="2" style="min-height:44px">${esc(v)}</textarea>`;
  if (c.t === "select") return `<select ${base}>${opt("", "—", v)}${c.o.map(o => opt(o, o, v)).join("")}</select>`;
  if (c.t === "bien" || c.t === "capcode") { const src = c.t === "bien" ? x.biens : x.capitaux; const codes = [...new Set(src.map(b => b.code).filter(Boolean))]; const lab = code => { const b = x.biens.find(r => r.code === code); return b ? `${code} — ${b.description || b.categorie || ""}` : code; };
    return `<select ${base}>${opt("", "—", v)}${codes.map(cd => opt(cd, lab(cd), v)).join("")}${c.t === "bien" && tbl === "capitaux" ? opt("PE-01", "PE-01 — Pertes d'exploitation", v) : ""}${v && !codes.includes(v) && v !== "PE-01" ? opt(v, v + " (inconnu)", v) : ""}</select>`; }
  if (c.t === "demcode") { const codes = x.consultation.demandes.map(d => d.code).filter(Boolean); return `<select ${base}>${opt("", "—", v)}${codes.map(cd => opt(cd, cd + " — " + (x.consultation.demandes.find(d => d.code === cd).garantie || ""), v)).join("")}${v && !codes.includes(v) ? opt(v, v, v) : ""}</select>`; }
  if (c.t === "assureur") { const ins = [...new Set(x.offres.synthese.map(s => s.assureur).filter(Boolean))]; return `<select ${base}>${opt("", "—", v)}${ins.map(a => opt(a, a, v)).join("")}${v && !ins.includes(v) ? opt(v, v, v) : ""}</select>`; }
  if (c.t === "photos") return `<div class="kit-photos" data-photos="${esc(row.code || "")}"></div><label class="btn sm" style="flex-direction:row;cursor:pointer;margin-top:4px">Ajouter une photo<input type="file" accept="image/*" capture="environment" multiple hidden data-photo-for="${esc(row.code || "")}"></label>`;
  return `<input ${base} value="${esc(v)}" ${c.list ? `list="${c.list}"` : ""} ${c.t === "code" ? 'class="mono"' : ""}>`;
}
function kitGrid(tbl, x, opts = {}) {
  const cols = KIT_COLS[tbl]; const rows = getPath(x, KIT_PATH[tbl]);
  return `<div class="table-wrap kit-grid"><table><thead><tr>${cols.map(c => `<th style="min-width:${c.w}px" class="${c.t === "num" || c.t === "calc" ? "r" : ""}">${esc(c.l)}</th>`).join("")}<th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr>${cols.map(c => `<td>${kitCell(tbl, i, c, r, x)}</td>`).join("")}<td style="white-space:nowrap"><button type="button" class="sm ghost" data-act="kit-row-up" data-t="${tbl}" data-i="${i}" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="sm ghost" data-act="kit-row-del" data-t="${tbl}" data-i="${i}" aria-label="Supprimer la ligne">✕</button></td></tr>`).join("") || `<tr><td colspan="${cols.length + 1}" class="muted small">Aucune ligne pour l'instant.</td></tr>`}
    ${opts.foot || ""}</tbody></table></div>
    <div class="actions" style="margin-top:10px"><button type="button" class="sm" data-act="kit-row-add" data-t="${tbl}">Ajouter une ligne</button>${opts.actions || ""}</div>`;
}
ACTIONS["kit-row-add"] = d => { const rows = getPath(KS.x, KIT_PATH[d.t]); const r = {}; if (KIT_PREFIX[d.t]) r.code = kitNextCode(rows, KIT_PREFIX[d.t]); if (d.t === "biens") r.qte = 1; rows.push(r); kitChanged(true); setTimeout(() => { const inp = $$(`#kit-step tbody tr:nth-child(${rows.length}) input, #kit-step tbody tr:nth-child(${rows.length}) select`)[1]; if (inp) inp.focus(); }, 30); };
ACTIONS["kit-row-del"] = d => { const rows = getPath(KS.x, KIT_PATH[d.t]); const r = rows[+d.i]; const filled = Object.values(r).some(v => v != null && v !== ""); rows.splice(+d.i, 1); kitChanged(true); if (filled) toast("Ligne supprimée."); };
ACTIONS["kit-row-up"] = d => { const rows = getPath(KS.x, KIT_PATH[d.t]); const i = +d.i; [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; kitChanged(true); };

/* ---------- Étapes ---------- */
function kitStepClient(x) {
  return `<div class="panel"><div class="panel-h"><h3>Questionnaire client</h3><span class="muted small">${KIT_Q.filter(([k]) => (x.client[k] || "").trim()).length} / ${KIT_Q.length} rubriques renseignées</span></div><div class="panel-b"><div class="grid g2">
    ${KIT_Q.map(([k, l, h]) => `<label>${esc(l)}<textarea id="k_client_${k}" data-kp="client.${k}" rows="${["reference", "dateCharge", "raisonIfu", "occupation"].includes(k) ? 1 : 3}" placeholder="${esc(h)}" style="min-height:${["reference", "dateCharge", "raisonIfu", "occupation"].includes(k) ? 38 : 76}px">${esc(x.client[k] || "")}</textarea></label>`).join("")}
  </div></div></div>`;
}
function kitStepBiens(x) {
  return `<div class="panel"><div class="panel-h"><h3>Inventaire des biens</h3></div><div class="panel-b">
  ${kitGrid("biens", x, { foot: `<tr><td colspan="6" class="r"><b>Total inventaire</b></td><td class="r num"><b id="kit-tot-biens"></b></td><td colspan="2"></td></tr>`, actions: `<label class="btn sm" style="flex-direction:row;cursor:pointer">Importer un inventaire (Excel/CSV)<input type="file" id="kit-imp-biens" accept=".xlsx,.xls,.csv" hidden></label>` })}</div></div>`;
}
function kitStepVisite(x) {
  const v = x.visite;
  return `<div class="panel"><div class="panel-h"><h3>Rapport de visite et photos</h3></div><div class="panel-b stack">
    <div class="grid g3"><label>Date de visite<input type="date" id="k_v_date" data-kp="visite.date" value="${esc(v.date || "")}"></label><label>Visiteur<input id="k_v_vis" data-kp="visite.visiteur" value="${esc(v.visiteur || "")}"></label><label>Personnes rencontrées<input id="k_v_pers" data-kp="visite.personnes" value="${esc(v.personnes || "")}"></label></div>
    ${kitGrid("constats", x, { actions: `<button type="button" class="sm" data-act="kit-themes">Ajouter les 7 thèmes standard manquants</button>` })}</div></div>`;
}
function kitStepCapitaux(x) {
  return `<div class="panel"><div class="panel-h"><h3>Capitaux à soumettre</h3></div><div class="panel-b">
  ${kitGrid("capitaux", x, { foot: `<tr><td colspan="2" class="r"><b>Totaux</b></td><td class="r num"><b id="kit-tot-inv"></b></td><td class="r num"><b id="kit-tot-cap"></b></td><td colspan="5"></td></tr>`, actions: `<button type="button" class="sm" data-act="kit-cap-from-biens">Reprendre tous les biens de l'inventaire</button><button type="button" class="sm" data-act="kit-cap-pe">Ajouter la ligne Pertes d'exploitation (PE-01)</button>` })}</div></div>`;
}
function kitStepConsultation(x) {
  const c = x.consultation;
  return `<div class="panel"><div class="panel-h"><h3>Demande de cotation</h3></div><div class="panel-b stack">
    <div class="grid g4"><label>Version transmise<input id="k_c_ver" data-kp="version" data-kt="num" inputmode="numeric" value="${esc(x.version)}"></label><label>Date d'effet souhaitée<input type="date" id="k_c_eff" data-kp="consultation.dateEffet" value="${esc(c.dateEffet || "")}"></label><label>Date limite de réponse<input type="date" id="k_c_lim" data-kp="consultation.dateLimite" value="${esc(c.dateLimite || "")}"></label><label>Annexes jointes<input id="k_c_ann" data-kp="consultation.annexes" value="${esc(c.annexes || "")}" placeholder="Inventaire, rapport de visite, plan…"></label></div>
    ${kitGrid("demandes", x, { actions: `<button type="button" class="sm" data-act="kit-dem-from-cap">Créer une demande par capital</button><button type="button" class="sm primary" data-act="kit-pdf-cotation">Demande de cotation (PDF)</button>` })}</div></div>`;
}
function kitStepOffres(x) {
  const o = x.offres; const primes = o.synthese.map(s => kitNum(s.prime)).filter(v => v != null); const min = primes.length ? Math.min(...primes) : null;
  const ins = o.synthese.map(s => s.assureur).filter(Boolean);
  const matrix = ins.length && x.consultation.demandes.length ? `<div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Comparatif par garantie</h3><span class="muted small">calculé à partir du détail ci-dessous</span></div><div class="table-wrap"><table><thead><tr><th>Demande</th><th class="r">Capital demandé</th>${ins.map(a => `<th>${esc(a)}</th>`).join("")}</tr></thead><tbody>${x.consultation.demandes.map(d => `<tr><td><span class="mono small">${esc(d.code)}</span><div class="cell-sub">${esc(d.garantie || "")}</div></td><td class="r num small">${fmtNum(kitCapitalPropose(x, d.bien))}</td>${ins.map(a => { const r = o.details.find(z => z.assureur === a && z.demande === d.code); if (!r) return `<td><span class="pill s-neutral">Silencieuse</span></td>`; const cls = { "Acceptée": "s-ok", "Acceptée avec réserves": "s-warn", "Modifiée": "s-warn", "Refusée": "s-bad", "À confirmer": "s-neutral" }[r.statut] || "s-neutral"; const cap = kitNum(r.capital), dem = kitCapitalPropose(x, d.bien); return `<td><span class="pill ${cls}">${esc(r.statut || "—")}</span><div class="cell-sub num">${cap != null ? fmtNum(cap) : ""}${cap != null && dem != null && cap < dem ? ` <b style="color:var(--bad)">(−${fmtNum(dem - cap)})</b>` : ""}</div><div class="cell-sub">${esc(r.franchise ? "Franchise : " + r.franchise : "")}</div></td>`; }).join("")}</tr>`).join("")}
    <tr><td><b>Prime TTC</b></td><td></td>${ins.map(a => { const p = kitNum((o.synthese.find(s => s.assureur === a) || {}).prime); return `<td class="num"><b style="${p != null && p === min ? "color:var(--ok)" : ""}">${p != null ? fmtFcfa(p) : "—"}</b>${p != null && p === min && primes.length > 1 ? `<div class="cell-sub">la moins chère</div>` : ""}</td>`; }).join("")}</tr></tbody></table></div></div>` : "";
  return `<div class="panel"><div class="panel-h"><h3>Synthèse par assureur</h3></div><div class="panel-b">${kitGrid("synthese", x, { actions: `<button type="button" class="sm primary" data-act="kit-pdf-offres">Tableau comparatif (PDF)</button>${S.canWrite ? `<button type="button" class="sm" data-act="kit-to-contrat">Transformer l'offre retenue en contrat</button>` : ""}` })}</div></div>
  <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Détail par garantie</h3></div><div class="panel-b">${kitGrid("details", x, { actions: `<button type="button" class="sm" data-act="kit-det-fill">Préparer les lignes pour chaque assureur et chaque demande</button>` })}</div></div>${matrix}`;
}

/* ---------- Assistants ---------- */
ACTIONS["kit-themes"] = () => { const have = new Set(KS.x.visite.constats.map(c => c.theme)); KIT_THEMES.filter(t => !have.has(t)).forEach(t => KS.x.visite.constats.push({ code: kitNextCode(KS.x.visite.constats, "C-"), theme: t })); kitChanged(true); };
ACTIONS["kit-cap-from-biens"] = () => { let n = 0; for (const b of KS.x.biens) if (b.code && kitCount(KS.x.capitaux, b.code) === 0) { KS.x.capitaux.push({ code: b.code, nature: [b.categorie, b.description].filter(Boolean).join(" — "), propose: kitBienTotal(b), base: b.categorie === "Marchandises et stocks" ? "Valeur d'achat, pic annuel" : "Valeur à neuf" }); n++; } kitChanged(true); toast(n ? `${n} capital(aux) ajouté(s) depuis l'inventaire.` : "Tous les biens ont déjà une ligne de capital."); };
ACTIONS["kit-cap-pe"] = () => { if (kitCount(KS.x.capitaux, "PE-01")) { toast("La ligne PE-01 existe déjà.", true); return; } KS.x.capitaux.push({ code: "PE-01", nature: "Pertes d'exploitation (marge brute)", base: "Durée d'indemnisation : 12 mois" }); kitChanged(true); };
ACTIONS["kit-dem-from-cap"] = () => { let n = 0; for (const c of KS.x.capitaux) if (c.code && !KS.x.consultation.demandes.some(d => d.bien === c.code)) { KS.x.consultation.demandes.push({ code: kitNextCode(KS.x.consultation.demandes, "D-"), bien: c.code, garantie: /^PE-/i.test(c.code) ? "Pertes d'exploitation" : "Incendie et risques annexes", clauses: /^PE-/i.test(c.code) ? (c.base || "") : "" }); n++; } kitChanged(true); toast(n ? `${n} demande(s) créée(s).` : "Chaque capital a déjà sa demande."); };
ACTIONS["kit-det-fill"] = () => { const o = KS.x.offres; let n = 0; for (const s of o.synthese) { if (!s.assureur) continue; for (const d of KS.x.consultation.demandes) if (!o.details.some(r => r.assureur === s.assureur && r.demande === d.code)) { o.details.push({ assureur: s.assureur, demande: d.code, garantie: d.garantie, statut: "À confirmer" }); n++; } } kitChanged(true); toast(n ? `${n} ligne(s) préparée(s), statut « À confirmer ».` : "Ajoutez d'abord les assureurs dans la synthèse et les demandes de cotation."); };
ACTIONS["kit-del"] = async () => { if (!await confirmBox("Supprimer le dossier site", `Supprimer définitivement le dossier ${KS.x.ref} et ses photos ?`, "Supprimer")) return; const id = KS.id; for (const p of KS.photos.keys()) await S.db.collection("photos").doc(p).delete().catch(() => {}); KS.dirty = false; clearTimeout(KS.timer); if (await deleteDoc("sites", id, KS.x.ref)) { KS.id = null; go("kit"); } };
ACTIONS["kit-to-contrat"] = async () => {
  await kitSave(); const x = KS.x; const s = x.offres.synthese.filter(o => kitNum(o.prime) != null).sort((a, b) => kitNum(a.prime) - kitNum(b.prime));
  if (!s.length) { toast("Saisissez au moins une offre avec sa prime.", true); return; }
  openModal("Transformer l'offre retenue en contrat", `<label>Offre retenue<select id="tc-off">${s.map((o, i) => opt(i, `${o.assureur} — ${fmtFcfa(o.prime)}`, 0)).join("")}</select></label><p class="muted small">Un dossier d'assurance est créé avec la compagnie et la prime ; complétez ensuite le numéro de police et les dates pour convertir le prospect en client.</p>`, `<button type="button" data-close>Annuler</button><button type="button" class="primary" id="tc-ok">Créer le dossier d'assurance</button>`, "narrow");
  $("#tc-ok").onclick = async () => {
    const o = s[+$("#tc-off").value]; const eid = x.entrepriseId || uid("x");
    const body = { numero: `DOS-${new Date().getFullYear()}-${String(S.dossiers.size + 1).padStart(4, "0")}`, entrepriseId: eid, entrepriseNom: x.entrepriseNom, entreprise: { raisonSociale: x.entrepriseNom, adresse: x.client.adresse || "", activite: x.client.activite || "" }, interlocuteur: x.client.interlocuteur || "", branches: ["incendie", ...(x.capitaux.some(c => /^PE-/i.test(c.code || "")) ? ["pertes"] : [])], reponses: {}, capitaux: x.capitaux.map(c => ({ libelle: `${c.code} ${c.nature || ""}`.trim(), branche: /^PE-/i.test(c.code || "") ? "pertes" : "incendie", montant: kitNum(c.propose) })), garanties: x.consultation.demandes.map(d => d.garantie).filter(Boolean).join(", "), franchises: x.consultation.demandes.map(d => d.franchise).filter(Boolean).join(" ; "), contratsExistants: [], sinistres: [], documents: [{ nom: `Dossier client ${x.ref}`, type: "Autre", reference: "#site-" + KS.id, date: today() }], statut: "Offre présentée", primeEstimee: kitNum(o.prime), tauxCommission: S.params.tauxCommissionDefaut, contrat: { compagnie: o.assureur, prime: kitNum(o.prime), commission: Math.round(kitNum(o.prime) * S.params.tauxCommissionDefaut / 100), paiement: "En attente", garanties: x.consultation.demandes.map(d => d.garantie).filter(Boolean).join(", "), police: "", effet: x.consultation.dateEffet || "", echeance: "" }, siteId: KS.id, commercial: S.me.id };
    const id = uid("d"); if (await saveDoc("dossiers", id, body, "contrat préparé depuis dossier client", x.entrepriseNom)) { KS.x.statut = "Décision prise"; o.decision = (o.decision ? o.decision + "\n" : "") + "Offre retenue le " + fmtDate(today()); kitChanged(false); await kitSave(); closeModal(); go("dossier-" + id); }
  };
};

/* ---------- Import d'inventaire ---------- */
document.addEventListener("change", async ev => {
  if (ev.target.id !== "kit-imp-biens" || !ev.target.files[0]) return;
  try {
    const f = ev.target.files[0]; const wb = /\.csv$/i.test(f.name) ? XLSX.read(await f.text(), { type: "string" }) : XLSX.read(await f.arrayBuffer(), { type: "array" });
    let ws = wb.Sheets["Biens"] || wb.Sheets[wb.SheetNames[0]]; let rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });
    const hi = rows.findIndex(r => r.some(c => /code bien/i.test(String(c)))); const head = (hi >= 0 ? rows[hi] : rows[0]).map(h => norm(String(h)));
    const col = re => head.findIndex(h => re.test(h));
    const ix = { code: col(/code/), categorie: col(/categ/), description: col(/descr|modele|designation/), zone: col(/zone/), qte: col(/quant|qte/), pu: col(/unitaire|prix|pu/), source: col(/source|valoris/) };
    let n = 0; for (const r of rows.slice((hi >= 0 ? hi : 0) + 1)) { if (!r.some(c => String(c).trim())) continue; const b = {}; for (const [k, i] of Object.entries(ix)) if (i >= 0) b[k] = ["qte", "pu"].includes(k) ? toNum(r[i]) : String(r[i]).trim(); if (!b.code && !b.description) continue; if (!b.code) b.code = kitNextCode(KS.x.biens, "B-"); KS.x.biens.push(b); n++; }
    kitChanged(true); toast(`${n} bien(s) importé(s).`);
  } catch (e) { toast("Impossible de lire ce fichier d'inventaire.", true); }
});

/* ---------- Photos (compressées, stockées à part, confidentielles) ---------- */
function kitCompress(file) {
  return new Promise((res, rej) => { const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { let w = img.naturalWidth, h = img.naturalHeight; const m = 1280; if (Math.max(w, h) > m) { const r = m / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
      const cv = document.createElement("canvas"); let q = .72, data;
      for (let pass = 0; pass < 6; pass++) { cv.width = w; cv.height = h; cv.getContext("2d").drawImage(img, 0, 0, w, h); data = cv.toDataURL("image/jpeg", q); if (data.length < 190000) break; q -= .1; if (q < .4) { w = Math.round(w * .8); h = Math.round(h * .8); q = .6; } }
      URL.revokeObjectURL(url); res({ data, w, h }); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("image")); }; img.src = url; });
}
async function kitAddPhotos(code, files) {
  if (!code) { toast("Donnez d'abord un code au constat.", true); return; }
  if (!requireWrite()) return;
  for (const f of files) {
    try { kitStatus("Envoi de la photo…", "muted"); const { data, w, h } = await kitCompress(f); const pid = uid("p");
      await withRetry(() => S.db.collection("photos").doc(pid).set({ siteId: KS.id, constat: code, legende: "", data, w, h, date: nowIso(), auteur: S.me.id, nomFichier: f.name.slice(0, 120) }));
      kitStatus("Photo enregistrée", "muted");
    } catch (e) { toast(e.message === "image" ? "Format d'image non reconnu." : dbErr(e), true); }
  }
}
function kitRefreshPhotos() {
  $$("[data-photos]").forEach(el => { const code = el.dataset.photos; const ps = [...KS.photos.values()].filter(p => p.constat === code).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    el.innerHTML = ps.map(p => `<button type="button" class="ghost" data-act="kit-photo" data-id="${esc(p.id)}" style="padding:0;border:1px solid var(--line);margin:0 4px 4px 0" aria-label="Voir la photo"><img src="${esc(p.data)}" alt="${esc(p.legende || "Photo " + code)}" style="width:56px;height:42px;object-fit:cover;display:block;border-radius:4px"></button>`).join(""); });
  if (KS.x) kitRecalc();
}
ACTIONS["kit-photo"] = d => {
  const p = KS.photos.get(d.id); if (!p) return;
  openModal(`Photo — constat ${p.constat}`, `<img src="${esc(p.data)}" alt="" style="width:100%;border-radius:6px"><label>Légende<input id="ph-leg" value="${esc(p.legende || "")}"></label><p class="muted small">Prise le ${fmtDateTime(p.date)} · ${esc(personName(p.auteur))}</p>`, `<button type="button" class="danger" id="ph-del">Supprimer</button><button type="button" data-close>Fermer</button><button type="button" class="primary" id="ph-ok">Enregistrer la légende</button>`);
  $("#ph-ok").onclick = async () => { try { const body = clean({ ...p, legende: $("#ph-leg").value.trim() }); delete body.id; await S.db.collection("photos").doc(p.id).set(body); closeModal(); toast("Légende enregistrée."); } catch (e) { toast(dbErr(e), true); } };
  $("#ph-del").onclick = async () => { try { await S.db.collection("photos").doc(p.id).delete(); closeModal(); toast("Photo supprimée."); } catch (e) { toast(dbErr(e), true); } };
};

/* ---------- Exports ---------- */
const kitNums = v => v == null || v === "" ? "" : v;
ACTIONS["kit-xlsx"] = async () => {
  await kitSave(); const x = KS.x; const wb = XLSX.utils.book_new();
  const sheet = (name, title, intro, head, rows, widths) => { const aoa = [["SDT  |  " + title], [intro], [], head, ...rows]; const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = widths.map(w => ({ wch: w })); ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: head.length - 1 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: head.length - 1 } }]; XLSX.utils.book_append_sheet(wb, ws, name); };
  sheet("Client", "Questionnaire client", `Dossier ${x.ref} · version ${x.version} · ${x.entrepriseNom}${x.nomSite ? " — " + x.nomSite : ""} · Montants en FCFA.`, ["Information à recueillir", "Réponse du client / SDT", "Aide à la saisie"], KIT_Q.map(([k, l, h]) => [l, x.client[k] || "", h]), [26, 60, 45]);
  sheet("Biens", "Inventaire des biens", "Code unique par bien ou groupe homogène. Valeurs en FCFA.", KIT_COLS.biens.map(c => c.l), [...x.biens.map(b => [b.code || "", b.categorie || "", b.description || "", b.zone || "", kitNums(kitNum(b.qte)), kitNums(kitNum(b.pu)), kitNums(kitBienTotal(b)), b.source || ""]), ["", "", "", "", "", "Total", kitSum(x.biens, kitBienTotal), ""]], [10, 18, 28, 14, 9, 16, 16, 30]);
  sheet("Visite", "Rapport de visite et photos", `Date de visite : ${x.visite.date || ""}  |  Visiteur : ${x.visite.visiteur || ""}  |  Personnes rencontrées : ${x.visite.personnes || ""}`, ["Code constat", "Code bien", "Zone / thème", "Constat et preuve", "Recommandation", "Priorité", "Responsable / échéance", "Réf. photo", "Légende"], x.visite.constats.map(c => { const ps = [...KS.photos.values()].filter(p => p.constat === c.code); return [c.code || "", c.bien || "", c.theme || "", c.constat || "", c.recommandation || "", c.priorite || "", [c.responsable, c.echeance].filter(Boolean).join(" / "), ps.map(p => p.id).join(", "), ps.map(p => p.legende).filter(Boolean).join(" ; ")]; }), [10, 10, 26, 36, 36, 10, 20, 22, 26]);
  sheet("Capitaux", "Capitaux à soumettre", "Une ligne par bien ou groupe. Pertes d'exploitation sur une ligne PE-01.", ["Code bien", "Nature du capital", "Valeur inventaire FCFA", "Capital proposé FCFA", "Écart FCFA", "Base d'assurance / durée PE", "Justificatif ou motif de l'écart", "Validation / date"], [...x.capitaux.map(r => [r.code || "", r.nature || "", kitNums(kitInventaire(x, r.code)), kitNums(kitNum(r.propose)), kitNums(kitEcart(x, r)), r.base || "", r.justificatif || "", r.validation || ""]), ["", "Total", kitSum(x.capitaux, r => kitInventaire(x, r.code)), kitSum(x.capitaux, r => kitNum(r.propose)), "", "", "", ""]], [10, 26, 18, 18, 14, 24, 30, 16]);
  sheet("Consultation", "Demande de cotation", `Référence ${x.ref}  |  Version ${x.version}  |  Date d'effet ${x.consultation.dateEffet || ""}  |  Date limite ${x.consultation.dateLimite || ""}  |  Annexes : ${x.consultation.annexes || ""}`, ["Code demande", "Code bien", "Garantie demandée", "Capital proposé FCFA", "Limite souhaitée FCFA", "Franchise souhaitée", "Clauses / durée / conditions", "Pièce ou constat associé"], x.consultation.demandes.map(d => [d.code || "", d.bien || "", d.garantie || "", kitNums(kitCapitalPropose(x, d.bien)), kitNums(kitNum(d.limite)), d.franchise || "", d.clauses || "", d.piece || ""]), [11, 10, 26, 18, 18, 18, 30, 24]);
  const o = x.offres; const aoa = [["SDT  |  Comparatif des offres"], ["Synthèse par assureur puis détail par garantie. « À confirmer » lorsqu'une offre est silencieuse."], [], KIT_COLS.synthese.map(c => c.l), ...o.synthese.map(s => [s.assureur || "", s.ref || "", kitNums(kitNum(s.prime)), s.validite || "", s.perimetre || "", s.reserves || "", s.motif || "", s.decision || ""]), [], ["Détail par garantie · Même code demande pour toutes les offres."], KIT_COLS.details.map(c => c.l), ...o.details.map(r => [r.assureur || "", r.demande || "", r.garantie || "", r.statut || "", kitNums(kitNum(r.capital)), r.sousLimite || "", r.franchise || "", r.exclusions || "", r.ecart || ""])];
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = [20, 16, 18, 16, 18, 22, 26, 26, 26].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, "Offres");
  await saveFile(`${x.ref}_${(x.entrepriseNom || "client").replace(/[^\w\-]+/g, "_").slice(0, 40)}.xlsx`, new Uint8Array(XLSX.write(wb, { bookType: "xlsx", type: "array" })));
  logAudit("export", { col: "sites", id: KS.id, label: `${x.ref} classeur Excel` });
};
function kitPdfHeader(doc, x, title) { let y = 28; doc.setFontSize(13); doc.setFont("helvetica", "bold"); doc.text(`${x.entrepriseNom || ""}${x.nomSite ? " — " + x.nomSite : ""}`, 12, y); doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(`Dossier ${x.ref} · version ${x.version} · ${title}`, 12, y + 5); return y + 9; }
function kitAt(doc, y, head, body, opts = {}) { doc.autoTable({ startY: y, head: [head], body, styles: { fontSize: 8, cellPadding: 1.5, overflow: "linebreak" }, headStyles: { fillColor: [11, 93, 87] }, margin: { left: 12, right: 12 }, ...opts }); return doc.lastAutoTable.finalY + 5; }
function kitSection(doc, y, t) { if (y > doc.internal.pageSize.getHeight() - 30) { doc.addPage(); y = 16; } doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(11, 93, 87); doc.text(t, 12, y); doc.setTextColor(20, 33, 31); doc.setFont("helvetica", "normal"); return y + 3; }
ACTIONS["kit-pdf"] = async () => {
  await kitSave(); const x = KS.x; const doc = pdfDoc(`Dossier client ${x.ref}`); let y = kitPdfHeader(doc, x, "dossier complet");
  y = kitSection(doc, y, "1. Questionnaire client"); y = kitAt(doc, y, ["Information", "Réponse"], KIT_Q.map(([k, l]) => [l, x.client[k] || "—"]), { columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" } } });
  y = kitSection(doc, y, "2. Inventaire des biens"); y = kitAt(doc, y, ["Code", "Catégorie", "Description", "Zone", "Qté", "Val. unit.", "Val. totale", "Source"], [...x.biens.map(b => [b.code || "", b.categorie || "", b.description || "", b.zone || "", fmtNum(kitNum(b.qte)), fmtNum(kitNum(b.pu)), fmtNum(kitBienTotal(b)), b.source || ""]), ["", "", "", "", "", "Total", fmtNum(kitSum(x.biens, kitBienTotal)), ""]]);
  y = kitSection(doc, y, "3. Rapport de visite"); doc.setFontSize(8.5); doc.text(`Visite du ${x.visite.date ? fmtDate(x.visite.date) : "—"} par ${x.visite.visiteur || "—"} · Personnes rencontrées : ${x.visite.personnes || "—"}`, 12, y + 3); y += 6;
  y = kitAt(doc, y, ["Code", "Bien", "Thème", "Constat", "Recommandation", "Priorité", "Responsable / échéance"], x.visite.constats.map(c => [c.code || "", c.bien || "", c.theme || "", c.constat || "", c.recommandation || "", c.priorite || "", [c.responsable, c.echeance && fmtDate(c.echeance)].filter(Boolean).join(" / ")]), { didParseCell: dd => { if (dd.section === "body" && dd.column.index === 5 && dd.cell.raw === "Élevée") { dd.cell.styles.textColor = [179, 50, 43]; dd.cell.styles.fontStyle = "bold"; } } });
  const photos = [...KS.photos.values()].sort((a, b) => (a.constat || "").localeCompare(b.constat || ""));
  if (photos.length) { y = kitSection(doc, y, "Photos"); let xx = 12; const W = 58, H = 44; for (const p of photos) { if (y + H + 10 > doc.internal.pageSize.getHeight() - 12) { doc.addPage(); y = 16; xx = 12; } try { const r = Math.min(W / p.w, H / p.h); doc.addImage(p.data, "JPEG", xx, y + 2, p.w * r, p.h * r); } catch (e) {} doc.setFontSize(7); doc.text(`${p.constat}${p.legende ? " — " + p.legende : ""}`.slice(0, 48), xx, y + H + 6); xx += W + 6; if (xx + W > doc.internal.pageSize.getWidth() - 10) { xx = 12; y += H + 10; } } if (xx > 12) y += H + 12; }
  y = kitSection(doc, y, "4. Capitaux à soumettre"); y = kitAt(doc, y, ["Code", "Nature", "Val. inventaire", "Capital proposé", "Écart", "Base / durée PE", "Justificatif", "Validation"], [...x.capitaux.map(r => [r.code || "", r.nature || "", fmtNum(kitInventaire(x, r.code)), fmtNum(kitNum(r.propose)), fmtNum(kitEcart(x, r)), r.base || "", r.justificatif || "", r.validation || ""]), ["", "Total", fmtNum(kitSum(x.capitaux, r => kitInventaire(x, r.code))), fmtNum(kitSum(x.capitaux, r => kitNum(r.propose))), "", "", "", ""]]);
  y = kitSection(doc, y, "5. Demande de cotation"); y = kitDemandesTable(doc, y, x);
  if (x.offres.synthese.length) { y = kitSection(doc, y, "6. Comparatif des offres"); y = kitOffresTables(doc, y, x); }
  const ch = kitChecks(x); const all = Object.entries(ch).flatMap(([k, a]) => a.map(i => [KIT_STEPS.find(s => s[0] === k)[1], i]));
  if (all.length) { y = kitSection(doc, y, "Points restant à compléter"); kitAt(doc, y, ["Étape", "Point"], all); }
  pdfFooter(doc); await saveFile(`${x.ref}_dossier.pdf`, doc.output("blob")); logAudit("export", { col: "sites", id: KS.id, label: `${x.ref} dossier PDF` });
};
function kitDemandesTable(doc, y, x) { const c = x.consultation; doc.setFontSize(8.5); doc.text(`Date d'effet : ${c.dateEffet ? fmtDate(c.dateEffet) : "—"} · Réponse attendue avant le ${c.dateLimite ? fmtDate(c.dateLimite) : "—"} · Annexes : ${c.annexes || "—"}`, 12, y + 3); return kitAt(doc, y + 6, ["Code", "Bien", "Garantie", "Capital proposé", "Limite", "Franchise", "Clauses / conditions", "Pièce"], c.demandes.map(d => [d.code || "", d.bien || "", d.garantie || "", fmtNum(kitCapitalPropose(x, d.bien)), fmtNum(kitNum(d.limite)), d.franchise || "", d.clauses || "", d.piece || ""])); }
function kitOffresTables(doc, y, x) {
  const o = x.offres; const primes = o.synthese.map(s => kitNum(s.prime)).filter(v => v != null); const min = primes.length ? Math.min(...primes) : null;
  y = kitAt(doc, y, ["Assureur", "Réf. offre", "Prime TTC", "Validité", "Périmètre", "Réserves", "Motif / écart", "Décision"], o.synthese.map(s => [s.assureur || "", s.ref || "", fmtFcfa(kitNum(s.prime)), s.validite ? fmtDate(s.validite) : "", s.perimetre || "", s.reserves || "", s.motif || "", s.decision || ""]), { didParseCell: dd => { if (dd.section === "body" && dd.column.index === 2 && min != null && kitNum(o.synthese[dd.row.index].prime) === min) { dd.cell.styles.fillColor = [220, 239, 224]; dd.cell.styles.fontStyle = "bold"; } } });
  const ins = o.synthese.map(s => s.assureur).filter(Boolean);
  if (ins.length && x.consultation.demandes.length) y = kitAt(doc, y, ["Demande", "Capital demandé", ...ins], x.consultation.demandes.map(d => [`${d.code} ${d.garantie || ""}`, fmtNum(kitCapitalPropose(x, d.bien)), ...ins.map(a => { const r = o.details.find(z => z.assureur === a && z.demande === d.code); return r ? [r.statut, r.capital != null && r.capital !== "" ? fmtNum(kitNum(r.capital)) : "", r.franchise ? "Fr. " + r.franchise : "", r.exclusions || ""].filter(Boolean).join("\n") : "Silencieuse"; })]));
  return y;
}
ACTIONS["kit-pdf-cotation"] = async () => {
  await kitSave(); const x = KS.x; const doc = pdfDoc(`Demande de cotation ${x.ref} v${x.version}`); let y = kitPdfHeader(doc, x, "demande de cotation");
  y = kitSection(doc, y, "Présentation du risque"); y = kitAt(doc, y, ["Rubrique", "Information"], ["raisonIfu", "adresse", "occupation", "activite", "batiments", "stocks", "incendie", "inondation", "sinistres", "contrat", "besoins", "pe"].map(k => { const q = KIT_Q.find(z => z[0] === k); return [q[1], x.client[k] || "—"]; }), { columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" } } });
  y = kitSection(doc, y, "Capitaux"); y = kitAt(doc, y, ["Code", "Nature", "Capital proposé", "Base d'assurance / durée PE"], [...x.capitaux.map(r => [r.code || "", r.nature || "", fmtFcfa(kitNum(r.propose)), r.base || ""]), ["", "Total", fmtFcfa(kitSum(x.capitaux, r => kitNum(r.propose))), ""]]);
  y = kitSection(doc, y, "Garanties demandées"); y = kitDemandesTable(doc, y, x);
  const prio = x.visite.constats.filter(c => (c.constat || "").trim()); if (prio.length) { y = kitSection(doc, y, "Synthèse de la visite de risque"); kitAt(doc, y, ["Thème", "Constat", "Recommandation", "Priorité"], prio.map(c => [c.theme || "", c.constat || "", c.recommandation || "", c.priorite || ""])); }
  pdfFooter(doc); await saveFile(`${x.ref}_demande_cotation_v${x.version}.pdf`, doc.output("blob")); logAudit("export", { col: "sites", id: KS.id, label: `${x.ref} demande de cotation` });
};
ACTIONS["kit-pdf-offres"] = async () => {
  await kitSave(); const x = KS.x; if (!x.offres.synthese.length) { toast("Aucune offre à comparer.", true); return; }
  const doc = pdfDoc(`Comparatif des offres ${x.ref}`, "landscape"); let y = kitPdfHeader(doc, x, "comparatif des offres");
  y = kitOffresTables(doc, y, x); pdfFooter(doc); await saveFile(`${x.ref}_comparatif_offres.pdf`, doc.output("blob")); logAudit("export", { col: "sites", id: KS.id, label: `${x.ref} comparatif des offres` });
};
