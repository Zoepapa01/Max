/* Base relationnelle persistante (SQLite intégré à Node.js ≥ 22.13 : aucun serveur de base à installer). */
const fs = require("fs"), path = require("path");
const { DatabaseSync } = require("node:sqlite");
const cfg = require("./config");

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (cle TEXT PRIMARY KEY, valeur TEXT);
CREATE TABLE IF NOT EXISTS utilisateurs (
  id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, nom TEXT NOT NULL, role TEXT NOT NULL,
  compagnie_id INTEGER REFERENCES compagnies(id), mot_de_passe TEXT NOT NULL, doit_changer INTEGER DEFAULT 0,
  actif INTEGER DEFAULT 1, echecs INTEGER DEFAULT 0, bloque_jusqua TEXT, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (jeton_hash TEXT PRIMARY KEY, utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expire_le TEXT NOT NULL, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, le TEXT DEFAULT CURRENT_TIMESTAMP, utilisateur_id INTEGER, utilisateur TEXT, action TEXT NOT NULL, entite TEXT, entite_id TEXT, details TEXT);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY, crm_id TEXT, raison_sociale TEXT NOT NULL, forme_juridique TEXT, rccm TEXT, ifu TEXT,
  adresse TEXT, ville TEXT, representant TEXT, representant_qualite TEXT, telephone TEXT, email TEXT,
  activite_principale TEXT, activites_secondaires TEXT, chiffre_affaires INTEGER, effectif INTEGER,
  parties TEXT DEFAULT '{}', sinistres TEXT DEFAULT '[]', contrats_existants TEXT DEFAULT '[]',
  fictif INTEGER DEFAULT 0, cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP, maj_le TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS compagnies (
  id INTEGER PRIMARY KEY, raison_sociale TEXT NOT NULL, adresse TEXT, agrement_numero TEXT, agrement_justificatif TEXT,
  branches TEXT DEFAULT '[]', branches_justificatif TEXT, contacts TEXT DEFAULT '[]', souscripteurs TEXT DEFAULT '[]',
  capacites TEXT DEFAULT '[]', produits TEXT, conditions_generales TEXT, convention_courtage TEXT, commissions TEXT DEFAULT '[]',
  signataires TEXT DEFAULT '[]', mandat_courtier TEXT, historique TEXT DEFAULT '[]', actif INTEGER DEFAULT 1, fictif INTEGER DEFAULT 0,
  cree_le TEXT DEFAULT CURRENT_TIMESTAMP, maj_le TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS garanties_bib (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL, intitule TEXT NOT NULL, branche TEXT, assiette TEXT DEFAULT 'DM',
  definition TEXT, objet TEXT, evenements TEXT, biens_couverts TEXT, exclusions TEXT, extensions TEXT, franchise TEXT,
  limites TEXT, prevention TEXT, territorialite TEXT, indemnisation TEXT,
  compagnie_id INTEGER REFERENCES compagnies(id), version INTEGER DEFAULT 1, statut TEXT DEFAULT 'projet',
  origine TEXT DEFAULT 'saisie', source_document TEXT, date_validation TEXT, valide_par INTEGER, fictif INTEGER DEFAULT 0,
  cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS parametres (id INTEGER PRIMARY KEY, cle TEXT NOT NULL, valeur TEXT NOT NULL, version INTEGER NOT NULL, applicable_le TEXT, justification TEXT, cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(cle, version));
CREATE TABLE IF NOT EXISTS tarifs (
  id INTEGER PRIMARY KEY, compagnie_id INTEGER REFERENCES compagnies(id), branche TEXT, activite TEXT, garantie_code TEXT NOT NULL,
  taux REAL, taux_unite TEXT DEFAULT 'pm', prime_minimale INTEGER, version INTEGER DEFAULT 1, applicable_le TEXT,
  nature TEXT DEFAULT 'simulation', justificatif TEXT, actif INTEGER DEFAULT 1, fictif INTEGER DEFAULT 0, cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS dossiers (
  id INTEGER PRIMARY KEY, numero TEXT UNIQUE NOT NULL, nature TEXT DEFAULT 'affaire_nouvelle', parent_id INTEGER REFERENCES dossiers(id),
  client_id INTEGER REFERENCES clients(id), branche TEXT NOT NULL DEFAULT 'DAB_PE', statut TEXT NOT NULL DEFAULT 'brouillon',
  objet TEXT, date_effet TEXT, date_echeance TEXT, tacite_reconduction INTEGER DEFAULT 1, preavis_resiliation_jours INTEGER,
  mode TEXT DEFAULT 'unique', quittance TEXT DEFAULT 'unique', pe TEXT DEFAULT '{}', parametres TEXT DEFAULT '{}',
  prime_negociee TEXT DEFAULT '{}', prime_statut TEXT DEFAULT 'simulation', prime_acceptee_ref TEXT,
  conditions_particulieres TEXT, obligations_assure TEXT, sinistres_modalites TEXT, avenant_motif TEXT, avenant_effet TEXT, prime_avenant INTEGER,
  signatures TEXT DEFAULT '[]', paiement TEXT DEFAULT '{}', formalites_ok INTEGER DEFAULT 0, motif_fin TEXT,
  verrouille INTEGER DEFAULT 0, fictif INTEGER DEFAULT 0, cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP, maj_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, nom TEXT NOT NULL, adresse TEXT, ville TEXT,
  gps_lat REAL, gps_lon REAL, activite TEXT, batiment TEXT, annee_construction INTEGER, surface REAL, materiaux TEXT,
  valeur_reconstruction INTEGER, protection TEXT, ordre INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS biens (
  id INTEGER PRIMARY KEY, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, categorie TEXT NOT NULL, description TEXT,
  quantite REAL DEFAULT 1, valeur_declaree INTEGER, base_evaluation TEXT, capital_assure INTEGER, garanties TEXT DEFAULT '[]',
  franchise TEXT, limite TEXT, ordre INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS dossier_garanties (
  id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, code TEXT NOT NULL, intitule TEXT,
  assiette TEXT DEFAULT 'DM', souscrite INTEGER DEFAULT 1, taux REAL, taux_unite TEXT DEFAULT 'pm', taux_sites TEXT DEFAULT '{}',
  prime_minimale INTEGER, majoration_pct REAL, reduction_pct REAL, franchise TEXT, limite TEXT, sous_limite TEXT, capital_forfait INTEGER,
  tarif_id INTEGER, UNIQUE(dossier_id, code));
CREATE TABLE IF NOT EXISTS sections (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, code TEXT NOT NULL, libelle TEXT, type TEXT DEFAULT 'global', ref TEXT, capital INTEGER, prime INTEGER, integrale INTEGER DEFAULT 1, UNIQUE(dossier_id, code));
CREATE TABLE IF NOT EXISTS placements (
  id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, section TEXT DEFAULT 'GLOBAL',
  compagnie_id INTEGER NOT NULL REFERENCES compagnies(id), role TEXT DEFAULT 'coassureur', part_proposee REAL, part_acceptee REAL,
  statut TEXT DEFAULT 'en_attente', commission_pct REAL, frais_aperition_pct REAL, justificatif TEXT, date_confirmation TEXT, commentaire TEXT, maj_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reversements (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, compagnie_id INTEGER NOT NULL, montant INTEGER NOT NULL, date TEXT, reference TEXT, cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY, dossier_id INTEGER REFERENCES dossiers(id), client_id INTEGER, compagnie_id INTEGER, type TEXT NOT NULL, format TEXT NOT NULL,
  version INTEGER NOT NULL, statut TEXT DEFAULT 'projet', nom_fichier TEXT, mime TEXT, contenu BLOB, empreinte TEXT, destinataire TEXT DEFAULT 'client',
  cree_par INTEGER, cree_le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS historique (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, de TEXT, vers TEXT, utilisateur_id INTEGER, utilisateur TEXT, commentaire TEXT, le TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS controles_cima (id INTEGER PRIMARY KEY, article TEXT NOT NULL, theme TEXT NOT NULL, point_de_controle TEXT, version TEXT NOT NULL, source TEXT, verification_juridique TEXT DEFAULT 'à vérifier', actif INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS dossier_conformite (dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, controle_id INTEGER NOT NULL REFERENCES controles_cima(id), statut TEXT DEFAULT 'a_verifier', commentaire TEXT, utilisateur_id INTEGER, le TEXT, PRIMARY KEY(dossier_id, controle_id));
CREATE INDEX IF NOT EXISTS i_sites ON sites(dossier_id);
CREATE INDEX IF NOT EXISTS i_biens ON biens(site_id);
CREATE INDEX IF NOT EXISTS i_pl ON placements(dossier_id);
CREATE INDEX IF NOT EXISTS i_docs ON documents(dossier_id);
`;

let db = null;
function ouvrir(file) {
  file = file || cfg.DB_FILE;
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;"); db.exec(SCHEMA);
  db.prepare("INSERT OR IGNORE INTO meta(cle, valeur) VALUES ('environnement', ?)").run(cfg.ENV);
  const env = db.prepare("SELECT valeur FROM meta WHERE cle='environnement'").get().valeur;
  if (env !== cfg.ENV) throw new Error(`Base « ${env} » ouverte en environnement « ${cfg.ENV} » : refus pour éviter tout mélange test/production.`);
  return db;
}
const get = () => db;
const all = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
function tx(fn) { db.exec("BEGIN"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } }
const J = (v, def) => { if (v === null || v === undefined || v === "") return def; try { return JSON.parse(v); } catch { return def; } };
module.exports = { ouvrir, get, all, one, run, tx, J };
