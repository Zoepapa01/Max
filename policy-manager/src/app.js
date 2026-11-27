/* Serveur HTTP (sans framework) : authentification, contrôle des droits, API REST, fichiers statiques de la PWA. */
const http = require("http"), fs = require("fs"), path = require("path"), url = require("url");
const cfg = require("./config"), db = require("./db"), S = require("./services"), D = require("./documents"), seed = require("./seed");
const { hashPassword, verifyPassword, politiqueMotDePasse, token, sha256 } = require("./securite");
const { ROLES, DROITS, peut } = require("./roles");
const WF = require("./core/workflow"), Br = require("./core/branches");

const PUB = path.join(__dirname, "..", "public"), CORE = path.join(__dirname, "core");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const SECU = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN", "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; frame-ancestors 'self'; form-action 'self'; base-uri 'none'" };
const echecsIP = new Map();

function envoyer(res, status, data, headers = {}) { const body = typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data); res.writeHead(status, { ...SECU, "Content-Type": typeof data === "string" ? "text/html; charset=utf-8" : Buffer.isBuffer(data) ? "application/octet-stream" : "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }); res.end(body); }
function lireCorps(req) { return new Promise((ok, ko) => { let n = 0; const ch = []; req.on("data", c => { n += c.length; if (n > 5e6) { ko(new S.Erreur(413, "Requête trop volumineuse.")); req.destroy(); } else ch.push(c); }); req.on("end", () => { if (!ch.length) return ok({}); try { ok(JSON.parse(Buffer.concat(ch).toString("utf8"))); } catch { ko(new S.Erreur(400, "JSON invalide.")); } }); req.on("error", ko); }); }
const cookies = req => Object.fromEntries((req.headers.cookie || "").split(";").map(c => c.trim().split("=")).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
function cookieSession(val, maxAge) { return `tpm_session=${val}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cfg.SECURE_COOKIE ? "; Secure" : ""}`; }

function session(req) {
  const t = cookies(req).tpm_session; if (!t) return null;
  const s = db.one("SELECT s.csrf, s.expire_le, u.* FROM sessions s JOIN utilisateurs u ON u.id=s.utilisateur_id WHERE s.jeton_hash=?", sha256(t));
  if (!s || s.expire_le < new Date().toISOString() || !s.actif) return null;
  return { id: s.id, login: s.login, nom: s.nom, role: s.role, compagnie_id: s.compagnie_id, doit_changer: !!s.doit_changer, csrf: s.csrf, jeton: t };
}
const exiger = (u, droit) => { if (!peut(u.role, droit)) throw new S.Erreur(403, "Droits insuffisants pour cette action."); };

/* ---------- Routes ---------- */
const routes = [];
const r = (m, p, droit, h) => routes.push({ m, re: new RegExp("^" + p.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"), droit, h });

r("GET", "/api/meta", null, () => ({ environnement: cfg.ENV, statuts: WF.STATUTS, transitions: WF.TRANSITIONS, branches: Br.liste(S.parametre("branches_personnalisees").valeur), categories: Br.CATEGORIES_DAB, bases: Br.BASES_EVALUATION, assiettes: Br.ASSIETTES, roles: ROLES, droits: DROITS, types_documents: require("./documents/modele").TYPES }));
r("GET", "/api/clients", "clients.lire", () => S.clients());
r("POST", "/api/clients", "clients.ecrire", (u, b) => S.enregistrerClient(u, null, b));
r("GET", "/api/clients/:id", "clients.lire", (u, b, p) => S.client(+p.id));
r("PUT", "/api/clients/:id", "clients.ecrire", (u, b, p) => S.enregistrerClient(u, +p.id, b));
r("POST", "/api/integration/crm/entreprises", "clients.ecrire", (u, b) => (Array.isArray(b) ? b : [b]).map(e => S.importerDepuisCRM(u, e)));

r("GET", "/api/compagnies", "compagnies.lire", (u, b, p, q) => S.compagnies(q.tous === "1"));
r("POST", "/api/compagnies", "compagnies.ecrire", (u, b) => S.enregistrerCompagnie(u, null, b));
r("GET", "/api/compagnies/:id", "compagnies.lire", (u, b, p) => S.compagnie(+p.id));
r("PUT", "/api/compagnies/:id", "compagnies.ecrire", (u, b, p) => S.enregistrerCompagnie(u, +p.id, b));

r("GET", "/api/garanties", "garanties.lire", () => S.garantiesBib());
r("POST", "/api/garanties", "garanties.ecrire", (u, b) => S.enregistrerGarantie(u, null, b));
r("POST", "/api/garanties/import", "garanties.ecrire", (u, b) => ({ importees: S.importerGaranties(u, b.garanties || b) }));
r("PUT", "/api/garanties/:id", "garanties.ecrire", (u, b, p) => S.enregistrerGarantie(u, +p.id, b));
r("POST", "/api/garanties/:id/valider", "garanties.valider", (u, b, p) => S.validerGarantie(u, +p.id, b));
r("GET", "/api/tarifs", "garanties.lire", () => S.tarifs());
r("POST", "/api/tarifs", "tarifs.ecrire", (u, b) => ({ id: S.enregistrerTarif(u, b) }));
r("GET", "/api/parametres", "dossiers.ecrire", () => Object.fromEntries(Object.keys(S.PARAM_DEFAUT).map(k => [k, S.parametre(k)])));
r("PUT", "/api/parametres/:cle", "parametres.ecrire", (u, b, p) => S.setParametre(u, p.cle, b.valeur, b.justification, b.applicable_le));
r("GET", "/api/conformite/controles", "dossiers.lire", () => db.all("SELECT * FROM controles_cima ORDER BY id"));
r("GET", "/api/alertes", "dossiers.lire", u => u.role === "partenaire" ? [] : S.alertes());

r("GET", "/api/dossiers", "dossiers.lire", u => S.dossiersListe(u));
r("POST", "/api/dossiers", "dossiers.ecrire", (u, b) => ({ id: S.creerDossier(u, b) }));
r("GET", "/api/dossiers/:id", "dossiers.lire", (u, b, p) => { S.accesDossier(u, +p.id); const d = S.dossier(+p.id, u); return u.role === "partenaire" ? S.vuePartenaire(d, u.compagnie_id) : peut(u.role, "commissions.voir") ? d : d; });
r("PUT", "/api/dossiers/:id", "dossiers.ecrire", (u, b, p) => { S.modifierDossier(u, +p.id, b); return S.dossier(+p.id, u); });
r("POST", "/api/dossiers/:id/sites", "dossiers.ecrire", (u, b, p) => ({ id: S.enregistrerSite(u, +p.id, null, b) }));
r("PUT", "/api/dossiers/:id/sites/:sid", "dossiers.ecrire", (u, b, p) => ({ id: S.enregistrerSite(u, +p.id, +p.sid, b) }));
r("DELETE", "/api/dossiers/:id/sites/:sid", "dossiers.ecrire", (u, b, p) => { S.supprimerSite(u, +p.id, +p.sid); return { ok: true }; });
r("POST", "/api/dossiers/:id/sites/:sid/biens", "dossiers.ecrire", (u, b, p) => ({ id: S.enregistrerBien(u, +p.id, +p.sid, null, b) }));
r("PUT", "/api/dossiers/:id/sites/:sid/biens/:bid", "dossiers.ecrire", (u, b, p) => ({ id: S.enregistrerBien(u, +p.id, +p.sid, +p.bid, b) }));
r("DELETE", "/api/dossiers/:id/sites/:sid/biens/:bid", "dossiers.ecrire", (u, b, p) => { S.supprimerBien(u, +p.id, +p.sid, +p.bid); return { ok: true }; });
r("PUT", "/api/dossiers/:id/garanties", "dossiers.ecrire", (u, b, p) => { (Array.isArray(b) ? b : [b]).forEach(g => S.enregistrerGarantieDossier(u, +p.id, g)); return { ok: true }; });
r("DELETE", "/api/dossiers/:id/garanties/:code", "dossiers.ecrire", (u, b, p) => { S.supprimerGarantieDossier(u, +p.id, p.code); return { ok: true }; });
r("POST", "/api/dossiers/:id/prime/negocier", "prime.negocier", (u, b, p) => { S.negocierPrime(u, +p.id, b); return { ok: true }; });
r("POST", "/api/dossiers/:id/prime/valider", "prime.valider", (u, b, p) => { S.validerPrime(u, +p.id); return { ok: true }; });
r("POST", "/api/dossiers/:id/prime/accepter", "prime.accepter", (u, b, p) => { S.accepterPrime(u, +p.id, b); return { ok: true }; });
r("PUT", "/api/dossiers/:id/sections", "placement.ecrire", (u, b, p) => { S.enregistrerSection(u, +p.id, b); return { ok: true }; });
r("DELETE", "/api/dossiers/:id/sections/:code", "placement.ecrire", (u, b, p) => { S.supprimerSection(u, +p.id, p.code); return { ok: true }; });
r("POST", "/api/dossiers/:id/placements", "placement.ecrire", (u, b, p) => ({ id: S.enregistrerPlacement(u, +p.id, null, b) }));
r("PUT", "/api/dossiers/:id/placements/:pid", ["placement.ecrire", "placement.repondre"], (u, b, p) => { S.accesDossier(u, +p.id); return { id: S.enregistrerPlacement(u, +p.id, +p.pid, b) }; });
r("DELETE", "/api/dossiers/:id/placements/:pid", "placement.ecrire", (u, b, p) => { S.supprimerPlacement(u, +p.id, +p.pid); return { ok: true }; });
r("POST", "/api/dossiers/:id/reversements", "placement.ecrire", (u, b, p) => ({ id: S.enregistrerReversement(u, +p.id, b) }));
r("POST", "/api/dossiers/:id/signatures", "signatures.ecrire", (u, b, p) => S.enregistrerSignature(u, +p.id, b));
r("POST", "/api/dossiers/:id/paiement", "paiement.ecrire", (u, b, p) => { S.enregistrerPaiement(u, +p.id, b); return { ok: true }; });
r("PUT", "/api/dossiers/:id/conformite/:cid", "conformite.ecrire", (u, b, p) => { S.enregistrerConformite(u, +p.id, +p.cid, b); return { ok: true }; });
r("POST", "/api/dossiers/:id/statut", "workflow.avancer", async (u, b, p) => {
  const pending = []; const d = S.changerStatut(u, +p.id, b.vers, b, id => pending.push(id));
  for (const id of pending) await D.generer(u, id, "police_definitive", "pdf");
  return S.dossier(+p.id, u);
});
r("POST", "/api/dossiers/:id/avenant", "dossiers.ecrire", (u, b, p) => ({ id: S.creerAvenant(u, +p.id, b) }));
r("POST", "/api/dossiers/:id/renouveler", "dossiers.ecrire", (u, b, p) => ({ id: S.renouveler(u, +p.id) }));
r("POST", "/api/dossiers/:id/documents", "documents.generer", (u, b, p) => D.generer(u, +p.id, b.type, b.format || "pdf"));
r("GET", "/api/dossiers/:id/apercu/:type", "documents.generer", (u, b, p) => ({ __html: D.apercu(u, +p.id, p.type) }));
r("GET", "/api/documents/:id/telecharger", "documents.lire", (u, b, p) => { const d = D.telecharger(u, +p.id); return { __fichier: d }; });

r("GET", "/api/utilisateurs", "utilisateurs.gerer", () => db.all("SELECT id, login, nom, role, compagnie_id, actif, doit_changer, cree_le FROM utilisateurs ORDER BY login"));
r("POST", "/api/utilisateurs", "utilisateurs.gerer", (u, b) => {
  if (!b.login || !b.nom || !ROLES[b.role]) throw new S.Erreur(400, "Identifiant, nom et rôle valides requis.");
  if (b.role === "partenaire" && !b.compagnie_id) throw new S.Erreur(400, "Un partenaire assureur doit être rattaché à une compagnie.");
  const e = politiqueMotDePasse(b.mot_de_passe); if (e.length) throw new S.Erreur(400, "Mot de passe trop faible : " + e.join(", ") + ".");
  if (db.one("SELECT 1 FROM utilisateurs WHERE login=?", b.login)) throw new S.Erreur(409, "Identifiant déjà utilisé.");
  const id = Number(db.run("INSERT INTO utilisateurs(login, nom, role, compagnie_id, mot_de_passe, doit_changer) VALUES (?,?,?,?,?,1)", b.login, b.nom, b.role, b.compagnie_id || null, hashPassword(b.mot_de_passe)).lastInsertRowid);
  S.audit(u, "utilisateur.cree", "utilisateur", id, { login: b.login, role: b.role }); return { id };
});
r("PUT", "/api/utilisateurs/:id", "utilisateurs.gerer", (u, b, p) => {
  if (+p.id === u.id && (b.actif === false || (b.role && b.role !== "administrateur"))) throw new S.Erreur(400, "Vous ne pouvez pas vous désactiver ni retirer votre propre rôle d'administrateur.");
  if (b.role && !ROLES[b.role]) throw new S.Erreur(400, "Rôle inconnu.");
  if (b.role) db.run("UPDATE utilisateurs SET role=? WHERE id=?", b.role, +p.id);
  if (b.actif !== undefined) { db.run("UPDATE utilisateurs SET actif=? WHERE id=?", b.actif ? 1 : 0, +p.id); if (!b.actif) db.run("DELETE FROM sessions WHERE utilisateur_id=?", +p.id); }
  if (b.mot_de_passe) { const e = politiqueMotDePasse(b.mot_de_passe); if (e.length) throw new S.Erreur(400, "Mot de passe trop faible : " + e.join(", ")); db.run("UPDATE utilisateurs SET mot_de_passe=?, doit_changer=1, echecs=0, bloque_jusqua=NULL WHERE id=?", hashPassword(b.mot_de_passe), +p.id); }
  S.audit(u, "utilisateur.modifie", "utilisateur", p.id, { role: b.role, actif: b.actif, mot_de_passe: !!b.mot_de_passe }); return { ok: true };
});
r("GET", "/api/audit", "audit.voir", (u, b, p, q) => db.all("SELECT * FROM audit ORDER BY id DESC LIMIT ?", Math.min(+(q.limite || 300), 2000)));
r("POST", "/api/admin/sauvegarde", "sauvegardes.gerer", u => {
  fs.mkdirSync(cfg.BACKUP_DIR, { recursive: true }); const f = path.join(cfg.BACKUP_DIR, `sauvegarde-${cfg.ENV}-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
  db.get().exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`); S.audit(u, "sauvegarde.creee", "sauvegarde", path.basename(f)); return { fichier: path.basename(f), taille: fs.statSync(f).size };
});
r("GET", "/api/admin/sauvegardes", "sauvegardes.gerer", () => fs.existsSync(cfg.BACKUP_DIR) ? fs.readdirSync(cfg.BACKUP_DIR).filter(f => f.endsWith(".sqlite")).map(f => ({ fichier: f, taille: fs.statSync(path.join(cfg.BACKUP_DIR, f)).size })).reverse() : []);

/* ---------- Authentification ---------- */
async function auth(req, res, chemin) {
  if (chemin === "/api/auth/login" && req.method === "POST") {
    const ip = req.socket.remoteAddress || "?"; const e = echecsIP.get(ip) || { n: 0, t: 0 };
    if (e.n >= 20 && Date.now() - e.t < 15 * 60e3) throw new S.Erreur(429, "Trop de tentatives. Réessayez dans 15 minutes.");
    const b = await lireCorps(req); const u = db.one("SELECT * FROM utilisateurs WHERE login=?", String(b.login || ""));
    if (u && u.bloque_jusqua && u.bloque_jusqua > new Date().toISOString()) throw new S.Erreur(429, "Compte temporairement bloqué après plusieurs échecs. Réessayez plus tard.");
    if (!u || !u.actif || !verifyPassword(b.mot_de_passe || "", u.mot_de_passe)) {
      echecsIP.set(ip, { n: e.n + 1, t: Date.now() });
      if (u) { const n = u.echecs + 1; db.run("UPDATE utilisateurs SET echecs=?, bloque_jusqua=? WHERE id=?", n, n >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null, u.id); }
      S.audit(u ? { id: u.id, login: u.login } : null, "connexion.echec", "utilisateur", b.login); throw new S.Erreur(401, "Identifiant ou mot de passe incorrect.");
    }
    echecsIP.delete(ip); db.run("UPDATE utilisateurs SET echecs=0, bloque_jusqua=NULL WHERE id=?", u.id);
    db.run("DELETE FROM sessions WHERE expire_le < ?", new Date().toISOString());
    const t = token(), csrf = token(); db.run("INSERT INTO sessions(jeton_hash, utilisateur_id, csrf, expire_le) VALUES (?,?,?,?)", sha256(t), u.id, csrf, new Date(Date.now() + cfg.SESSION_HOURS * 3600e3).toISOString());
    S.audit(u, "connexion.reussie", "utilisateur", u.id);
    envoyer(res, 200, { utilisateur: { id: u.id, login: u.login, nom: u.nom, role: u.role, compagnie_id: u.compagnie_id, doit_changer: !!u.doit_changer }, csrf, environnement: cfg.ENV }, { "Set-Cookie": cookieSession(t, cfg.SESSION_HOURS * 3600) }); return true;
  }
  return false;
}

async function traiter(req, res) {
  const { pathname, query } = url.parse(req.url, true); const chemin = decodeURIComponent(pathname);
  if (!chemin.startsWith("/api/")) return statique(res, chemin);
  if (await auth(req, res, chemin)) return;
  const u = session(req); if (!u) throw new S.Erreur(401, "Session expirée ou absente. Veuillez vous connecter.");
  if (req.method !== "GET" && req.headers["x-csrf-token"] !== u.csrf) throw new S.Erreur(403, "Jeton anti-falsification (CSRF) invalide.");
  if (chemin === "/api/auth/moi") return envoyer(res, 200, { utilisateur: { id: u.id, login: u.login, nom: u.nom, role: u.role, compagnie_id: u.compagnie_id, doit_changer: u.doit_changer }, csrf: u.csrf, environnement: cfg.ENV });
  if (chemin === "/api/auth/logout" && req.method === "POST") { db.run("DELETE FROM sessions WHERE jeton_hash=?", sha256(u.jeton)); S.audit(u, "deconnexion"); return envoyer(res, 200, { ok: true }, { "Set-Cookie": cookieSession("", 0) }); }
  if (chemin === "/api/auth/mot-de-passe" && req.method === "POST") {
    const b = await lireCorps(req); const row = db.one("SELECT mot_de_passe FROM utilisateurs WHERE id=?", u.id);
    if (!verifyPassword(b.ancien || "", row.mot_de_passe)) throw new S.Erreur(400, "Mot de passe actuel incorrect.");
    const e = politiqueMotDePasse(b.nouveau); if (e.length) throw new S.Erreur(400, "Mot de passe trop faible : " + e.join(", ") + ".");
    db.run("UPDATE utilisateurs SET mot_de_passe=?, doit_changer=0 WHERE id=?", hashPassword(b.nouveau), u.id); db.run("DELETE FROM sessions WHERE utilisateur_id=? AND jeton_hash<>?", u.id, sha256(u.jeton)); S.audit(u, "mot_de_passe.change", "utilisateur", u.id); return envoyer(res, 200, { ok: true });
  }
  if (u.doit_changer) throw new S.Erreur(403, "Vous devez changer votre mot de passe avant de continuer.");
  for (const rt of routes) {
    if (rt.m !== req.method) continue; const m = chemin.match(rt.re); if (!m) continue;
    if (rt.droit) { const ds = [].concat(rt.droit); if (!ds.some(x => peut(u.role, x))) throw new S.Erreur(403, "Droits insuffisants pour cette action."); }
    const b = req.method === "GET" ? {} : await lireCorps(req);
    if (m.groups && m.groups.id && chemin.startsWith("/api/dossiers/")) S.accesDossier(u, +m.groups.id);
    const out = await rt.h(u, b, m.groups || {}, query);
    if (out && out.__html) return envoyer(res, 200, out.__html, { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'" });
    if (out && out.__fichier) { const f = out.__fichier; return envoyer(res, 200, Buffer.from(f.contenu), { "Content-Type": f.mime, "Content-Disposition": `attachment; filename="${f.nom_fichier}"`, "X-Empreinte-SHA256": f.empreinte }); }
    return envoyer(res, 200, out === undefined ? { ok: true } : out);
  }
  throw new S.Erreur(404, "Route inconnue.");
}

function statique(res, chemin) {
  let f;
  if (chemin.startsWith("/core/")) f = path.join(CORE, path.basename(chemin));
  else { f = path.normalize(path.join(PUB, chemin === "/" ? "index.html" : chemin)); if (!f.startsWith(PUB)) return envoyer(res, 403, { erreur: "Interdit" }); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, "index.html");
  const ext = path.extname(f); res.writeHead(200, { ...SECU, "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" || f.endsWith("sw.js") ? "no-cache" : "public, max-age=300" });
  fs.createReadStream(f).pipe(res);
}

function creerServeur(opts = {}) {
  db.ouvrir(opts.dbFile); seed.reference();
  let info = {};
  if (cfg.SEED_DEMO && !opts.sansDemo) { const r = seed.demo(); if (r) info.demo = r; }
  const pw = seed.premierAdmin(); if (pw) info.motDePasseAdmin = pw;
  const srv = http.createServer((req, res) => {
    traiter(req, res).catch(e => {
      if (!(e instanceof S.Erreur)) { console.error(e); e = new S.Erreur(500, "Erreur interne."); }
      if (!res.headersSent) envoyer(res, e.status, { erreur: e.message, details: e.details });
    });
  });
  return { srv, info };
}
module.exports = { creerServeur };
