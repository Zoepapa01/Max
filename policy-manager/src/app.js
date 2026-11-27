/* Serveur HTTP (sans framework) : transport, en-têtes de sécurité, cookies et fichiers statiques de la PWA. L'API est dans src/routes.js. */
const http = require("http"), fs = require("fs"), path = require("path"), url = require("url");
const cfg = require("./config"), db = require("./db"), S = require("./services"), seed = require("./seed");
const API = require("./routes");

const PUB = path.join(__dirname, "..", "public"), CORE = path.join(__dirname, "core");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const SECU = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN", "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; frame-ancestors 'self'; form-action 'self'; base-uri 'none'" };

function envoyer(res, status, data, headers = {}) { const body = typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data); res.writeHead(status, { ...SECU, "Content-Type": typeof data === "string" ? "text/html; charset=utf-8" : Buffer.isBuffer(data) ? "application/octet-stream" : "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }); res.end(body); }
function lireCorps(req) { return new Promise((ok, ko) => { let n = 0; const ch = []; req.on("data", c => { n += c.length; if (n > 5e6) { ko(new S.Erreur(413, "Requête trop volumineuse.")); req.destroy(); } else ch.push(c); }); req.on("end", () => { if (!ch.length) return ok({}); try { ok(JSON.parse(Buffer.concat(ch).toString("utf8"))); } catch { ko(new S.Erreur(400, "JSON invalide.")); } }); req.on("error", ko); }); }
const cookies = req => Object.fromEntries((req.headers.cookie || "").split(";").map(c => c.trim().split("=")).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
const cookieSession = (val, maxAge) => `tpm_session=${val}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cfg.SECURE_COOKIE ? "; Secure" : ""}`;

async function traiter(req, res) {
  const { pathname, query } = url.parse(req.url, true); const chemin = decodeURIComponent(pathname);
  if (!chemin.startsWith("/api/")) return statique(res, chemin);
  if (chemin === "/api/auth/login" && req.method === "POST") { const r = API.connexion(await lireCorps(req), req.socket.remoteAddress || "?"); return envoyer(res, 200, r.reponse, { "Set-Cookie": cookieSession(r.jeton, cfg.SESSION_HOURS * 3600) }); }
  const u = API.session(cookies(req).tpm_session); if (!u) throw new S.Erreur(401, "Session expirée ou absente. Veuillez vous connecter.");
  const body = req.method === "GET" ? {} : await lireCorps(req);
  const out = await API.executer(u, req.method, chemin, query, body, req.headers["x-csrf-token"]);
  if (out.__deconnexion) return envoyer(res, 200, { ok: true }, { "Set-Cookie": cookieSession("", 0) });
  if (out.__html) return envoyer(res, 200, out.__html, { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'" });
  if (out.__fichier) { const f = out.__fichier; return envoyer(res, 200, Buffer.from(f.contenu), { "Content-Type": f.mime, "Content-Disposition": `attachment; filename="${f.nom_fichier}"`, "X-Empreinte-SHA256": f.empreinte }); }
  return envoyer(res, 200, out);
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
  const info = {};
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
