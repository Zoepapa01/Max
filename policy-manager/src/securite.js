/* Mots de passe (scrypt), jetons de session, chiffrement AES-256-GCM des champs sensibles. */
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const cfg = require("./config");
const SCRYPT = { N: 16384, r: 8, p: 1 };
function hashPassword(pw) { const salt = crypto.randomBytes(16); const h = crypto.scryptSync(pw, salt, 64, SCRYPT); return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`; }
function verifyPassword(pw, stored) {
  try { const [alg, s, h] = String(stored).split("$"); if (alg !== "scrypt") return false; const exp = Buffer.from(h, "base64"); const got = crypto.scryptSync(String(pw), Buffer.from(s, "base64"), exp.length, SCRYPT); return crypto.timingSafeEqual(exp, got); } catch { return false; }
}
function politiqueMotDePasse(pw) { const e = []; pw = pw || ""; if (pw.length < 10) e.push("10 caractères minimum"); if (!/[A-Z]/.test(pw)) e.push("une majuscule"); if (!/[a-z]/.test(pw)) e.push("une minuscule"); if (!/\d/.test(pw)) e.push("un chiffre"); return e; }
const token = () => crypto.randomBytes(32).toString("base64url");
const sha256 = s => crypto.createHash("sha256").update(s).digest("hex");

let KEY = null;
function key() {
  if (KEY) return KEY;
  if (cfg.DATA_KEY) { KEY = Buffer.from(cfg.DATA_KEY, "base64"); if (KEY.length !== 32) throw new Error("TPM_DATA_KEY doit contenir 32 octets encodés en base64."); return KEY; }
  const f = path.join(cfg.DATA_DIR, `cle-${cfg.ENV}.key`);
  if (fs.existsSync(f)) KEY = Buffer.from(fs.readFileSync(f, "utf8").trim(), "base64");
  else {
    if (cfg.ENV === "production") console.warn("[sécurité] TPM_DATA_KEY absente : une clé locale est générée dans", f, "— à sauvegarder hors du serveur.");
    KEY = crypto.randomBytes(32); fs.mkdirSync(cfg.DATA_DIR, { recursive: true }); fs.writeFileSync(f, KEY.toString("base64"), { mode: 0o600 });
  }
  return KEY;
}
function chiffrer(v) {
  if (v === null || v === undefined || v === "") return v ?? null;
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(String(v), "utf8"), c.final()]);
  return "enc:v1:" + Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
function dechiffrer(v) {
  if (typeof v !== "string" || !v.startsWith("enc:v1:")) return v;
  const b = Buffer.from(v.slice(7), "base64"); const d = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
module.exports = { hashPassword, verifyPassword, politiqueMotDePasse, token, sha256, chiffrer, dechiffrer };
