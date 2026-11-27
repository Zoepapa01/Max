/* Configuration par variables d'environnement. TPM_ENV sépare strictement test et production (bases distinctes). */
const path = require("path");
const ENV = (process.env.TPM_ENV || "test").toLowerCase() === "production" ? "production" : "test";
const DATA_DIR = path.resolve(process.env.TPM_DATA_DIR || path.join(__dirname, "..", "data"));
module.exports = {
  ENV, DATA_DIR,
  DB_FILE: process.env.TPM_DB_FILE || path.join(DATA_DIR, ENV === "production" ? "tadagbe-production.sqlite" : "tadagbe-test.sqlite"),
  BACKUP_DIR: path.join(DATA_DIR, "sauvegardes", ENV),
  PORT: +(process.env.PORT || 8080),
  HOST: process.env.HOST || "0.0.0.0",
  SECURE_COOKIE: process.env.TPM_SECURE_COOKIE === "1",
  SESSION_HOURS: +(process.env.TPM_SESSION_HOURS || 10),
  DATA_KEY: process.env.TPM_DATA_KEY || null,          // clé AES-256 (base64, 32 octets) pour les champs sensibles
  ADMIN_PASSWORD: process.env.TPM_ADMIN_PASSWORD || null,
  SEED_DEMO: ENV === "test" && process.env.TPM_SEED !== "0"
};
