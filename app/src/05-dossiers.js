/* =====================================================================
   Module 3 — Dossiers d'assurance (analyse des besoins)
   Module 5 (amorce) — Contrat souscrit et conversion en client
   ===================================================================== */
function questionnaires() { return { ...QUESTIONNAIRES_DEFAUT, ...(S.params.questionnaires || {}) }; }

function dossiersTable(ds) {
  return `<div class="table-wrap"><table><thead><tr><th>Dossier</th><th>Entreprise</th><th class="hide-sm">Branches</th><th>Statut</th><th class="r hide-sm">Prime estimée</th><th class="hide-sm">Mis à jour</th></tr></thead><tbody>${ds.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")).map(d => `<tr class="click" data-act="open-dossier" data-id="${esc(d.id)}">
    <td><span class="mono small">${esc(d.numero || d.id)}</span></td><td><div class="cell-title">${esc(d.entrepriseNom || entName(d.entrepriseId))}</div></td>
    <td class="hide-sm">${(d.branches || []).map(b => `<span class="tag">${esc(BRANCHES[b] || b)}</span>`).join(" ")}</td>
    <td><span class="pill ${d.statut === "Contrat souscrit" ? "s-ok" : d.statut === "Classé sans suite" ? "s-bad" : "s-info"}">${esc(d.statut || "Brouillon")}</span></td>
    <td class="r num hide-sm">${fmtFcfa(d.contrat && d.contrat.prime ? d.contrat.prime : d.primeEstimee)}</td><td class="hide-sm small muted">${fmtDate(d.updatedAt)}</td></tr>`).join("")}</tbody></table></div>`;
}
ACTIONS["open-dossier"] = d => go("dossier-" + d.id);

VIEWS.dossiers = function () {
  if (!S.canWrite) return needWriteView("Dossiers d'assurance");
  const ds = [...S.dossiers.values()];
  return `<div class="page-head"><div><div class="eyebrow">Module 3</div><h1>Dossiers d'assurance</h1><p class="sub">Analyse des besoins des prospects intéressés : questionnaires par branche, capitaux, garanties, franchises, contrats existants et sinistralité. Un dossier se crée depuis la fiche de l'entreprise.</p></div>
  <div class="actions"><button type="button" data-act="export-dossiers" data-fmt="xlsx">Exporter (Excel)</button></div></div>
  <div class="panel">${ds.length ? dossiersTable(ds) : emptyState("Aucun dossier", "Ouvrez la fiche d'une entreprise intéressée et cliquez sur « Créer un dossier d'assurance ». Les données publiques et le suivi commercial y sont repris automatiquement.", `<button type="button" onclick="location.hash='prospection'">Voir le pipeline</button>`)}</div>`;
};

ACTIONS["new-dossier"] = d => {
  if (!requireWrite()) return;
  const e = S.entreprises.get(d.id); const pr = prospectOf(d.id) || {};
  const st = pr.statut || "a_contacter";
  openModal("Créer un dossier d'assurance", `${!ST_INTERESSES.has(st) ? `<div class="banner warn small"><div>Le statut actuel est « ${esc(STATUT[st].l)} ». Un dossier est normalement ouvert lorsque le prospect est intéressé.</div></div>` : ""}
    <p>Les informations de <b>${esc(e.raisonSociale)}</b> (identification, coordonnées, RCCM, IFU, effectif, chiffre d'affaires, assureur actuel) seront reprises dans le dossier.</p>
    <fieldset><legend>Branches d'assurance concernées</legend><div class="grid g2">${Object.entries(BRANCHES).map(([k, l]) => `<label class="check"><input type="checkbox" name="branches" data-multi="1" value="${k}"> ${esc(l)}</label>`).join("")}</div></fieldset>
    <label class="check"><input type="checkbox" id="nd-statut" ${["interesse", "rdv_fixe", "a_contacter", "contacte", "a_recontacter"].includes(st) ? "checked" : ""}> Passer le prospect au statut « Analyse des besoins »</label>`,
    `<button type="button" data-close>Annuler</button><button type="button" class="primary" id="nd-ok">Créer le dossier</button>`);
  $("#nd-ok").onclick = async () => {
    const branches = $$("input[name=branches]:checked").map(x => x.value);
    if (!branches.length) { toast("Sélectionnez au moins une branche d'assurance.", true); return; }
    const id = uid("d"); const n = S.dossiers.size + 1;
    const snap = {}; ["raisonSociale", "activite", "secteur", "adresse", "quartier", "ville", "telephone", "email", "siteWeb", "responsable", "rccm", "ifu", "effectif", "chiffreAffaires", "lat", "lon"].forEach(k => { if (e[k] != null && e[k] !== "") snap[k] = e[k]; });
    const body = { numero: `DOS-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`, entrepriseId: d.id, entrepriseNom: e.raisonSociale, entreprise: snap, interlocuteur: pr.interlocuteur || e.responsable || "", contactDirect: pr.contactDirect || "", branches, reponses: {}, capitaux: [], garanties: "", franchises: "", contratsExistants: pr.assureurActuel ? [{ assureur: pr.assureurActuel, branche: "", police: "", echeance: "", prime: null }] : [], sinistres: [], documents: [], statut: "Brouillon", primeEstimee: pr.potentiel ?? null, tauxCommission: S.params.tauxCommissionDefaut, contrat: null, commercial: pr.commercial || S.me.id };
    if (!await saveDoc("dossiers", id, body, "dossier créé", e.raisonSociale)) return;
    if ($("#nd-statut").checked) { const p2 = { ...(pr.statut ? pr : { statut: "a_contacter" }) }; delete p2.id; p2.statut = "analyse"; p2.statutDepuis = nowIso(); p2.commercial = p2.commercial || S.me.id; p2.entrepriseNom = e.raisonSociale; await saveDoc("prospects", d.id, p2, "suivi commercial", e.raisonSociale); }
    closeModal(); toast("Dossier créé."); go("dossier-" + id);
  };
};

/* Lignes répétables (capitaux, contrats, sinistres, documents) */
const REPEAT = {
  capitaux: { l: "Capitaux à assurer", add: "Ajouter un capital", cols: [["libelle", "Bien ou risque", "text"], ["branche", "Branche", "branche"], ["montant", "Montant (FCFA)", "num"]] },
  contratsExistants: { l: "Contrats existants", add: "Ajouter un contrat", cols: [["assureur", "Assureur", "text"], ["branche", "Branche", "branche"], ["police", "N° de police", "text"], ["echeance", "Échéance", "date"], ["prime", "Prime annuelle (FCFA)", "num"]] },
  sinistres: { l: "Sinistres antérieurs (5 dernières années)", add: "Ajouter un sinistre", cols: [["date", "Date", "date"], ["branche", "Branche", "branche"], ["nature", "Nature et circonstances", "text"], ["montant", "Montant (FCFA)", "num"], ["statut", "Statut", "text"]] },
  documents: { l: "Documents et pièces jointes (références)", add: "Ajouter un document", cols: [["nom", "Intitulé", "text"], ["type", "Type", "doctype"], ["reference", "Emplacement / référence", "text"], ["date", "Reçu le", "date"]] },
};
const DOC_TYPES = ["Contrat existant", "Conditions particulières", "Relevé de sinistralité", "Inventaire / liste de biens", "Carte grise", "Plan / photos du site", "Statuts / RCCM", "Autre"];
function repeatField(key, rows) {
  const def = REPEAT[key];
  const cell = (c, r, i) => { const [k, , t] = c; const v = r[k] ?? ""; const nm = `${key}.${i}.${k}`; const idA = `rp-${key}-${i}-${k}`;
    if (t === "branche") return `<select name="${nm}" id="${idA}">${opt("", "—", v)}${Object.entries(BRANCHES).map(([bk, bl]) => opt(bk, bl, v)).join("")}</select>`;
    if (t === "doctype") return `<select name="${nm}" id="${idA}">${opt("", "—", v)}${DOC_TYPES.map(x => opt(x, x, v)).join("")}</select>`;
    return `<input name="${nm}" id="${idA}" ${t === "date" ? 'type="date"' : t === "num" ? 'inputmode="numeric"' : ""} value="${esc(v)}">`; };
  return `<fieldset><legend>${esc(def.l)}</legend><div class="table-wrap"><table><thead><tr>${def.cols.map(c => `<th>${esc(c[1])}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>${def.cols.map(c => `<td style="min-width:${c[2] === "text" ? 180 : 130}px">${cell(c, r, i)}</td>`).join("")}<td><button type="button" class="sm ghost" data-act="rp-del" data-k="${key}" data-i="${i}" aria-label="Retirer la ligne">✕</button></td></tr>`).join("") || `<tr><td colspan="${def.cols.length + 1}" class="muted small">Aucune ligne.</td></tr>`}</tbody></table></div><button type="button" class="sm" style="margin-top:8px" data-act="rp-add" data-k="${key}">${esc(def.add)}</button></fieldset>`;
}

let DRAFT = null; // copie de travail du dossier ouvert
VIEWS.dossier = function (id) {
  if (!S.canWrite) return needWriteView("Dossier d'assurance");
  const d = S.dossiers.get(id);
  if (!d) return S.loaded.dossiers ? emptyState("Dossier introuvable", "Ce dossier n'existe pas ou a été supprimé.") : `<div class="loading">Chargement…</div>`;
  if (!DRAFT || DRAFT.id !== id) DRAFT = JSON.parse(JSON.stringify(d));
  const x = DRAFT; const e = x.entreprise || {}; const Q = questionnaires(); const c = x.contrat || {};
  const sum = (x.capitaux || []).reduce((s, r) => s + (toNum(r.montant) || 0), 0);
  return `<div class="page-head"><div><div class="eyebrow"><a href="#dossiers">Dossiers</a> / <span class="mono">${esc(x.numero)}</span></div><h1>${esc(x.entrepriseNom)}</h1><p class="sub">Dossier d'analyse des besoins · ${(x.branches || []).map(b => esc(BRANCHES[b])).join(", ")}</p></div>
  <div class="actions"><a class="btn" href="#fiche-${esc(x.entrepriseId)}">Fiche entreprise</a><button type="button" data-act="pdf-dossier" data-id="${esc(id)}">Synthèse PDF</button><button type="button" class="primary" data-act="save-dossier" data-id="${esc(id)}">Enregistrer le dossier</button></div></div>
  <form id="dos-form" class="stack" novalidate>
  <div class="grid g2">
    <div class="panel"><div class="panel-h"><h3>Entreprise (repris de la fiche)</h3><span class="tag">Public</span></div><div class="panel-b"><dl class="kv" style="grid-template-columns:130px minmax(0,1fr)">
      ${[["Raison sociale", e.raisonSociale], ["Activité", e.activite], ["Secteur", e.secteur], ["Adresse", [e.adresse, e.quartier, e.ville].filter(Boolean).join(", ")], ["RCCM / IFU", [e.rccm, e.ifu].filter(Boolean).join(" · ")], ["Effectif", e.effectif != null ? fmtNum(e.effectif) : ""], ["Chiffre d'affaires", e.chiffreAffaires != null ? fmtFcfa(e.chiffreAffaires) : ""]].map(([l, v]) => `<dt>${esc(l)}</dt><dd>${v ? esc(v) : '<span class="muted">—</span>'}</dd>`).join("")}
    </dl></div></div>
    <div class="panel"><div class="panel-h"><h3>Suivi du dossier</h3><span class="tag conf">Confidentiel</span></div><div class="panel-b grid g2">
      <label>Statut<select name="statut" id="dx-statut">${DOSSIER_STATUTS.map(s => opt(s, s, x.statut)).join("")}</select></label>
      <label>Interlocuteur<input name="interlocuteur" id="dx-inter" value="${esc(x.interlocuteur || "")}"></label>
      <label>Prime annuelle estimée (FCFA)<input name="primeEstimee" id="dx-prime" inputmode="numeric" value="${esc(x.primeEstimee ?? "")}"></label>
      <label>Taux de commission prévu (%)<input name="tauxCommission" id="dx-taux" inputmode="decimal" value="${esc(x.tauxCommission ?? "")}"></label>
      <fieldset class="span-all" style="padding:8px 12px"><legend>Branches</legend><div class="grid g2">${Object.entries(BRANCHES).map(([k, l]) => `<label class="check"><input type="checkbox" name="branches" data-multi="1" value="${k}" ${(x.branches || []).includes(k) ? "checked" : ""} data-act="dx-branches"> ${esc(l)}</label>`).join("")}</div></fieldset>
    </div></div>
  </div>
  ${(x.branches || []).map(b => `<fieldset><legend>Questionnaire — ${esc(BRANCHES[b])}</legend><div class="grid g2">${(Q[b] || []).map((q, i) => `<label>${esc(q)}<input name="rep.${b}.${i}" id="q-${b}-${i}" value="${esc(((x.reponses || {})[b] || {})[q] ?? "")}"></label>`).join("")}</div></fieldset>`).join("")}
  ${repeatField("capitaux", x.capitaux || [])}
  <div class="panel"><div class="panel-b"><b>Total des capitaux déclarés :</b> <span class="num">${fmtFcfa(sum)}</span></div></div>
  <div class="grid g2"><label>Garanties souhaitées<textarea name="garanties" id="dx-gar" rows="4" placeholder="Ex. Incendie, explosion, dégâts des eaux, émeutes et mouvements populaires…">${esc(x.garanties || "")}</textarea></label>
  <label>Franchises acceptables<textarea name="franchises" id="dx-fr" rows="4" placeholder="Ex. 10 % du sinistre, minimum 250 000 FCFA">${esc(x.franchises || "")}</textarea></label></div>
  ${repeatField("contratsExistants", x.contratsExistants || [])}
  ${repeatField("sinistres", x.sinistres || [])}
  ${repeatField("documents", x.documents || [])}
  <p class="muted small">Le dépôt de fichiers n'est pas encore activé : indiquez l'emplacement des pièces (dossier partagé du cabinet, référence courrier). Voir la feuille de route.</p>
  <fieldset><legend>Contrat souscrit (Module 5)</legend>
    <p class="muted small" style="margin-bottom:10px">La saisie d'un numéro de police transforme automatiquement le prospect en client et place le statut à « Contrat conclu ».</p>
    <div class="grid g3">
      <label>Compagnie d'assurance<input name="c.compagnie" id="cx-cie" value="${esc(c.compagnie || "")}"></label>
      <label>Numéro de police<input name="c.police" id="cx-pol" class="mono" value="${esc(c.police || "")}"></label>
      <label>Statut du paiement<select name="c.paiement" id="cx-pai">${PAIEMENT_STATUTS.map(s => opt(s, s, c.paiement || "En attente")).join("")}</select></label>
      <label>Date d'effet<input type="date" name="c.effet" id="cx-eff" value="${esc(c.effet || "")}"></label>
      <label>Date d'échéance<input type="date" name="c.echeance" id="cx-ech" value="${esc(c.echeance || "")}"></label>
      <label>Prime annuelle (FCFA)<input name="c.prime" id="cx-prime" inputmode="numeric" value="${esc(c.prime ?? "")}"></label>
      <label>Commission du courtier (FCFA)<input name="c.commission" id="cx-com" inputmode="numeric" value="${esc(c.commission ?? "")}"></label>
      <label class="span2">Garanties souscrites<input name="c.garanties" id="cx-gar" value="${esc(c.garanties || "")}"></label>
    </div></fieldset>
  </form>`;
};
function readDossierForm() {
  const f = $("#dos-form"); if (!f || !DRAFT) return DRAFT;
  const x = DRAFT; const Q = questionnaires();
  x.statut = $("#dx-statut").value; x.interlocuteur = $("#dx-inter").value.trim(); x.primeEstimee = toNum($("#dx-prime").value); x.tauxCommission = toNum($("#dx-taux").value);
  x.branches = $$("input[name=branches]:checked", f).map(i => i.value);
  x.garanties = $("#dx-gar").value; x.franchises = $("#dx-fr").value;
  x.reponses = x.reponses || {};
  $$("[name^='rep.']", f).forEach(el => { const [, b, i] = el.name.split("."); const q = (Q[b] || [])[i]; if (!q) return; (x.reponses[b] ||= {})[q] = el.value.trim(); });
  for (const key of Object.keys(REPEAT)) {
    const rows = x[key] || [];
    $$(`[name^='${key}.']`, f).forEach(el => { const [, i, k] = el.name.split("."); const t = REPEAT[key].cols.find(c => c[0] === k)[2]; rows[i] = rows[i] || {}; rows[i][k] = t === "num" ? toNum(el.value) : el.value.trim(); });
    x[key] = rows;
  }
  const c = {}; $$("[name^='c.']", f).forEach(el => { const k = el.name.slice(2); c[k] = ["prime", "commission"].includes(k) ? toNum(el.value) : el.value.trim(); });
  x.contrat = Object.values(c).some(v => v != null && v !== "" && v !== "En attente") ? c : null;
  return x;
}
ACTIONS["rp-add"] = d => { readDossierForm(); (DRAFT[d.k] ||= []).push({}); render(true); };
ACTIONS["rp-del"] = d => { readDossierForm(); DRAFT[d.k].splice(Number(d.i), 1); render(true); };
document.addEventListener("change", e => { if (e.target.matches("[data-act='dx-branches']")) { readDossierForm(); render(true); } });
ACTIONS["dx-branches"] = () => {}; // géré par l'événement change
ACTIONS["save-dossier"] = async d => {
  const x = readDossierForm(); if (!x) return;
  if (!x.branches.length) { toast("Le dossier doit comporter au moins une branche.", true); return; }
  const c = x.contrat;
  if (c && c.police && (!c.compagnie || !c.effet || !c.echeance)) { toast("Pour enregistrer le contrat, indiquez la compagnie, la date d'effet et la date d'échéance.", true); return; }
  if (c && c.effet && c.echeance && c.echeance <= c.effet) { toast("La date d'échéance doit être postérieure à la date d'effet.", true); return; }
  const wasContract = !!(S.dossiers.get(d.id)?.contrat?.police);
  if (c && c.police) x.statut = "Contrat souscrit";
  const body = { ...x }; delete body.id;
  if (!await saveDoc("dossiers", d.id, body, "dossier modifié", x.entrepriseNom)) return;
  if (c && c.police && !wasContract) {
    const p2 = { ...(prospectOf(x.entrepriseId) || { statut: "a_contacter" }) }; delete p2.id;
    Object.assign(p2, { statut: "conclu", statutDepuis: nowIso(), client: true, clientDepuis: nowIso(), commercial: p2.commercial || S.me.id, prochaineRelance: null, entrepriseNom: x.entrepriseNom });
    await saveDoc("prospects", x.entrepriseId, p2, "conversion en client", x.entrepriseNom);
    toast("Contrat enregistré : l'entreprise est désormais cliente.");
  } else toast("Dossier enregistré.");
  DRAFT = null; render(true);
};
