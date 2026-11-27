/* Couche métier : lecture/écriture des entités, calculs, workflow, avenants, renouvellements, alertes. */
const db = require("./db");
const { chiffrer, dechiffrer } = require("./securite");
const Calc = require("./core/calcul"), Coass = require("./core/coassurance"), WF = require("./core/workflow"), Br = require("./core/branches");
const { J } = db;

class Erreur extends Error { constructor(status, message, details) { super(message); this.status = status; this.details = details; } }
const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();

/* ---------- Validation des champs ---------- */
const T = {
  txt: v => v === null || v === undefined ? null : String(v).slice(0, 20000).trim(),
  int: v => v === null || v === undefined || v === "" ? null : (isNaN(+v) ? (() => { throw new Erreur(400, `Valeur numérique invalide : ${v}`); })() : Math.round(+v)),
  real: v => v === null || v === undefined || v === "" ? null : (isNaN(+v) ? (() => { throw new Erreur(400, `Valeur numérique invalide : ${v}`); })() : +v),
  bool: v => v ? 1 : 0,
  date: v => { if (!v) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Erreur(400, `Date invalide : ${v} (format AAAA-MM-JJ)`); return v; },
  json: v => JSON.stringify(v ?? null),
  enc: v => chiffrer(T.txt(v)),
  enum: vals => v => { if (v === null || v === undefined || v === "") return null; if (!vals.includes(v)) throw new Erreur(400, `Valeur non autorisée : ${v}`); return v; }
};
function champs(body, spec) { const o = {}; for (const [k, f] of Object.entries(spec)) if (Object.prototype.hasOwnProperty.call(body || {}, k)) o[k] = f(body[k]); return o; }
function inserer(table, o) { const k = Object.keys(o); const r = db.run(`INSERT INTO ${table} (${k.join(",")}) VALUES (${k.map(() => "?").join(",")})`, ...k.map(x => o[x])); return Number(r.lastInsertRowid); }
function maj(table, id, o, extra = "") { const k = Object.keys(o); if (!k.length) return; db.run(`UPDATE ${table} SET ${k.map(x => x + "=?").join(",")}${extra} WHERE id=?`, ...k.map(x => o[x]), id); }

/* ---------- Audit ---------- */
function audit(u, action, entite, id, details) { db.run("INSERT INTO audit(utilisateur_id, utilisateur, action, entite, entite_id, details) VALUES (?,?,?,?,?,?)", u ? u.id : null, u ? u.login : "système", action, entite || null, id == null ? null : String(id), details ? JSON.stringify(details) : null); }

/* ---------- Paramètres versionnés ---------- */
const PARAM_DEFAUT = {
  // Valeurs neutres : aucun taux officiel n'est supposé. À paramétrer à partir des textes et conventions en vigueur.
  tarification: { taux_taxe: null, taxe_base: "prime_nette_accessoires", frais_police: 0, taux_commission: null, frais_aperition_pct: 0, methode_prorata: "prorata_temporis", libelle_taxe: "Taxe sur les contrats d'assurance (taux à paramétrer)" },
  alertes_echeance: [90, 60, 30],
  courtier: { raison_sociale: "Tadagbé — Cabinet de courtage en assurance (en cours de constitution)", adresse: "Cotonou, Bénin (à compléter)", agrement: "Agrément d'intermédiaire : à obtenir / à renseigner", rccm: "À renseigner", ifu: "À renseigner", garantie_financiere: "À renseigner", rc_professionnelle: "À renseigner", mention: "Tadagbé est un intermédiaire d'assurance (courtier). Tadagbé n'est pas une compagnie d'assurance et ne porte aucun risque." },
  branches_personnalisees: {},
  // Modèle de police administrable : textes par défaut (repris seulement s'ils proviennent de conditions validées), pied de page.
  modele_police: { pied_de_page: "Document établi par le courtier sur la base des accords des assureurs. Seuls les exemplaires signés par les parties habilitées font foi.", textes: { obligations_assure: "", sinistres_modalites: "", resiliation: "", dispositions_legales: "", paiement: "" } }
};
function parametre(cle) { const r = db.one("SELECT * FROM parametres WHERE cle=? ORDER BY version DESC LIMIT 1", cle); return r ? { valeur: J(r.valeur, null), version: r.version, applicable_le: r.applicable_le, cree_le: r.cree_le } : { valeur: PARAM_DEFAUT[cle], version: 0 }; }
function setParametre(u, cle, valeur, justification, applicable_le) {
  if (!PARAM_DEFAUT.hasOwnProperty(cle)) throw new Erreur(400, "Paramètre inconnu.");
  if (!justification) throw new Erreur(400, "Une justification (source, convention, décision) est requise pour toute nouvelle version.");
  const v = parametre(cle).version + 1;
  db.run("INSERT INTO parametres(cle, valeur, version, applicable_le, justification, cree_par) VALUES (?,?,?,?,?,?)", cle, JSON.stringify(valeur), v, applicable_le || today(), justification, u.id);
  audit(u, "parametre.version", "parametre", cle, { version: v, valeur, justification }); return parametre(cle);
}

/* ---------- Clients ---------- */
const CLIENT_SPEC = { crm_id: T.txt, raison_sociale: T.txt, forme_juridique: T.txt, rccm: T.enc, ifu: T.enc, adresse: T.txt, ville: T.txt, representant: T.txt, representant_qualite: T.txt, telephone: T.enc, email: T.enc, activite_principale: T.txt, activites_secondaires: T.txt, chiffre_affaires: T.int, effectif: T.int, parties: T.json, sinistres: T.json, contrats_existants: T.json, fictif: T.bool };
function clientLu(r) { if (!r) return null; const c = { ...r }; for (const k of ["rccm", "ifu", "telephone", "email"]) c[k] = dechiffrer(c[k]); c.parties = J(c.parties, {}); c.sinistres = J(c.sinistres, []); c.contrats_existants = J(c.contrats_existants, []); return c; }
function clients() { return db.all("SELECT * FROM clients ORDER BY raison_sociale").map(clientLu); }
function client(id) { const c = clientLu(db.one("SELECT * FROM clients WHERE id=?", id)); if (!c) throw new Erreur(404, "Client introuvable."); c.dossiers = db.all("SELECT id, numero, statut, nature, date_effet, date_echeance FROM dossiers WHERE client_id=? ORDER BY id DESC", id); c.sites = db.all("SELECT s.id, s.nom, s.adresse, s.ville, d.numero FROM sites s JOIN dossiers d ON d.id=s.dossier_id WHERE d.client_id=? ORDER BY s.nom", id); return c; }
function enregistrerClient(u, id, body) {
  const o = champs(body, CLIENT_SPEC);
  if (!id && !o.raison_sociale) throw new Erreur(400, "La raison sociale est obligatoire.");
  if (id) { client(id); maj("clients", id, o, ", maj_le=CURRENT_TIMESTAMP"); audit(u, "client.modifie", "client", id, Object.keys(o)); return client(id); }
  o.cree_par = u.id; const nid = inserer("clients", o); audit(u, "client.cree", "client", nid, { raison_sociale: o.raison_sociale }); return client(nid);
}
/* Import d'une entreprise du Tadagbé Business CRM (même nommage de champs que la collection « entreprises »). */
function importerDepuisCRM(u, e) {
  if (!e || !e.raisonSociale) throw new Erreur(400, "Fiche CRM invalide : raisonSociale manquante.");
  const ex = e.id ? db.one("SELECT id FROM clients WHERE crm_id=?", String(e.id)) : null;
  const body = { crm_id: e.id ? String(e.id) : null, raison_sociale: e.raisonSociale, forme_juridique: e.formeJuridique, rccm: e.rccm, ifu: e.ifu, adresse: [e.adresse, e.quartier].filter(Boolean).join(", "), ville: e.ville, representant: e.responsable, telephone: e.telephone, email: e.email, activite_principale: e.activite || e.secteur, chiffre_affaires: e.chiffreAffaires, effectif: e.effectif };
  Object.keys(body).forEach(k => body[k] === undefined && delete body[k]);
  return enregistrerClient(u, ex ? ex.id : null, body);
}

/* ---------- Compagnies ---------- */
const CIE_SPEC = { raison_sociale: T.txt, adresse: T.txt, agrement_numero: T.txt, agrement_justificatif: T.txt, branches: T.json, branches_justificatif: T.txt, contacts: T.json, souscripteurs: T.json, capacites: T.json, produits: T.txt, conditions_generales: T.txt, convention_courtage: T.txt, commissions: T.json, signataires: T.json, mandat_courtier: T.txt, historique: T.json, actif: T.bool, fictif: T.bool };
function cieLue(r) { if (!r) return null; const c = { ...r }; for (const k of ["branches", "contacts", "souscripteurs", "capacites", "commissions", "signataires", "historique"]) c[k] = J(c[k], []);
  // Aucune présomption : un agrément, une capacité ou un mandat n'est « justifié » que si un justificatif est enregistré.
  c.agrement_justifie = !!(c.agrement_numero && c.agrement_justificatif); c.branches_justifiees = !!c.branches_justificatif; c.mandat_justifie = !!c.mandat_courtier;
  c.signataires = c.signataires.map(s => ({ ...s, habilite: !!(s.nom && s.justificatif) })); return c; }
const compagnies = (tous) => db.all(`SELECT * FROM compagnies ${tous ? "" : "WHERE actif=1"} ORDER BY raison_sociale`).map(cieLue);
function compagnie(id) { const c = cieLue(db.one("SELECT * FROM compagnies WHERE id=?", id)); if (!c) throw new Erreur(404, "Compagnie introuvable."); return c; }
function enregistrerCompagnie(u, id, body) {
  const o = champs(body, CIE_SPEC); if (!id && !o.raison_sociale) throw new Erreur(400, "La raison sociale est obligatoire.");
  if (id) { compagnie(id); maj("compagnies", id, o, ", maj_le=CURRENT_TIMESTAMP"); audit(u, o.actif === 0 ? "compagnie.desactivee" : "compagnie.modifiee", "compagnie", id, Object.keys(o)); return compagnie(id); }
  const nid = inserer("compagnies", o); audit(u, "compagnie.creee", "compagnie", nid, { raison_sociale: o.raison_sociale }); return compagnie(nid);
}

/* ---------- Bibliothèque des garanties et clauses ---------- */
const GAR_SPEC = { code: T.txt, intitule: T.txt, branche: T.txt, assiette: T.enum(["DM", "PE", "CARENCE", "FORFAIT"]), definition: T.txt, objet: T.txt, evenements: T.txt, biens_couverts: T.txt, exclusions: T.txt, extensions: T.txt, franchise: T.txt, limites: T.txt, prevention: T.txt, territorialite: T.txt, indemnisation: T.txt, compagnie_id: T.int, source_document: T.txt, fictif: T.bool };
const garantiesBib = () => db.all("SELECT g.*, c.raison_sociale AS compagnie FROM garanties_bib g LEFT JOIN compagnies c ON c.id=g.compagnie_id ORDER BY g.code, g.compagnie_id, g.version DESC");
function garantieBib(id) { const g = db.one("SELECT g.*, c.raison_sociale AS compagnie FROM garanties_bib g LEFT JOIN compagnies c ON c.id=g.compagnie_id WHERE g.id=?", id); if (!g) throw new Erreur(404, "Garantie introuvable."); return g; }
/* Toute création ou modification produit une NOUVELLE version au statut « projet » : une clause validée n'est jamais modifiée en place. */
function enregistrerGarantie(u, id, body, origine) {
  const o = champs(body, GAR_SPEC);
  if (id) { const prev = garantieBib(id); const base = { ...prev }; ["id", "compagnie", "statut", "date_validation", "valide_par", "cree_le", "cree_par", "version"].forEach(k => delete base[k]); Object.assign(base, o);
    const v = db.one("SELECT MAX(version) v FROM garanties_bib WHERE code=? AND IFNULL(compagnie_id,0)=IFNULL(?,0)", base.code, base.compagnie_id).v || 0;
    const nid = inserer("garanties_bib", { ...base, version: v + 1, statut: "projet", origine: origine || "saisie", cree_par: u.id }); audit(u, "garantie.nouvelle_version", "garantie", nid, { de: id, version: v + 1 }); return garantieBib(nid); }
  if (!o.code || !o.intitule) throw new Erreur(400, "Code et intitulé obligatoires.");
  const v = db.one("SELECT MAX(version) v FROM garanties_bib WHERE code=? AND IFNULL(compagnie_id,0)=IFNULL(?,0)", o.code, o.compagnie_id ?? null).v || 0;
  const nid = inserer("garanties_bib", { ...o, version: v + 1, statut: "projet", origine: origine || "saisie", cree_par: u.id }); audit(u, "garantie.creee", "garantie", nid, { code: o.code, origine }); return garantieBib(nid);
}
function validerGarantie(u, id, { source_document }) {
  const g = garantieBib(id);
  if (!g.compagnie_id) throw new Erreur(400, "Une clause ne peut être validée que si elle est rattachée à la compagnie qui l'a approuvée.");
  if (!(source_document || g.source_document)) throw new Erreur(400, "Référence du document d'approbation de l'assureur requise (conditions générales, particulières, courrier…).");
  if (g.cree_par === u.id) throw new Erreur(403, "Séparation des tâches : l'auteur d'une clause ne peut pas la valider.");
  db.run("UPDATE garanties_bib SET statut='validee', date_validation=?, valide_par=?, source_document=? WHERE id=?", today(), u.id, source_document || g.source_document, id);
  db.run("UPDATE garanties_bib SET statut='remplacee' WHERE code=? AND IFNULL(compagnie_id,0)=IFNULL(?,0) AND statut='validee' AND id<>?", g.code, g.compagnie_id, id);
  audit(u, "garantie.validee", "garantie", id, { code: g.code, version: g.version, source_document }); return garantieBib(id);
}
function importerGaranties(u, liste) {
  if (!Array.isArray(liste)) throw new Erreur(400, "Format attendu : tableau JSON de garanties.");
  return db.tx(() => liste.map(x => enregistrerGarantie(u, null, x, "import").id));
}

/* ---------- Tarifs (grilles versionnées) ---------- */
const TARIF_SPEC = { compagnie_id: T.int, branche: T.txt, activite: T.txt, garantie_code: T.txt, taux: T.real, taux_unite: T.enum(["pct", "pm"]), prime_minimale: T.int, applicable_le: T.date, nature: T.enum(["simulation", "convenu"]), justificatif: T.txt, fictif: T.bool };
const tarifs = () => db.all("SELECT t.*, c.raison_sociale AS compagnie FROM tarifs t LEFT JOIN compagnies c ON c.id=t.compagnie_id WHERE t.actif=1 ORDER BY garantie_code, version DESC");
function enregistrerTarif(u, body) {
  const o = champs(body, TARIF_SPEC); if (!o.garantie_code) throw new Erreur(400, "Code de garantie obligatoire.");
  if (o.nature === "convenu" && !o.justificatif) throw new Erreur(400, "Un taux « convenu » exige la référence de l'accord écrit de l'assureur.");
  const prev = db.one("SELECT id, version FROM tarifs WHERE actif=1 AND IFNULL(compagnie_id,0)=IFNULL(?,0) AND IFNULL(branche,'')=IFNULL(?,'') AND IFNULL(activite,'')=IFNULL(?,'') AND garantie_code=? ORDER BY version DESC LIMIT 1", o.compagnie_id ?? null, o.branche ?? null, o.activite ?? null, o.garantie_code);
  if (prev) db.run("UPDATE tarifs SET actif=0 WHERE id=?", prev.id);
  const id = inserer("tarifs", { ...o, version: prev ? prev.version + 1 : 1, cree_par: u.id }); audit(u, "tarif.version", "tarif", id, o); return id;
}
function tarifApplicable(compagnieId, branche, activite, code) {
  return db.one(`SELECT * FROM tarifs WHERE actif=1 AND garantie_code=? AND (compagnie_id=? OR compagnie_id IS NULL) AND (branche=? OR branche IS NULL) AND (activite=? OR activite IS NULL)
    ORDER BY (compagnie_id IS NOT NULL) DESC, (activite IS NOT NULL) DESC, (branche IS NOT NULL) DESC LIMIT 1`, code, compagnieId ?? null, branche ?? null, activite ?? null);
}

/* ---------- Dossiers ---------- */
function prochainNumero(prefixe) { const an = new Date().getFullYear(); const n = db.one("SELECT COUNT(*) n FROM dossiers WHERE numero LIKE ?", `${prefixe}-${an}-%`).n + 1; return `${prefixe}-${an}-${String(n).padStart(4, "0")}`; }
function dossierBrut(id) { const d = db.one("SELECT * FROM dossiers WHERE id=?", id); if (!d) throw new Erreur(404, "Dossier introuvable."); for (const k of ["pe", "parametres", "prime_negociee", "paiement"]) d[k] = J(d[k], {}); d.signatures = J(d.signatures, []); return d; }
function parametresEffectifs(d) { return { ...parametre("tarification").valeur, ...(d.parametres || {}) }; }
function chefDeFile(placements) { const ok = placements.filter(p => p.statut !== "refuse"); return (ok.find(p => p.role === "aperiteur") || ok.find(p => p.role === "unique") || {}).compagnie_id || null; }

function clausesPourDossier(garanties, placements) {
  const cie = chefDeFile(placements); const res = [];
  for (const g of garanties.filter(x => x.souscrite)) {
    const v = cie ? db.one("SELECT * FROM garanties_bib WHERE code=? AND compagnie_id=? AND statut='validee' ORDER BY version DESC LIMIT 1", g.code, cie) : null;
    const p = v ? null : db.one("SELECT * FROM garanties_bib WHERE code=? AND (compagnie_id=? OR compagnie_id IS NULL) AND statut='projet' ORDER BY (compagnie_id IS NOT NULL) DESC, version DESC LIMIT 1", g.code, cie);
    res.push({ code: g.code, intitule: g.intitule, clause: v || p || null, validee: !!v });
  }
  return res;
}

function dossier(id, u) {
  const d = dossierBrut(id);
  const c = d.client_id ? clientLu(db.one("SELECT * FROM clients WHERE id=?", d.client_id)) : null;
  const sites = db.all("SELECT * FROM sites WHERE dossier_id=? ORDER BY ordre, id", id).map(s => ({ ...s, biens: db.all("SELECT * FROM biens WHERE site_id=? ORDER BY ordre, id", s.id).map(b => ({ ...b, garanties: J(b.garanties, []) })) }));
  const garanties = db.all("SELECT * FROM dossier_garanties WHERE dossier_id=? ORDER BY id", id).map(g => ({ ...g, souscrite: !!g.souscrite, taux_sites: J(g.taux_sites, {}) }));
  const sections = db.all("SELECT * FROM sections WHERE dossier_id=? ORDER BY id", id).map(s => ({ ...s, integrale: !!s.integrale }));
  const placements = db.all("SELECT p.*, c.raison_sociale AS compagnie_nom FROM placements p JOIN compagnies c ON c.id=p.compagnie_id WHERE p.dossier_id=? ORDER BY p.section, (p.role='aperiteur') DESC, p.id", id);
  const reversements = db.all("SELECT r.*, c.raison_sociale AS compagnie FROM reversements r JOIN compagnies c ON c.id=r.compagnie_id WHERE dossier_id=? ORDER BY date", id);
  const parametres = parametresEffectifs(d);
  const calcul = Calc.calculerDossier({ sites, garanties, pe: d.pe, parametres, prime_negociee: d.prime_negociee });
  const coassurance = Coass.calculer({ sections, placements, calcul, parametres, quittance: d.quittance, reversements });
  const simulation = Coass.calculer({ sections, placements, calcul, parametres, quittance: d.quittance, reversements, mode: "propose" });
  const documents = db.all("SELECT id, type, format, version, statut, nom_fichier, destinataire, compagnie_id, cree_le, cree_par FROM documents WHERE dossier_id=? ORDER BY id DESC", id);
  const historique = db.all("SELECT * FROM historique WHERE dossier_id=? ORDER BY id", id);
  const conformite = db.all("SELECT k.id AS controle_id, k.article, k.theme, k.point_de_controle, k.version, k.source, k.verification_juridique, IFNULL(dc.statut,'a_verifier') AS statut, dc.commentaire, dc.le FROM controles_cima k LEFT JOIN dossier_conformite dc ON dc.controle_id=k.id AND dc.dossier_id=? WHERE k.actif=1 ORDER BY k.id", id);
  const clauses = clausesPourDossier(garanties, placements);
  let prorataAvenant = null;
  if (d.nature === "avenant" && d.parent_id) {
    const parent = dossier(d.parent_id, null); const ecart = calcul.prime_nette - parent.calcul.prime_nette;
    prorataAvenant = { prime_parent: parent.calcul.prime_nette, ecart_annuel: ecart, date_effet_avenant: d.avenant_effet || d.date_effet, methode: parametres.methode_prorata, prime_avenant: Calc.prorata(ecart, d.avenant_effet || d.date_effet, parent.date_effet, parent.date_echeance, parametres.methode_prorata) };
  }
  const branche = Br.liste(parametre("branches_personnalisees").valeur)[d.branche] || { libelle: d.branche };
  const ctx = { dossier: d, sites, garanties, coass: coassurance, calcul, documents, signatures: d.signatures, paiement: d.paiement, conformite, clausesNonValidees: clauses.filter(c => !c.validee).map(c => c.code), today: today() };
  const transitions = (WF.TRANSITIONS[d.statut] || []).map(v => ({ vers: v, libelle: WF.STATUTS[v], blocages: WF.controles({ ...ctx, role: u ? u.role : "administrateur", motif: "x" }, v) }));
  return { ...d, statut_libelle: WF.STATUTS[d.statut], branche_libelle: branche.libelle, branche_def: branche, client: c, sites, garanties, sections, placements, reversements, parametres, calcul, coassurance, simulation, documents, historique, conformite, clauses, prorata_avenant: prorataAvenant, transitions, informations_manquantes: WF.informationsManquantes(ctx), modifiable: !d.verrouille && WF.MODIFIABLES.has(d.statut) };
}

/* Vue limitée d'un partenaire assureur : ses propres lignes de placement, sans commissions ni données des autres compagnies. */
function vuePartenaire(dc, compagnieId) {
  const filtre = x => x.compagnie_id === compagnieId;
  const strip = co => ({ ...co, sections: co.sections.map(s => ({ ...s, lignes: s.lignes.filter(filtre).map(l => ({ ...l, commission: undefined, commission_pct: undefined })) })), compagnies: co.compagnies.filter(filtre).map(c => ({ ...c, commission: undefined, a_reverser: undefined, solde: undefined, net_compagnie: undefined })), totaux: undefined });
  const client = dc.client ? { id: dc.client.id, raison_sociale: dc.client.raison_sociale, activite_principale: dc.client.activite_principale, adresse: dc.client.adresse, ville: dc.client.ville } : null;
  return { ...dc, client, placements: dc.placements.filter(filtre).map(p => ({ ...p, commission_pct: undefined })), reversements: [], parametres: { ...dc.parametres, taux_commission: undefined }, calcul: { ...dc.calcul, commission: undefined, taux_commission: undefined }, coassurance: strip(dc.coassurance), simulation: strip(dc.simulation), documents: dc.documents.filter(x => x.destinataire !== "interne"), historique: [], conformite: [], transitions: [], prime_negociee: {} };
}
function dossiersListe(u) {
  const where = u.role === "partenaire" ? "WHERE d.id IN (SELECT dossier_id FROM placements WHERE compagnie_id=?)" : ""; const args = u.role === "partenaire" ? [u.compagnie_id] : [];
  return db.all(`SELECT d.id, d.numero, d.nature, d.statut, d.branche, d.date_effet, d.date_echeance, d.mode, d.fictif, d.maj_le, d.parent_id, c.raison_sociale AS client FROM dossiers d LEFT JOIN clients c ON c.id=d.client_id ${where} ORDER BY d.maj_le DESC`, ...args).map(d => ({ ...d, statut_libelle: WF.STATUTS[d.statut] }));
}
function accesDossier(u, id) {
  if (u.role !== "partenaire") return;
  if (!db.one("SELECT 1 FROM placements WHERE dossier_id=? AND compagnie_id=?", id, u.compagnie_id)) throw new Erreur(403, "Accès refusé : votre compagnie n'est pas consultée sur ce dossier.");
}

function verifierModifiable(d, niveau) {
  if (d.verrouille) throw new Erreur(409, "Police définitive verrouillée : toute modification contractuelle doit passer par un avenant.");
  if (niveau === "technique" && !WF.MODIFIABLES.has(d.statut)) throw new Erreur(409, `Dossier au statut « ${WF.STATUTS[d.statut]} » : revenir en négociation pour modifier les données techniques.`);
}
const DOSSIER_SPEC = { client_id: T.int, branche: T.txt, objet: T.txt, date_effet: T.date, date_echeance: T.date, tacite_reconduction: T.bool, preavis_resiliation_jours: T.int, mode: T.enum(["unique", "coassurance"]), quittance: T.enum(["unique", "separee"]), pe: T.json, parametres: T.json, conditions_particulieres: T.txt, obligations_assure: T.txt, sinistres_modalites: T.txt, avenant_motif: T.txt, avenant_effet: T.date, fictif: T.bool };
function creerDossier(u, body) {
  const o = champs(body, DOSSIER_SPEC); o.branche = o.branche || "DAB_PE";
  const br = Br.liste(parametre("branches_personnalisees").valeur)[o.branche]; if (!br) throw new Erreur(400, "Branche inconnue.");
  if (!br.disponible) throw new Erreur(400, `La branche « ${br.libelle} » n'est pas encore paramétrée dans cette version.`);
  if (o.client_id) client(o.client_id);
  const p = parametre("tarification"); o.parametres = JSON.stringify({ ...p.valeur, version_parametres: p.version, ...(J(o.parametres, {}) || {}) });
  o.numero = prochainNumero("TPM"); o.cree_par = u.id; o.statut = "brouillon";
  const id = db.tx(() => {
    const id = inserer("dossiers", o);
    db.run("INSERT INTO sections(dossier_id, code, libelle, type, integrale) VALUES (?,?,?,?,1)", id, "GLOBAL", "Ensemble du contrat", "global");
    db.run("INSERT INTO historique(dossier_id, de, vers, utilisateur_id, utilisateur, commentaire) VALUES (?,?,?,?,?,?)", id, null, "brouillon", u.id, u.login, "Création du dossier");
    return id;
  });
  audit(u, "dossier.cree", "dossier", id, { numero: o.numero }); return id;
}
function modifierDossier(u, id, body) {
  const d = dossierBrut(id); verifierModifiable(d);
  const o = champs(body, DOSSIER_SPEC);
  const techniques = ["client_id", "branche", "pe", "parametres", "mode", "date_effet", "date_echeance"];
  if (Object.keys(o).some(k => techniques.includes(k))) verifierModifiable(d, "technique");
  if (o.client_id) client(o.client_id);
  if (o.parametres) o.parametres = JSON.stringify({ ...d.parametres, ...J(o.parametres, {}) });
  maj("dossiers", id, o, ", maj_le=CURRENT_TIMESTAMP"); audit(u, "dossier.modifie", "dossier", id, Object.keys(o));
}
const toucher = id => db.run("UPDATE dossiers SET maj_le=CURRENT_TIMESTAMP WHERE id=?", id);

const SITE_SPEC = { nom: T.txt, adresse: T.txt, ville: T.txt, gps_lat: T.real, gps_lon: T.real, activite: T.txt, batiment: T.txt, annee_construction: T.int, surface: T.real, materiaux: T.txt, valeur_reconstruction: T.int, protection: T.txt, ordre: T.int };
function enregistrerSite(u, dossierId, siteId, body) {
  verifierModifiable(dossierBrut(dossierId), "technique"); const o = champs(body, SITE_SPEC);
  if (o.gps_lat != null && (o.gps_lat < -90 || o.gps_lat > 90)) throw new Erreur(400, "Latitude invalide."); if (o.gps_lon != null && (o.gps_lon < -180 || o.gps_lon > 180)) throw new Erreur(400, "Longitude invalide.");
  if (siteId) { if (!db.one("SELECT 1 FROM sites WHERE id=? AND dossier_id=?", siteId, dossierId)) throw new Erreur(404, "Site introuvable."); maj("sites", siteId, o); }
  else { if (!o.nom) throw new Erreur(400, "Le nom du site est obligatoire."); siteId = inserer("sites", { ...o, dossier_id: dossierId }); }
  toucher(dossierId); audit(u, "site.enregistre", "site", siteId, { dossier: dossierId }); return siteId;
}
function supprimerSite(u, dossierId, siteId) { verifierModifiable(dossierBrut(dossierId), "technique"); db.run("DELETE FROM sites WHERE id=? AND dossier_id=?", siteId, dossierId); db.run("DELETE FROM sections WHERE dossier_id=? AND type='site' AND ref=?", dossierId, String(siteId)); toucher(dossierId); audit(u, "site.supprime", "site", siteId, { dossier: dossierId }); }
const BIEN_SPEC = { categorie: T.txt, description: T.txt, quantite: T.real, valeur_declaree: T.int, base_evaluation: T.txt, capital_assure: T.int, garanties: T.json, franchise: T.txt, limite: T.txt, ordre: T.int };
function enregistrerBien(u, dossierId, siteId, bienId, body) {
  verifierModifiable(dossierBrut(dossierId), "technique"); if (!db.one("SELECT 1 FROM sites WHERE id=? AND dossier_id=?", siteId, dossierId)) throw new Erreur(404, "Site introuvable.");
  const o = champs(body, BIEN_SPEC); if (o.capital_assure != null && o.capital_assure < 0) throw new Erreur(400, "Capital négatif.");
  if (bienId) { if (!db.one("SELECT 1 FROM biens WHERE id=? AND site_id=?", bienId, siteId)) throw new Erreur(404, "Bien introuvable."); maj("biens", bienId, o); }
  else { if (!o.categorie) throw new Erreur(400, "La catégorie du bien est obligatoire."); if (o.capital_assure == null && o.valeur_declaree != null) o.capital_assure = o.valeur_declaree; bienId = inserer("biens", { ...o, site_id: siteId }); }
  toucher(dossierId); audit(u, "bien.enregistre", "bien", bienId, { dossier: dossierId, site: siteId, capital: o.capital_assure }); return bienId;
}
function supprimerBien(u, dossierId, siteId, bienId) { verifierModifiable(dossierBrut(dossierId), "technique"); db.run("DELETE FROM biens WHERE id=? AND site_id=? AND site_id IN (SELECT id FROM sites WHERE dossier_id=?)", bienId, siteId, dossierId); toucher(dossierId); audit(u, "bien.supprime", "bien", bienId, { dossier: dossierId }); }

const DG_SPEC = { code: T.txt, intitule: T.txt, assiette: T.enum(["DM", "PE", "CARENCE", "FORFAIT"]), souscrite: T.bool, taux: T.real, taux_unite: T.enum(["pct", "pm"]), taux_sites: T.json, prime_minimale: T.int, majoration_pct: T.real, reduction_pct: T.real, franchise: T.txt, limite: T.txt, sous_limite: T.txt, capital_forfait: T.int };
function enregistrerGarantieDossier(u, dossierId, body) {
  const d = dossierBrut(dossierId); verifierModifiable(d, "technique"); const o = champs(body, DG_SPEC); if (!o.code) throw new Erreur(400, "Code de garantie requis.");
  for (const k of ["majoration_pct", "reduction_pct"]) if (o[k] != null && (o[k] < 0 || o[k] > 100)) throw new Erreur(400, "Majoration et réduction : entre 0 et 100 %.");
  if (o.taux != null && o.taux < 0) throw new Erreur(400, "Taux négatif.");
  const ex = db.one("SELECT id FROM dossier_garanties WHERE dossier_id=? AND code=?", dossierId, o.code);
  if (!ex) {
    const bib = db.one("SELECT intitule, assiette FROM garanties_bib WHERE code=? ORDER BY (statut='validee') DESC, version DESC LIMIT 1", o.code);
    o.intitule = o.intitule || (bib && bib.intitule) || o.code; o.assiette = o.assiette || (bib && bib.assiette) || "DM";
    if (o.taux == null && body.appliquer_tarif !== false) { // reprise de la grille tarifaire versionnée la plus spécifique, si elle existe
      const pls = db.all("SELECT compagnie_id, role, statut FROM placements WHERE dossier_id=?", dossierId); const cl = d.client_id ? db.one("SELECT activite_principale FROM clients WHERE id=?", d.client_id) : null;
      const t = tarifApplicable(chefDeFile(pls), d.branche, cl && cl.activite_principale, o.code); if (t) { o.taux = t.taux; o.taux_unite = t.taux_unite; o.prime_minimale = o.prime_minimale ?? t.prime_minimale; o.tarif_id = t.id; }
    }
    inserer("dossier_garanties", { ...o, dossier_id: dossierId, souscrite: o.souscrite ?? 1 });
  } else maj("dossier_garanties", ex.id, o);
  toucher(dossierId); audit(u, "garantie_dossier.enregistree", "dossier", dossierId, o);
}
function supprimerGarantieDossier(u, dossierId, code) { verifierModifiable(dossierBrut(dossierId), "technique"); db.run("DELETE FROM dossier_garanties WHERE dossier_id=? AND code=?", dossierId, code); toucher(dossierId); audit(u, "garantie_dossier.retiree", "dossier", dossierId, { code }); }

/* Prime négociée : saisie justifiée, validée par une autre personne (validateur). */
function negocierPrime(u, id, { montant, justification }) {
  const d = dossierBrut(id); verifierModifiable(d, "technique");
  if (montant === null || montant === "" || montant === undefined) { db.run("UPDATE dossiers SET prime_negociee='{}', prime_statut='simulation' WHERE id=?", id); audit(u, "prime.negociee_retiree", "dossier", id); return; }
  if (!(+montant > 0)) throw new Erreur(400, "Montant invalide."); if (!justification) throw new Erreur(400, "Justification obligatoire.");
  db.run("UPDATE dossiers SET prime_negociee=?, prime_statut='simulation', maj_le=CURRENT_TIMESTAMP WHERE id=?", JSON.stringify({ montant: Math.round(+montant), justification, saisie_par: u.id, saisie_par_nom: u.nom, saisie_le: now(), validee: false }), id);
  audit(u, "prime.negociee", "dossier", id, { montant, justification });
}
function validerPrime(u, id) {
  const d = dossierBrut(id); verifierModifiable(d, "technique"); const pn = d.prime_negociee; if (!pn.montant) throw new Erreur(400, "Aucune prime négociée à valider.");
  if (pn.saisie_par === u.id) throw new Erreur(403, "Séparation des tâches : la personne qui a saisi la prime négociée ne peut pas la valider.");
  db.run("UPDATE dossiers SET prime_negociee=? WHERE id=?", JSON.stringify({ ...pn, validee: true, validee_par: u.id, validee_par_nom: u.nom, validee_le: now() }), id);
  audit(u, "prime.negociee_validee", "dossier", id, { montant: pn.montant });
}
/* Distinction simulation interne / prime acceptée par l'assureur : l'acceptation exige la référence de l'accord écrit. */
function accepterPrime(u, id, { reference, annuler }) {
  const d = dossierBrut(id); verifierModifiable(d);
  if (annuler) { db.run("UPDATE dossiers SET prime_statut='simulation', prime_acceptee_ref=NULL WHERE id=?", id); audit(u, "prime.acceptation_annulee", "dossier", id); return; }
  if (!reference) throw new Erreur(400, "Référence de l'accord écrit de l'assureur (courrier, courriel, offre signée) requise.");
  db.run("UPDATE dossiers SET prime_statut='acceptee', prime_acceptee_ref=? WHERE id=?", reference, id); audit(u, "prime.acceptee_assureur", "dossier", id, { reference });
}

/* ---------- Placement / coassurance ---------- */
const SEC_SPEC = { code: T.txt, libelle: T.txt, type: T.enum(["global", "site", "garantie", "tranche"]), ref: T.txt, capital: T.int, prime: T.int, integrale: T.bool };
function enregistrerSection(u, dossierId, body) {
  verifierModifiable(dossierBrut(dossierId), "technique"); const o = champs(body, SEC_SPEC); if (!o.code) throw new Erreur(400, "Code de section requis.");
  const ex = db.one("SELECT id FROM sections WHERE dossier_id=? AND code=?", dossierId, o.code);
  if (ex) maj("sections", ex.id, o); else inserer("sections", { ...o, dossier_id: dossierId }); audit(u, "section.enregistree", "dossier", dossierId, o);
}
function supprimerSection(u, dossierId, code) { verifierModifiable(dossierBrut(dossierId), "technique"); if (db.one("SELECT 1 FROM placements WHERE dossier_id=? AND section=?", dossierId, code)) throw new Erreur(409, "Retirer d'abord les placements de cette section."); db.run("DELETE FROM sections WHERE dossier_id=? AND code=?", dossierId, code); audit(u, "section.supprimee", "dossier", dossierId, { code }); }
const PL_SPEC = { section: T.txt, compagnie_id: T.int, role: T.enum(["unique", "aperiteur", "coassureur"]), part_proposee: T.real, part_acceptee: T.real, statut: T.enum(["en_attente", "accepte", "refuse"]), commission_pct: T.real, frais_aperition_pct: T.real, justificatif: T.txt, date_confirmation: T.date, commentaire: T.txt };
function enregistrerPlacement(u, dossierId, placementId, body) {
  const d = dossierBrut(dossierId); verifierModifiable(d, "technique"); const o = champs(body, PL_SPEC);
  for (const k of ["part_proposee", "part_acceptee"]) if (o[k] != null && (o[k] < 0 || o[k] > 100)) throw new Erreur(400, "Une quote-part doit être comprise entre 0 et 100 %.");
  const cur = placementId ? db.one("SELECT * FROM placements WHERE id=? AND dossier_id=?", placementId, dossierId) : null; if (placementId && !cur) throw new Erreur(404, "Placement introuvable.");
  const fin = { ...(cur || {}), ...o };
  if (u.role === "partenaire") { if (!cur || cur.compagnie_id !== u.compagnie_id) throw new Erreur(403, "Vous ne pouvez répondre que pour votre compagnie."); for (const k of Object.keys(o)) if (!["statut", "part_acceptee", "justificatif", "date_confirmation", "commentaire"].includes(k)) delete o[k]; }
  if (fin.compagnie_id) { const c = compagnie(fin.compagnie_id); if (!c.actif) throw new Erreur(400, "Compagnie désactivée."); }
  if (fin.statut === "accepte") { if (fin.part_acceptee == null) throw new Erreur(400, "Quote-part acceptée requise."); if (!fin.justificatif || !fin.date_confirmation) throw new Erreur(400, "Une acceptation doit être justifiée (référence de l'accord écrit et date de confirmation)."); }
  if (d.mode === "unique" && fin.role !== "unique" && !cur) o.role = "unique";
  if (placementId) maj("placements", placementId, o, ", maj_le=CURRENT_TIMESTAMP");
  else { if (!o.compagnie_id) throw new Erreur(400, "Compagnie requise."); o.section = o.section || "GLOBAL"; if (!db.one("SELECT 1 FROM sections WHERE dossier_id=? AND code=?", dossierId, o.section)) throw new Erreur(400, "Section inconnue."); placementId = inserer("placements", { ...o, dossier_id: dossierId }); }
  toucher(dossierId); audit(u, "placement.enregistre", "placement", placementId, { dossier: dossierId, ...o }); return placementId;
}
function supprimerPlacement(u, dossierId, id) { verifierModifiable(dossierBrut(dossierId), "technique"); db.run("DELETE FROM placements WHERE id=? AND dossier_id=?", id, dossierId); toucher(dossierId); audit(u, "placement.supprime", "placement", id, { dossier: dossierId }); }
function enregistrerReversement(u, dossierId, body) { const o = champs(body, { compagnie_id: T.int, montant: T.int, date: T.date, reference: T.txt }); if (!o.compagnie_id || !o.montant || !o.reference) throw new Erreur(400, "Compagnie, montant et référence requis."); const id = inserer("reversements", { ...o, dossier_id: dossierId, cree_par: u.id }); audit(u, "reversement.enregistre", "dossier", dossierId, o); return id; }

/* ---------- Signatures, paiement, conformité ---------- */
function enregistrerSignature(u, dossierId, body) {
  const d = dossierBrut(dossierId); if (d.verrouille) throw new Erreur(409, "Police verrouillée.");
  if (!["projet_police", "attente_signature"].includes(d.statut)) throw new Erreur(409, "Les signatures s'enregistrent au stade du projet de police ou de l'attente de signature.");
  const s = champs(body, { partie: T.enum(["souscripteur", "compagnie", "courtier"]), compagnie_id: T.int, signataire: T.txt, qualite: T.txt, date: T.date, reference_document: T.txt });
  if (!s.partie || !s.signataire || !s.date || !s.reference_document) throw new Erreur(400, "Partie, signataire, date et référence de l'exemplaire signé requis.");
  s.pouvoir_verifie = false;
  if (s.partie === "compagnie") {
    const c = compagnie(s.compagnie_id); const hab = c.signataires.find(x => x.habilite && x.nom.trim().toLowerCase() === s.signataire.trim().toLowerCase());
    s.pouvoir_verifie = !!hab; s.pouvoir_reference = hab ? hab.justificatif : null; s.compagnie = c.raison_sociale;
    if (Array.isArray(body.pour_compte_de) && body.pour_compte_de.length) { s.pour_compte_de = body.pour_compte_de.map(Number); s.mandat_verifie = !!(body.mandat_reference && s.pouvoir_verifie); s.mandat_reference = body.mandat_reference || null; }
  }
  if (s.partie === "courtier") s.mention = "Signature du courtier en qualité d'intermédiaire : n'engage pas l'assureur.";
  s.enregistre_par = u.login; s.enregistre_le = now();
  const sig = d.signatures.filter(x => !(x.partie === s.partie && (x.compagnie_id || null) === (s.compagnie_id || null))); sig.push(s);
  db.run("UPDATE dossiers SET signatures=?, maj_le=CURRENT_TIMESTAMP WHERE id=?", JSON.stringify(sig), dossierId); audit(u, "signature.enregistree", "dossier", dossierId, s); return s;
}
function enregistrerPaiement(u, dossierId, body) {
  const d = dossierBrut(dossierId); if (d.verrouille) throw new Erreur(409, "Police verrouillée.");
  const p = champs(body, { mode: T.enum(["paiement", "derogation"]), montant: T.int, date: T.date, reference: T.txt, justification: T.txt, formalites_ok: T.bool });
  const formalites = p.formalites_ok; delete p.formalites_ok;
  if (p.mode === "derogation" && !["administrateur", "validateur"].includes(u.role)) throw new Erreur(403, "Une dérogation au paiement préalable doit être enregistrée par un validateur.");
  db.run("UPDATE dossiers SET paiement=?, formalites_ok=COALESCE(?, formalites_ok), maj_le=CURRENT_TIMESTAMP WHERE id=?", JSON.stringify({ ...p, enregistre_par: u.login, enregistre_le: now() }), formalites ?? null, dossierId);
  audit(u, "paiement.enregistre", "dossier", dossierId, { ...p, formalites_ok: formalites });
}
function enregistrerConformite(u, dossierId, controleId, { statut, commentaire }) {
  const d = dossierBrut(dossierId); if (d.verrouille) throw new Erreur(409, "Police verrouillée.");
  if (!["a_verifier", "conforme", "non_conforme", "non_applicable"].includes(statut)) throw new Erreur(400, "Statut invalide.");
  if (["conforme", "non_applicable"].includes(statut) && !commentaire) throw new Erreur(400, "Indiquez la pièce ou la vérification qui justifie ce statut.");
  db.run("INSERT INTO dossier_conformite(dossier_id, controle_id, statut, commentaire, utilisateur_id, le) VALUES (?,?,?,?,?,?) ON CONFLICT(dossier_id, controle_id) DO UPDATE SET statut=excluded.statut, commentaire=excluded.commentaire, utilisateur_id=excluded.utilisateur_id, le=excluded.le", dossierId, controleId, statut, commentaire || null, u.id, now());
  audit(u, "conformite.enregistree", "dossier", dossierId, { controleId, statut, commentaire });
}

/* ---------- Workflow ---------- */
function changerStatut(u, id, vers, { commentaire, motif } = {}, genererPoliceDefinitive) {
  const dc = dossier(id, u); const d = dossierBrut(id);
  const bloc = WF.controles({ dossier: d, sites: dc.sites, garanties: dc.garanties, coass: dc.coassurance, calcul: dc.calcul, documents: dc.documents, signatures: d.signatures, paiement: d.paiement, conformite: dc.conformite, clausesNonValidees: dc.clauses.filter(c => !c.validee).map(c => c.code), today: today(), role: u.role, motif }, vers);
  if (bloc.length) throw new Erreur(409, "Transition refusée.", bloc);
  db.tx(() => {
    db.run("UPDATE dossiers SET statut=?, verrouille=?, motif_fin=COALESCE(?, motif_fin), maj_le=CURRENT_TIMESTAMP WHERE id=?", vers, WF.VERROUILLES.has(vers) ? 1 : 0, motif || null, id);
    db.run("INSERT INTO historique(dossier_id, de, vers, utilisateur_id, utilisateur, commentaire) VALUES (?,?,?,?,?,?)", id, d.statut, vers, u.id, u.login, commentaire || motif || null);
  });
  audit(u, "workflow.transition", "dossier", id, { de: d.statut, vers, commentaire, motif });
  if (vers === "en_vigueur" && genererPoliceDefinitive) genererPoliceDefinitive(id);
  return dossier(id, u);
}

/* ---------- Avenants et renouvellements : reprise automatique des données du contrat précédent ---------- */
function copierDossier(u, srcId, nature, surcharges) {
  const s = dossierBrut(srcId);
  return db.tx(() => {
    const o = { nature, parent_id: srcId, client_id: s.client_id, branche: s.branche, objet: s.objet, date_effet: s.date_effet, date_echeance: s.date_echeance, tacite_reconduction: s.tacite_reconduction, preavis_resiliation_jours: s.preavis_resiliation_jours, mode: s.mode, quittance: s.quittance, pe: JSON.stringify(s.pe), parametres: JSON.stringify(s.parametres), conditions_particulieres: s.conditions_particulieres, obligations_assure: s.obligations_assure, sinistres_modalites: s.sinistres_modalites, fictif: s.fictif, statut: "brouillon", cree_par: u.id, ...surcharges };
    const id = inserer("dossiers", o); const map = {};
    for (const site of db.all("SELECT * FROM sites WHERE dossier_id=?", srcId)) {
      const { id: sid, dossier_id, ...rest } = site; const nsid = inserer("sites", { ...rest, dossier_id: id }); map[sid] = nsid;
      for (const b of db.all("SELECT * FROM biens WHERE site_id=?", sid)) { const { id: _b, site_id, ...rb } = b; inserer("biens", { ...rb, site_id: nsid }); }
    }
    for (const g of db.all("SELECT * FROM dossier_garanties WHERE dossier_id=?", srcId)) {
      const { id: _g, dossier_id, ...rg } = g; const ts = J(g.taux_sites, {}); const nts = {};
      for (const [k, v] of Object.entries(ts)) nts[map[k] || k] = v;
      inserer("dossier_garanties", { ...rg, taux_sites: JSON.stringify(nts), dossier_id: id });
    }
    for (const sec of db.all("SELECT * FROM sections WHERE dossier_id=?", srcId)) { const { id: _s, dossier_id, ...rs } = sec; if (rs.type === "site" && map[rs.ref]) rs.ref = String(map[rs.ref]); inserer("sections", { ...rs, dossier_id: id }); }
    for (const p of db.all("SELECT * FROM placements WHERE dossier_id=? AND statut='accepte'", srcId))
      inserer("placements", { dossier_id: id, section: p.section, compagnie_id: p.compagnie_id, role: p.role, part_proposee: p.part_acceptee, statut: "en_attente", commission_pct: p.commission_pct, frais_aperition_pct: p.frais_aperition_pct, commentaire: `Reprise de ${s.numero} — nouvel accord écrit requis` });
    db.run("INSERT INTO historique(dossier_id, de, vers, utilisateur_id, utilisateur, commentaire) VALUES (?,?,?,?,?,?)", id, null, "brouillon", u.id, u.login, `${nature === "avenant" ? "Avenant" : "Renouvellement"} créé à partir de ${s.numero}`);
    return id;
  });
}
function creerAvenant(u, srcId, { motif, date_effet }) {
  const s = dossierBrut(srcId); if (s.statut !== "en_vigueur") throw new Erreur(409, "Un avenant ne peut être établi que sur un contrat en vigueur.");
  if (!motif) throw new Erreur(400, "Motif de l'avenant obligatoire."); T.date(date_effet);
  if (!date_effet || date_effet < s.date_effet || date_effet > s.date_echeance) throw new Erreur(400, "La date d'effet de l'avenant doit être comprise dans la période du contrat.");
  const base = s.numero.replace(/-AV\d+$/, ""); const n = db.one("SELECT COUNT(*) n FROM dossiers WHERE numero LIKE ?", base + "-AV%").n + 1;
  const id = copierDossier(u, srcId, "avenant", { numero: `${base}-AV${n}`, avenant_motif: motif, avenant_effet: date_effet });
  audit(u, "avenant.cree", "dossier", id, { parent: srcId, motif, date_effet }); return id;
}
function renouveler(u, srcId) {
  const s = dossierBrut(srcId); if (!["en_vigueur", "expire"].includes(s.statut)) throw new Erreur(409, "Seul un contrat en vigueur ou expiré peut être renouvelé.");
  const plus1 = x => { if (!x) return null; const d = new Date(x + "T00:00:00Z"); d.setUTCFullYear(d.getUTCFullYear() + 1); return d.toISOString().slice(0, 10); };
  const id = copierDossier(u, srcId, "renouvellement", { numero: prochainNumero("TPM"), date_effet: plus1(s.date_effet), date_echeance: plus1(s.date_echeance) });
  audit(u, "renouvellement.cree", "dossier", id, { parent: srcId }); return id;
}

/* ---------- Alertes d'échéance (seuils configurables) ---------- */
function alertes() {
  const seuils = (parametre("alertes_echeance").valeur || [90, 60, 30]).map(Number).sort((a, b) => b - a); const max = seuils[0] || 90; const t = Date.parse(today());
  return db.all("SELECT d.id, d.numero, d.date_echeance, c.raison_sociale AS client FROM dossiers d LEFT JOIN clients c ON c.id=d.client_id WHERE d.statut='en_vigueur' AND d.date_echeance IS NOT NULL")
    .map(d => ({ ...d, jours: Math.round((Date.parse(d.date_echeance) - t) / 864e5) })).filter(d => d.jours <= max)
    .map(d => ({ ...d, seuil: seuils.filter(s => d.jours <= s).pop() ?? 0 })).sort((a, b) => a.jours - b.jours);
}

module.exports = { Erreur, audit, today, parametre, setParametre, PARAM_DEFAUT, clients, client, enregistrerClient, importerDepuisCRM, compagnies, compagnie, enregistrerCompagnie,
  garantiesBib, garantieBib, enregistrerGarantie, validerGarantie, importerGaranties, tarifs, enregistrerTarif, tarifApplicable,
  dossier, dossierBrut, dossiersListe, vuePartenaire, accesDossier, creerDossier, modifierDossier, enregistrerSite, supprimerSite, enregistrerBien, supprimerBien,
  enregistrerGarantieDossier, supprimerGarantieDossier, negocierPrime, validerPrime, accepterPrime, enregistrerSection, supprimerSection, enregistrerPlacement, supprimerPlacement, enregistrerReversement,
  enregistrerSignature, enregistrerPaiement, enregistrerConformite, changerStatut, creerAvenant, renouveler, alertes, chefDeFile };
