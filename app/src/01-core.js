"use strict";
/* =====================================================================
   Tadagbé Business CRM — noyau : référentiels, utilitaires, données
   ===================================================================== */

const APP_VERSION = "0.2.0";

/* ---------- Référentiels ---------- */
const STATUTS = [
  { k: "a_contacter",   l: "À contacter",          s: "neutral", c: "#8a9a96" },
  { k: "contacte",      l: "Contacté",             s: "info",    c: "#4a7fc1" },
  { k: "interesse",     l: "Intéressé",            s: "accent",  c: "#0e8a80" },
  { k: "non_interesse", l: "Non intéressé",        s: "bad",     c: "#c4574f" },
  { k: "deja_assure",   l: "Déjà assuré",          s: "warn",    c: "#b98a2a" },
  { k: "a_recontacter", l: "À recontacter",        s: "ochre",   c: "#c98422" },
  { k: "rdv_fixe",      l: "Rendez-vous fixé",     s: "accent",  c: "#11766d" },
  { k: "analyse",       l: "Analyse des besoins",  s: "accent",  c: "#0b6159" },
  { k: "offre_prep",    l: "Offre en préparation", s: "info",    c: "#3b6bb0" },
  { k: "offre_envoyee", l: "Offre envoyée",        s: "info",    c: "#2d5793" },
  { k: "negociation",   l: "En négociation",       s: "ochre",   c: "#a8650f" },
  { k: "conclu",        l: "Contrat conclu",       s: "ok",      c: "#2c7a3f" },
  { k: "refusee",       l: "Offre refusée",        s: "bad",     c: "#9b2f29" },
];
const STATUT = Object.fromEntries(STATUTS.map(s => [s.k, s]));
const ST_CONTACTES = new Set(STATUTS.map(s => s.k).filter(k => k !== "a_contacter"));
const ST_INTERESSES = new Set(["interesse", "rdv_fixe", "analyse", "offre_prep", "offre_envoyee", "negociation", "conclu", "refusee"]);
const ST_OFFRE_ENVOYEE = new Set(["offre_envoyee", "negociation", "conclu", "refusee"]);

const SECTEURS = [
  "Commerce et distribution", "Industrie et transformation", "BTP et immobilier", "Transport et logistique",
  "Hôtellerie, restauration et tourisme", "Santé et pharmacie", "Éducation et formation", "Banque, finance et assurance",
  "Agriculture et agro-industrie", "Télécoms, informatique et médias", "Services aux entreprises", "Énergie et carburants",
  "Artisanat", "Associations, ONG et institutions", "Autre",
];

const DEPARTEMENTS = {
  "Alibori": ["Banikoara", "Gogounou", "Kandi", "Karimama", "Malanville", "Ségbana"],
  "Atacora": ["Boukoumbé", "Cobly", "Kérou", "Kouandé", "Matéri", "Natitingou", "Péhunco", "Tanguiéta", "Toucountouna"],
  "Atlantique": ["Abomey-Calavi", "Allada", "Kpomassè", "Ouidah", "Sô-Ava", "Toffo", "Tori-Bossito", "Zè"],
  "Borgou": ["Bembéréké", "Kalalé", "N'Dali", "Nikki", "Parakou", "Pèrèrè", "Sinendé", "Tchaourou"],
  "Collines": ["Bantè", "Dassa-Zoumè", "Glazoué", "Ouèssè", "Savalou", "Savè"],
  "Couffo": ["Aplahoué", "Djakotomey", "Dogbo", "Klouékanmè", "Lalo", "Toviklin"],
  "Donga": ["Bassila", "Copargo", "Djougou", "Ouaké"],
  "Littoral": ["Cotonou"],
  "Mono": ["Athiémé", "Bopa", "Comè", "Grand-Popo", "Houéyogbé", "Lokossa"],
  "Ouémé": ["Adjarra", "Adjohoun", "Aguégués", "Akpro-Missérété", "Avrankou", "Bonou", "Dangbo", "Porto-Novo", "Sèmè-Kpodji"],
  "Plateau": ["Adja-Ouèrè", "Ifangni", "Kétou", "Pobè", "Sakété"],
  "Zou": ["Abomey", "Agbangnizoun", "Bohicon", "Covè", "Djidja", "Ouinhi", "Za-Kpota", "Zagnanado", "Zogbodomey"],
};
const COMMUNES = Object.entries(DEPARTEMENTS).flatMap(([d, cs]) => cs.map(c => ({ c, d })));
const DEP_OF = Object.fromEntries(COMMUNES.map(x => [x.c, x.d]));
const VILLES_PRIORITAIRES = ["Cotonou", "Porto-Novo"];
const QUARTIERS = {
  "Cotonou": ["Akpakpa", "Agla", "Cadjèhoun", "Dantokpa", "Fidjrossè", "Ganhi", "Gbégamey", "Haie Vive", "Houéyiho", "Jéricho", "Mènontin", "Missèbo", "Sainte-Rita", "Saint-Michel", "Vèdoko", "Zogbo", "Zongo", "Gbèdjromèdé", "Placodji", "Tokpa-Hoho"],
  "Porto-Novo": ["Adjina", "Attakè", "Avassa", "Djègan-Kpèvi", "Dowa", "Hounsouko", "Houinmè", "Louho", "Ouando", "Tokpota", "Djassin", "Gbodjè"],
};
const CENTRES = { "Cotonou": [6.3654, 2.4183], "Porto-Novo": [6.4969, 2.6289], "Abomey-Calavi": [6.4485, 2.3557], "Ouidah": [6.3631, 2.0851], "Parakou": [9.3372, 2.6303], "Bohicon": [7.1782, 2.0667], "Natitingou": [10.3042, 1.3796], "Lokossa": [6.6387, 1.7167], "Djougou": [9.7085, 1.6660], "Kandi": [11.1342, 2.9386], "Abomey": [7.1829, 1.9912], "Sèmè-Kpodji": [6.3667, 2.6167] };

const ACT_TYPES = {
  appel:        { l: "Appel téléphonique", i: "TEL" },
  email:        { l: "E-mail",             i: "@"   },
  rdv:          { l: "Rendez-vous",        i: "RDV" },
  compte_rendu: { l: "Compte rendu",       i: "CR"  },
  note:         { l: "Note interne",       i: "N"   },
};

const BRANCHES = {
  incendie:   "Incendie et dommages aux biens",
  pertes:     "Pertes d'exploitation",
  bris:       "Bris de machines",
  transport:  "Transport de marchandises",
  rc:         "Responsabilité civile",
  flotte:     "Flotte automobile",
  vol:        "Vol",
  autres:     "Autres assurances",
};
const QUESTIONNAIRES_DEFAUT = {
  incendie: ["Nature des bâtiments (construction, toiture)", "Superficie totale (m²)", "Valeur des bâtiments (FCFA)", "Valeur du contenu, matériel et stocks (FCFA)", "Moyens de prévention incendie (extincteurs, RIA, détection)", "Activités dangereuses ou produits inflammables stockés", "Gardiennage / surveillance"],
  pertes: ["Marge brute annuelle (FCFA)", "Période d'indemnisation souhaitée (mois)", "Dépendance vis-à-vis de fournisseurs ou clients clés", "Existence d'un plan de continuité d'activité"],
  bris: ["Liste des machines et équipements principaux", "Valeur à neuf totale (FCFA)", "Âge moyen des équipements", "Contrats de maintenance en place", "Groupe électrogène / onduleurs"],
  transport: ["Nature des marchandises transportées", "Mode de transport (maritime, routier, aérien)", "Trajets habituels (ex. Port de Cotonou → Niger)", "Valeur annuelle transportée (FCFA)", "Valeur maximale par expédition (FCFA)", "Incoterms habituellement utilisés"],
  rc: ["Nature exacte des activités", "Chiffre d'affaires annuel (FCFA)", "Effectif", "Accueil de public dans les locaux", "Produits livrés / responsabilité produits", "Sous-traitance"],
  flotte: ["Nombre de véhicules", "Catégories (tourisme, utilitaires, poids lourds, deux-roues)", "Usage (personnel, marchandises, transport de personnes)", "Garanties actuelles (RC, dommages, vol, incendie)", "Conducteurs habituels et âge moyen", "Sinistralité automobile sur 3 ans"],
  vol: ["Valeur des biens exposés au vol (FCFA)", "Espèces conservées sur place (FCFA)", "Moyens de protection (alarme, grilles, coffre)", "Gardiennage de nuit"],
  autres: ["Besoin exprimé (santé groupe, retraite, homme-clé, cyber, etc.)", "Nombre de personnes concernées", "Budget indicatif (FCFA)"],
};
const DOSSIER_STATUTS = ["Brouillon", "Analyse en cours", "Prêt pour cotation", "En cotation", "Offre présentée", "Contrat souscrit", "Classé sans suite"];
const PAIEMENT_STATUTS = ["En attente", "Payé partiellement", "Payé", "Impayé"];

const PARAMS_DEFAUT = {
  rappelRelanceJours: 1,
  rappelRdvJours: 1,
  echeanceJours: [90, 60, 30, 7],
  tauxCommissionDefaut: 15,
  mentionOpposition: "Conformément à la loi n° 2017-20 portant Code du numérique en République du Bénin, vous pouvez vous opposer à tout moment à la réception de nos sollicitations en répondant « STOP » à ce message.",
  signature: "Cabinet Tadagbé — Courtage en assurance\nCotonou, Bénin",
  questionnaires: null,
};

/* ---------- Utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nowIso = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = d => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? esc(d) : x.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }); };
const fmtDateTime = d => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? esc(d) : x.toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
const fmtNum = n => (n == null || n === "" || isNaN(n)) ? "—" : Number(n).toLocaleString("fr-FR");
const fmtFcfa = n => (n == null || n === "" || isNaN(n)) ? "—" : Math.round(Number(n)).toLocaleString("fr-FR") + " FCFA";
const toNum = v => { if (v == null || v === "") return null; const n = Number(String(v).replace(/[\s  ]/g, "").replace(",", ".")); return isNaN(n) ? null : n; };
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(sarl|sarlu|suarl|sa|sas|sasu|ets|etablissements?|ste|societe|groupe|group|cie|compagnie|gie|scs|snc|ltd|inc|benin|the|le|la|les|l|de|du|des|d|et)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}
function phoneKey(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.startsWith("00229")) d = d.slice(5); else if (d.startsWith("229")) d = d.slice(3);
  if (d.length === 10 && d.startsWith("01")) d = d.slice(2); // numérotation à 10 chiffres (depuis 2024)
  return d.length >= 8 ? d.slice(-8) : "";
}
function bigrams(s) { const a = new Map(); const t = " " + s + " "; for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); a.set(g, (a.get(g) || 0) + 1); } return a; }
function dice(a, b) {
  if (!a || !b) return 0; if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b); let inter = 0, na = 0, nb = 0;
  for (const v of A.values()) na += v; for (const v of B.values()) nb += v;
  for (const [g, v] of A) if (B.has(g)) inter += Math.min(v, B.get(g));
  return (2 * inter) / (na + nb);
}
function distM(a, b) {
  if (a.lat == null || b.lat == null || a.lon == null || b.lon == null) return null;
  const R = 6371000, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function validIfu(v) { return !v || /^\d{13}$/.test(String(v).replace(/\s/g, "")); }
function safeUrl(u) { if (!u) return ""; let s = String(u).trim(); if (!/^https?:\/\//i.test(s)) s = "https://" + s; return /^https:\/\//i.test(s) || /^http:\/\//i.test(s) ? s.replace(/^http:/i, "https:") : ""; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem("tbcrm:" + k)); localStorage.setItem("tbcrm:" + k, JSON.stringify(v)); } catch (e) { return null; } }

/* ---------- État global ---------- */
const S = {
  db: null, user: null, downloads: null, sample: null,
  ready: false, dbMissing: false,
  me: { id: null, name: "", avatarUrl: "", isOwner: false, canEdit: false },
  isAdmin: false, canWrite: false, readOnlyForced: false,
  entreprises: new Map(), prospects: new Map(), activites: new Map(), dossiers: new Map(), sites: new Map(),
  audit: [], params: { ...PARAMS_DEFAUT }, ignores: new Set(), sauvegardes: [],
  loaded: { entreprises: false, prospects: false, activites: false, dossiers: false, sites: false },
  profiles: {}, slowNote: false,
  route: { view: "tableau", arg: null },
  f: ls("filtres") || { q: "", ville: "", secteur: "", statut: "", source: "", mine: false, optout: "" },
  annuaireMode: "liste", page: 0, ficheTab: "infos",
};

/* ---------- Accès aux données ---------- */
const COLS = ["entreprises", "prospects", "activites", "dossiers"];

function toast(msg, err = false) {
  const z = $("#toasts"); const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : ""); t.textContent = msg; z.appendChild(t);
  setTimeout(() => t.remove(), err ? 6000 : 3200);
}
function dbErr(e) {
  const code = e && e.code;
  if (code === "invalid_argument") { S.readOnlyForced = true; S.canWrite = S.isAdmin && S.canWrite; return "Écriture refusée : votre niveau d'accès ne permet pas cette modification."; }
  if (code === "quota_exceeded") return "Capacité de la base atteinte : supprimez ou archivez des fiches avant d'en créer de nouvelles.";
  if (code === "resource_exhausted") return "Trop d'opérations simultanées. Patientez quelques secondes puis réessayez.";
  if (code === "revoked") return "Votre accès a été retiré pendant la session.";
  return "La base de données ne répond pas. Réessayez dans un instant.";
}
async function withRetry(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && (e.code === "unavailable" || e.code === "resource_exhausted")) {
      await new Promise(r => setTimeout(r, 600 + Math.random() * 900));
      return await fn();
    }
    throw e;
  }
}
function requireWrite() {
  if (!S.db) { toast("Base de données indisponible : ouvrez l'application connecté à claude.ai.", true); return false; }
  if (!S.canWrite || S.readOnlyForced) { toast("Accès en lecture seule : demandez un accès Contributeur (commercial) ou Éditeur (administrateur).", true); return false; }
  return true;
}
function clean(o) { const r = {}; for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v; return r; }

async function logAudit(action, cible, details = {}) {
  if (!S.db) return;
  try {
    await S.db.collection("audit").doc(uid("a")).set(clean({ ts: nowIso(), auteur: S.me.id || null, action, cible, details }));
  } catch (e) { /* le journal ne bloque jamais l'action principale */ }
}

/** Écrit un document complet (avec horodatage) et journalise. */
async function saveDoc(col, id, data, action, label, opts = {}) {
  if (!requireWrite()) return false;
  const prev = S[col] && S[col].get ? S[col].get(id) : null;
  const body = clean({ ...data, updatedAt: nowIso(), updatedBy: S.me.id || null, createdAt: data.createdAt || (prev && prev.createdAt) || nowIso(), createdBy: data.createdBy || (prev && prev.createdBy) || S.me.id || null });
  try {
    await withRetry(() => S.db.collection(col).doc(id).set(body));
    if (S[col] && S[col].set) S[col].set(id, { ...body, id }); // affichage immédiat
    if (!opts.silentAudit) {
      const changes = {};
      if (prev && opts.diff !== false) for (const k of Object.keys(body)) { if (["updatedAt", "updatedBy", "createdAt", "createdBy", "nomNorm"].includes(k)) continue; const a = JSON.stringify(prev[k] ?? null), b = JSON.stringify(body[k] ?? null); if (a !== b && a.length < 300 && b.length < 300) changes[k] = { avant: prev[k] ?? null, apres: body[k] ?? null }; }
      logAudit(action, { col, id, label: label || "" }, Object.keys(changes).length ? { changes } : {});
    }
    scheduleRender();
    return true;
  } catch (e) { toast(dbErr(e), true); return false; }
}
async function deleteDoc(col, id, label) {
  if (!requireWrite()) return false;
  try {
    await withRetry(() => S.db.collection(col).doc(id).delete());
    if (S[col] && S[col].delete) S[col].delete(id);
    logAudit("suppression", { col, id, label: label || "" });
    scheduleRender(); return true;
  } catch (e) { toast(dbErr(e), true); return false; }
}

/* ---------- Abonnements ---------- */
function subscribe() {
  const db = S.db;
  const timer = setTimeout(() => { S.slowNote = true; scheduleRender(); }, 10000);
  const done = () => { if (COLS.every(c => S.loaded[c])) { clearTimeout(timer); S.slowNote = false; } };
  const into = (col) => (snap) => {
    const m = new Map(); snap.docs.forEach(d => m.set(d.id, { ...d.data(), id: d.id }));
    S[col] = m; if (!snap.metadata.fromCache) S.loaded[col] = true; done(); scheduleRender();
  };
  const onErr = (col) => (e) => { S.loaded[col] = true; done(); if (e.code !== "revoked") console.warn(col, e); scheduleRender(); };
  db.collection("entreprises").onSnapshot(into("entreprises"), onErr("entreprises"));
  db.collection("prospects").onSnapshot(into("prospects"), onErr("prospects"));
  db.collection("activites").orderBy("date", "desc").limit(1000).onSnapshot(into("activites"), onErr("activites"));
  db.collection("dossiers").onSnapshot(into("dossiers"), onErr("dossiers"));
  db.collection("sites").onSnapshot(into("sites"), onErr("sites"));
  db.collection("audit").orderBy("ts", "desc").limit(300).onSnapshot(s => { S.audit = s.docs.map(d => ({ ...d.data(), id: d.id })); scheduleRender(); }, () => {});
  db.doc("config/parametres").onSnapshot(s => { S.params = { ...PARAMS_DEFAUT, ...(s.exists ? s.data() : {}) }; scheduleRender(); }, () => {});
  db.doc("meta/doublons").onSnapshot(s => { S.ignores = new Set((s.exists && s.data().ignores) || []); scheduleRender(); }, () => {});
  if (S.isAdmin) db.collection("sauvegardes").where("type", "==", "index").onSnapshot(s => { S.sauvegardes = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (b.date || "").localeCompare(a.date || "")); scheduleRender(); }, () => {});
}

/* ---------- Personnes ---------- */
async function resolveProfiles(ids) {
  if (!S.user) return;
  const want = [...new Set(ids.filter(Boolean))].filter(id => !S.profiles[id]);
  if (!want.length) return;
  try { const ps = await S.user.profiles(want); Object.assign(S.profiles, ps); scheduleRender(); } catch (e) {}
}
function personName(id) {
  if (!id) return "—";
  if (id === S.me.id) return (S.me.name || "Moi") + " (moi)";
  const p = S.profiles[id];
  return (p && p.name) || "Utilisateur";
}

/* ---------- Requêtes métier ---------- */
const prospectOf = id => S.prospects.get(id) || null;
const statutOf = id => (prospectOf(id) && prospectOf(id).statut) || "a_contacter";
const pill = k => { const s = STATUT[k] || STATUT.a_contacter; return `<span class="pill s-${s.s}">${esc(s.l)}</span>`; };
const isOptOut = id => !!(prospectOf(id) && prospectOf(id).optOut);
const actsOf = id => [...S.activites.values()].filter(a => a.entrepriseId === id).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
const dossiersOf = id => [...S.dossiers.values()].filter(d => d.entrepriseId === id);
const entName = id => (S.entreprises.get(id) || {}).raisonSociale || (S.dossiers.get(id) || {}).entrepriseNom || "Entreprise supprimée";

function filteredEntreprises() {
  const f = S.f; const q = norm(f.q); const qd = (f.q || "").replace(/\D/g, "");
  let list = [...S.entreprises.values()];
  if (f.ville) list = list.filter(e => e.ville === f.ville);
  if (f.secteur) list = list.filter(e => e.secteur === f.secteur);
  if (f.source) list = list.filter(e => (e.source || "") === f.source);
  if (f.statut) list = list.filter(e => statutOf(e.id) === f.statut);
  if (f.mine) list = list.filter(e => (prospectOf(e.id) || {}).commercial === S.me.id);
  if (f.optout === "oui") list = list.filter(e => isOptOut(e.id)); else if (f.optout === "non") list = list.filter(e => !isOptOut(e.id));
  if (q || qd.length >= 4) list = list.filter(e => {
    const hay = norm([e.raisonSociale, e.activite, e.quartier, e.adresse, e.responsable, e.secteur].join(" "));
    return (q && hay.includes(q)) || (qd.length >= 4 && ((e.telephone || "").replace(/\D/g, "").includes(qd) || (e.ifu || "").includes(qd) || (e.rccm || "").replace(/\D/g, "").includes(qd))) || (q && norm(e.rccm).includes(q));
  });
  return list.sort((a, b) => (a.raisonSociale || "").localeCompare(b.raisonSociale || "", "fr"));
}

/* ---------- Détection des doublons ---------- */
function dupReasons(a, b) {
  const reasons = []; let score = 0;
  if (a.ifu && b.ifu && a.ifu.replace(/\s/g, "") === b.ifu.replace(/\s/g, "")) { reasons.push("même IFU"); score += 100; }
  if (a.rccm && b.rccm && norm(a.rccm) === norm(b.rccm)) { reasons.push("même RCCM"); score += 100; }
  const pa = phoneKey(a.telephone), pb = phoneKey(b.telephone);
  if (pa && pa === pb) { reasons.push("même téléphone"); score += 60; }
  if (a.email && b.email && a.email.toLowerCase().trim() === b.email.toLowerCase().trim()) { reasons.push("même e-mail"); score += 60; }
  const na = a.nomNorm || norm(a.raisonSociale), nb = b.nomNorm || norm(b.raisonSociale);
  const sim = dice(na, nb); const d = distM(a, b);
  if (na && na === nb && (a.ville || "") === (b.ville || "")) { reasons.push("même nom dans la même ville"); score += 70; }
  else if (sim >= 0.82 && (d == null ? (a.ville || "") === (b.ville || "") : d < 400)) { reasons.push(`nom très proche (${Math.round(sim * 100)} %)` + (d != null ? `, à ${Math.round(d)} m` : "")); score += Math.round(sim * 60); }
  if (d != null && d < 25 && sim >= 0.5) { reasons.push("même emplacement GPS"); score += 25; }
  return { score, reasons };
}
function findDupsFor(cand, exceptId) {
  const out = [];
  for (const e of S.entreprises.values()) {
    if (e.id === exceptId) continue;
    const r = dupReasons(cand, e); if (r.score >= 60) out.push({ e, ...r });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, 5);
}
function allDupPairs() {
  const list = [...S.entreprises.values()]; const pairs = new Map();
  const add = (a, b) => { if (a.id === b.id) return; const k = [a.id, b.id].sort().join("|"); if (pairs.has(k) || S.ignores.has(k)) return; const r = dupReasons(a, b); if (r.score >= 60) pairs.set(k, { k, a, b, ...r }); };
  const buckets = new Map(); const push = (key, e) => { if (!key) return; if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(e); };
  for (const e of list) {
    const n = e.nomNorm || norm(e.raisonSociale);
    push("n:" + n.slice(0, 4), e); push("p:" + phoneKey(e.telephone), e);
    if (e.ifu) push("i:" + e.ifu, e); if (e.rccm) push("r:" + norm(e.rccm), e);
    if (e.email) push("m:" + e.email.toLowerCase(), e);
  }
  for (const [key, arr] of buckets) { if (key === "p:" || arr.length > 400) continue; for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) add(arr[i], arr[j]); }
  return [...pairs.values()].sort((x, y) => y.score - x.score);
}

/* ---------- Rappels ---------- */
function rappels() {
  const p = S.params; const now = new Date(); const t0 = startOfDay(now);
  const items = [];
  for (const pr of S.prospects.values()) {
    if (pr.prochaineRelance && !pr.optOut && !["conclu", "non_interesse", "refusee"].includes(pr.statut)) items.push({ type: "relance", date: pr.prochaineRelance, entrepriseId: pr.id, label: "Relance prévue", commercial: pr.commercial });
  }
  for (const a of S.activites.values()) {
    if (a.type === "rdv" && a.date && new Date(a.date) >= t0) items.push({ type: "rdv", date: a.date, entrepriseId: a.entrepriseId, label: a.objet || "Rendez-vous", commercial: a.auteur, lieu: a.lieu });
    if (a.relance && !a.relanceFaite && (prospectOf(a.entrepriseId) || {}).prochaineRelance !== a.relance) items.push({ type: "relance", date: a.relance, entrepriseId: a.entrepriseId, label: "Relance suite à : " + (a.objet || ACT_TYPES[a.type]?.l || ""), commercial: a.auteur, actId: a.id });
  }
  for (const d of S.dossiers.values()) {
    if (d.contrat && d.contrat.echeance) items.push({ type: "echeance", date: d.contrat.echeance, entrepriseId: d.entrepriseId, label: `Échéance police ${d.contrat.police || ""} (${d.contrat.compagnie || "compagnie ?"})`, dossierId: d.id });
  }
  const seuil = (it) => it.type === "echeance" ? Math.max(...(p.echeanceJours || [30])) : it.type === "rdv" ? (p.rappelRdvJours ?? 1) : (p.rappelRelanceJours ?? 1);
  for (const it of items) { const dd = daysBetween(t0, startOfDay(it.date)); it.jours = dd; it.retard = dd < 0; it.alerte = dd <= seuil(it); }
  return items.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
}
