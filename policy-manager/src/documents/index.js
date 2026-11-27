/* Génération, versionnement et conservation des documents. */
const crypto = require("crypto");
const db = require("../db"), S = require("../services"), M = require("./modele"), P = require("./pdf"), H = require("./html");
const { peut } = require("../roles");

function modele(u, dossierId, type) {
  const dc = S.dossier(dossierId, u);
  if (!M.TYPES[type]) throw new S.Erreur(400, "Type de document inconnu.");
  if (type === "fiche_interne" && !peut(u.role, "commissions.voir")) throw new S.Erreur(403, "Document interne réservé au cabinet.");
  if (type === "police_definitive" && dc.statut !== "en_vigueur") throw new S.Erreur(409, "La police définitive n'est émise qu'après validation complète du workflow (contrat en vigueur). Un PDF généré ne suffit jamais à mettre un contrat en vigueur.");
  const compagnies = {}; dc.placements.forEach(p => { if (!compagnies[p.compagnie_id]) compagnies[p.compagnie_id] = S.compagnie(p.compagnie_id); });
  const ctx = { courtier: S.parametre("courtier").valeur, modele: S.parametre("modele_police").valeur, compagnies, definitif: type === "police_definitive" || (type === "tableau_coassurance" && dc.statut === "en_vigueur") };
  const m = type === "tableau_coassurance" ? M.documentCoassurance(dc, ctx) : type === "fiche_interne" ? M.ficheInterne(dc, ctx) : M.police(dc, { ...ctx, definitif: type === "police_definitive" });
  if (type === "fiche_interne") m.meta.filigrane = "DOCUMENT INTERNE";
  if (ctx.modele && ctx.modele.pied_de_page) m.meta.pied = `${ctx.courtier.mention} ${ctx.modele.pied_de_page}`;
  return { dc, m };
}
function apercu(u, dossierId, type) { return H.pageApercu(modele(u, dossierId, type).m); }
async function generer(u, dossierId, type, format) {
  if (!["pdf", "doc"].includes(format)) throw new S.Erreur(400, "Format : pdf ou doc.");
  const { dc, m } = modele(u, dossierId, type);
  const contenu = format === "pdf" ? await P.rendre(m) : H.word(m);
  const version = (db.one("SELECT MAX(version) v FROM documents WHERE dossier_id=? AND type=? AND format=?", dossierId, type, format).v || 0) + 1;
  const nom = `${dc.numero}_${type}_v${version}.${format}`;
  const id = Number(db.run("INSERT INTO documents(dossier_id, client_id, type, format, version, statut, nom_fichier, mime, contenu, empreinte, destinataire, cree_par) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    dossierId, dc.client_id, type, format, version, m.meta.filigrane ? "projet" : "definitif", nom, format === "pdf" ? "application/pdf" : "application/msword", contenu, crypto.createHash("sha256").update(contenu).digest("hex"), type === "fiche_interne" ? "interne" : "client", u.id).lastInsertRowid);
  S.audit(u, "document.genere", "document", id, { dossier: dossierId, type, format, version });
  return db.one("SELECT id, type, format, version, statut, nom_fichier, cree_le FROM documents WHERE id=?", id);
}
function telecharger(u, id) {
  const d = db.one("SELECT * FROM documents WHERE id=?", id); if (!d) throw new S.Erreur(404, "Document introuvable.");
  if (d.dossier_id) S.accesDossier(u, d.dossier_id);
  if (d.destinataire === "interne" && !peut(u.role, "commissions.voir")) throw new S.Erreur(403, "Document interne.");
  S.audit(u, "document.telecharge", "document", id); return d;
}
module.exports = { apercu, generer, telecharger, modele };
