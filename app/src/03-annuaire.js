/* =====================================================================
   Module 1 — Annuaire des entreprises + carte + fiche
   ===================================================================== */
const PAGE_SIZE = 50;
const mapState = { map: null, layer: null, geo: null };

VIEWS.annuaire = function () {
  const f = S.f; const list = filteredEntreprises(); const total = S.entreprises.size;
  const sources = [...new Set([...S.entreprises.values()].map(e => e.source).filter(Boolean))].sort();
  const villes = [...new Set([...S.entreprises.values()].map(e => e.ville).filter(Boolean))];
  const head = `<div class="page-head"><div><div class="eyebrow">Module 1</div><h1>Annuaire des entreprises</h1><p class="sub">Données publiques des entreprises de Cotonou et Porto-Novo, extensibles à toutes les communes du Bénin. Chaque fiche indique sa source et sa date de vérification.</p></div>
  <div class="actions"><button type="button" data-act="export-annuaire" data-fmt="csv">CSV</button><button type="button" data-act="export-annuaire" data-fmt="xlsx">Excel</button><button type="button" data-act="export-annuaire" data-fmt="pdf">PDF</button><button type="button" onclick="location.hash='import'">Importer</button><button type="button" class="primary" data-act="new-entreprise">Nouvelle entreprise</button></div></div>`;
  const filters = `<div class="filters">
    <label class="q">Rechercher<input id="f-q" type="search" placeholder="Raison sociale, activité, quartier, téléphone, IFU…" value="${esc(f.q)}"></label>
    <label>Ville${villeSelectFilter(villes, f.ville)}</label>
    <label>Secteur<select id="f-secteur">${opt("", "Tous", f.secteur)}${SECTEURS.map(s => opt(s, s, f.secteur)).join("")}</select></label>
    <label>Statut commercial<select id="f-statut" ${S.canWrite ? "" : "disabled"}>${opt("", "Tous", f.statut)}${STATUTS.map(s => opt(s.k, s.l, f.statut)).join("")}</select></label>
    <label>Source<select id="f-source">${opt("", "Toutes", f.source)}${sources.map(s => opt(s, s, f.source)).join("")}</select></label>
    <label>Prospection<select id="f-optout" ${S.canWrite ? "" : "disabled"}>${opt("", "Toutes", f.optout)}${opt("non", "Prospectables", f.optout)}${opt("oui", "Refus de prospection", f.optout)}</select></label>
  </div>`;
  const bar = `<div class="panel-h"><div class="row" style="align-items:center;gap:10px"><span id="ann-count" class="muted num">${annCountText(list.length, total)}</span>${S.canWrite ? `<label class="check"><input type="checkbox" id="f-mine" ${f.mine ? "checked" : ""}> Mes prospects</label>` : ""}${hasFilters() ? `<button type="button" class="ghost sm" data-act="reset-filters">Effacer les filtres</button>` : ""}</div>
    <div class="seg" role="group" aria-label="Affichage"><button type="button" data-act="ann-mode" data-m="liste" aria-pressed="${S.annuaireMode === "liste"}">Liste</button><button type="button" data-act="ann-mode" data-m="carte" aria-pressed="${S.annuaireMode === "carte"}">Carte</button></div></div>`;
  let body;
  if (!S.loaded.entreprises && !total) body = `<div class="loading">Chargement de l'annuaire…</div>`;
  else if (!total) body = emptyState("L'annuaire est vide", "Aucune entreprise n'est encore enregistrée. Importez un export OpenStreetMap / Overture (GeoJSON), un fichier Excel ou CSV issu d'un annuaire professionnel, ou créez une fiche à partir d'informations vérifiées.", `<div class="actions"><button type="button" class="primary" onclick="location.hash='import'">Importer des données</button><button type="button" data-act="new-entreprise">Créer une fiche</button></div>`);
  else if (S.annuaireMode === "carte") body = `<div id="map" role="region" aria-label="Carte des entreprises"></div><div class="map-legend">${STATUTS.map(s => `<span><span class="dot" style="background:${s.c}"></span>${esc(s.l)}</span>`).join("")}<span class="right">Fond : frontières Natural Earth (domaine public). Positions : coordonnées GPS des fiches.</span></div>`;
  else body = tableEntreprises(list);
  return head + `<div class="panel">${filters}${bar}${body}</div>`;
};
VIEWS.annuaire.after = function () {
  const set = (k, v) => { S.f[k] = v; S.page = 0; ls("filtres", S.f); scheduleRender(); };
  const q = $("#f-q"); if (q) q.addEventListener("input", debounce(() => set("q", q.value), 180));
  ["ville", "secteur", "statut", "source", "optout"].forEach(k => { const el = $("#f-" + k); if (el) el.addEventListener("change", () => set(k, el.value)); });
  const m = $("#f-mine"); if (m) m.addEventListener("change", () => set("mine", m.checked));
  if (S.annuaireMode === "carte" && $("#map")) initMap(); else destroyMap();
};
function villeSelectFilter(villes, cur) {
  const others = villes.filter(v => !VILLES_PRIORITAIRES.includes(v)).sort((a, b) => a.localeCompare(b, "fr"));
  return `<select id="f-ville">${opt("", "Toutes", cur)}${VILLES_PRIORITAIRES.map(v => opt(v, v, cur)).join("")}${others.map(v => opt(v, v, cur)).join("")}</select>`;
}
const hasFilters = () => S.f.q || S.f.ville || S.f.secteur || S.f.statut || S.f.source || S.f.mine || S.f.optout;
const annCountText = (n, t) => `${fmtNum(n)} entreprise${n > 1 ? "s" : ""}${n !== t ? ` sur ${fmtNum(t)}` : ""}`;
function updateAnnuaireCounts() { const el = $("#ann-count"); if (el) el.textContent = annCountText(filteredEntreprises().length, S.entreprises.size); }
ACTIONS["reset-filters"] = () => { S.f = { q: "", ville: "", secteur: "", statut: "", source: "", mine: false, optout: "" }; ls("filtres", S.f); render(true); };
ACTIONS["ann-mode"] = d => { S.annuaireMode = d.m; render(true); };
ACTIONS["page"] = d => { S.page = Number(d.p); render(true); $("#main").scrollIntoView(); };

function tableEntreprises(list) {
  if (!list.length) return emptyState("Aucun résultat", "Aucune entreprise ne correspond à ces critères. Modifiez la recherche ou effacez les filtres.");
  const pages = Math.ceil(list.length / PAGE_SIZE); const p = Math.min(S.page, pages - 1);
  const rows = list.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE).map(e => `<tr class="click" data-act="open-fiche" data-id="${esc(e.id)}">
    <td><div class="cell-title">${esc(e.raisonSociale)}</div><div class="cell-sub">${esc(e.activite || "Activité non renseignée")}</div></td>
    <td class="hide-sm">${esc(e.secteur || "—")}</td>
    <td>${esc(e.ville || "—")}<div class="cell-sub">${esc(e.quartier || "")}</div></td>
    <td class="hide-sm num">${esc(e.telephone || "—")}</td>
    <td>${S.canWrite ? pill(statutOf(e.id)) + (isOptOut(e.id) ? ` <span class="tag optout">Opposition</span>` : "") : ""}</td>
    <td class="hide-sm"><span class="cell-sub">${esc(e.source || "—")}<br>${e.dateVerification ? "vérifié le " + fmtDate(e.dateVerification) : "non vérifié"}</span></td></tr>`).join("");
  const pager = pages > 1 ? `<div class="panel-h" style="border-top:1px solid var(--line);border-bottom:0"><span class="muted small">Page ${p + 1} sur ${pages}</span><div class="actions"><button type="button" class="sm" data-act="page" data-p="${p - 1}" ${p === 0 ? "disabled" : ""}>Précédente</button><button type="button" class="sm" data-act="page" data-p="${p + 1}" ${p >= pages - 1 ? "disabled" : ""}>Suivante</button></div></div>` : "";
  return `<div class="table-wrap"><table><thead><tr><th>Entreprise</th><th class="hide-sm">Secteur</th><th>Localisation</th><th class="hide-sm">Téléphone</th><th>${S.canWrite ? "Statut" : ""}</th><th class="hide-sm">Source</th></tr></thead><tbody>${rows}</tbody></table></div>${pager}`;
}
ACTIONS["open-fiche"] = d => go("fiche-" + d.id);

/* ---------- Carte (Leaflet, sans tuiles externes) ---------- */
async function initMap() {
  if (typeof L === "undefined") { $("#map").innerHTML = emptyState("Carte indisponible", "La bibliothèque cartographique n'a pas pu être chargée."); return; }
  destroyMap();
  const map = L.map("map", { preferCanvas: true, zoomControl: true, attributionControl: true }).setView([6.43, 2.52], 11);
  map.attributionControl.setPrefix(false); map.attributionControl.addAttribution("Frontières © Natural Earth");
  mapState.map = map;
  try {
    if (!mapState.geo) { const r = await fetch("benin-geo.json"); mapState.geo = await r.json(); }
    if (mapState.map !== map) return;
    const css = getComputedStyle(document.documentElement);
    L.geoJSON(mapState.geo, { style: f => ({ color: css.getPropertyValue("--line-strong").trim() || "#999", weight: f.properties.benin ? 1.6 : 0.8, fillColor: f.properties.benin ? css.getPropertyValue("--surface").trim() : css.getPropertyValue("--surface-2").trim(), fillOpacity: 1 }), interactive: false }).addTo(map);
    for (const [v, c] of Object.entries(CENTRES)) L.marker(c, { icon: L.divIcon({ className: "", html: `<span style="font:600 11px var(--f-body);color:var(--fg-3);white-space:nowrap;text-shadow:0 0 3px var(--surface)">${esc(v)}</span>`, iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(map);
  } catch (e) { /* le fond est facultatif */ }
  refreshMap(true);
}
function destroyMap() { if (mapState.map) { mapState.map.remove(); mapState.map = null; mapState.layer = null; } }
function refreshMap(fit) {
  const map = mapState.map; if (!map) return;
  if (mapState.layer) mapState.layer.remove();
  const layer = L.layerGroup(); const pts = [];
  for (const e of filteredEntreprises()) {
    if (e.lat == null || e.lon == null) continue;
    const s = STATUT[S.canWrite ? statutOf(e.id) : "a_contacter"];
    const m = L.circleMarker([e.lat, e.lon], { radius: 6, color: "#ffffff", weight: 1, fillColor: s.c, fillOpacity: .9 });
    const div = document.createElement("div");
    div.innerHTML = `<b></b><div class="muted small"></div><div style="margin-top:6px"><a href="#fiche-${esc(e.id)}">Ouvrir la fiche</a></div>`;
    div.querySelector("b").textContent = e.raisonSociale; div.querySelector(".muted").textContent = [e.activite, e.quartier, e.ville].filter(Boolean).join(" · ");
    m.bindPopup(div); layer.addLayer(m); pts.push([e.lat, e.lon]);
  }
  layer.addTo(map); mapState.layer = layer;
  if (fit && pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 });
}

/* ---------- Fiche entreprise ---------- */
VIEWS.fiche = function (id) {
  const e = S.entreprises.get(id);
  if (!e) return S.loaded.entreprises ? emptyState("Fiche introuvable", "Cette entreprise n'existe pas ou a été supprimée.", `<button type="button" onclick="location.hash='annuaire'">Retour à l'annuaire</button>`) : `<div class="loading">Chargement…</div>`;
  const pr = prospectOf(id) || {}; const st = statutOf(id);
  const tabs = [["infos", "Informations publiques"], ...(S.canWrite ? [["prospection", "Prospection"], ["activites", `Activités (${actsOf(id).length})`], ["dossiers", `Dossiers (${dossiersOf(id).length})`]] : []), ["historique", "Historique"]];
  const tab = tabs.some(t => t[0] === S.ficheTab) ? S.ficheTab : "infos";
  const head = `<div class="page-head"><div><div class="eyebrow"><a href="#annuaire">Annuaire</a> / ${esc(e.ville || "Ville non renseignée")}</div><h1>${esc(e.raisonSociale)}</h1>
    <p class="sub">${esc([e.activite, e.secteur].filter(Boolean).join(" · ") || "Activité non renseignée")}</p>
    <div class="row" style="gap:8px;margin-top:8px">${S.canWrite ? pill(st) : ""}${pr.optOut ? `<span class="tag optout">Refus de prospection depuis le ${fmtDate(pr.optOutDate)}</span>` : ""}${pr.client ? `<span class="tag conf">Client</span>` : ""}${S.canWrite && pr.commercial ? `<span class="tag">Suivi par ${esc(personName(pr.commercial))}</span>` : ""}</div></div>
    <div class="actions">${S.canWrite ? `<button type="button" data-act="new-activite" data-id="${esc(id)}">Enregistrer une activité</button><button type="button" data-act="draft-email" data-id="${esc(id)}" ${pr.optOut ? "disabled title=\"Refus de prospection enregistré\"" : ""}>Proposer un e-mail</button><button type="button" data-act="new-dossier" data-id="${esc(id)}">Dossier d'assurance</button><button type="button" class="primary" data-act="new-site" data-id="${esc(id)}">Ouvrir un dossier client</button>` : ""}</div></div>`;
  const tabBar = `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-act="fiche-tab" data-t="${k}">${esc(l)}</button>`).join("")}</div>`;
  let body = "";
  if (tab === "infos") body = ficheInfos(e);
  if (tab === "prospection") body = ficheProspection(e, pr);
  if (tab === "activites") body = ficheActivites(e);
  if (tab === "dossiers") body = ficheDossiers(e);
  if (tab === "historique") body = ficheHistorique(e);
  return head + tabBar + body;
};
ACTIONS["fiche-tab"] = d => { S.ficheTab = d.t; render(true); };

function ficheInfos(e) {
  const dups = findDupsFor(e, e.id);
  const kv = (l, v, raw) => `<dt>${esc(l)}</dt><dd>${raw ? v : (v ? esc(v) : '<span class="muted">Non renseigné</span>')}</dd>`;
  const site = safeUrl(e.siteWeb);
  return `<div class="cols"><div class="stack">
    ${dups.length ? `<div class="banner warn"><div><b>Doublon possible.</b> ${dups.map(d => `<a href="#fiche-${esc(d.e.id)}">${esc(d.e.raisonSociale)}</a> (${esc(d.reasons.join(", "))})`).join(" ; ")}. Vérifiez puis fusionnez depuis l'écran <a href="#doublons">Doublons</a>.</div></div>` : ""}
    <div class="panel"><div class="panel-h"><h3>Identification</h3>${S.canWrite ? `<div class="actions"><button type="button" class="sm" data-act="edit-entreprise" data-id="${esc(e.id)}">Modifier</button>${S.isAdmin ? `<button type="button" class="sm danger" data-act="del-entreprise" data-id="${esc(e.id)}">Supprimer</button>` : ""}</div>` : ""}</div><div class="panel-b"><dl class="kv">
      ${kv("Raison sociale", e.raisonSociale)}${kv("Activité économique", e.activite)}${kv("Secteur d'activité", e.secteur)}
      ${kv("RCCM", e.rccm ? `<span class="mono">${esc(e.rccm)}</span>` : "", !!e.rccm)}${kv("IFU", e.ifu ? `<span class="mono">${esc(e.ifu)}</span>` : "", !!e.ifu)}
      ${kv("Responsable", e.responsable)}${kv("Nombre de salariés", e.effectif != null ? fmtNum(e.effectif) : "")}${kv("Chiffre d'affaires", e.chiffreAffaires != null ? fmtFcfa(e.chiffreAffaires) : "")}
    </dl></div></div>
    <div class="panel"><div class="panel-h"><h3>Coordonnées</h3></div><div class="panel-b"><dl class="kv">
      ${kv("Adresse", e.adresse)}${kv("Quartier", e.quartier)}${kv("Commune", e.ville ? `${esc(e.ville)}${DEP_OF[e.ville] ? ` <span class="muted">(${esc(DEP_OF[e.ville])})</span>` : ""}` : "", !!e.ville)}
      ${kv("Coordonnées GPS", e.lat != null ? `<span class="mono">${Number(e.lat).toFixed(5)}, ${Number(e.lon).toFixed(5)}</span> · <a href="https://www.openstreetmap.org/?mlat=${Number(e.lat)}&mlon=${Number(e.lon)}#map=18/${Number(e.lat)}/${Number(e.lon)}" target="_blank" rel="noopener">Voir sur OpenStreetMap</a>` : "", e.lat != null)}
      ${kv("Téléphone", e.telephone ? `<span class="num">${esc(e.telephone)}</span>` : "", !!e.telephone)}${kv("E-mail", e.email)}${kv("Site Internet", site ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(e.siteWeb)}</a>` : "", !!site)}
    </dl></div></div></div>
    <div class="stack"><div class="panel"><div class="panel-h"><h3>Provenance</h3></div><div class="panel-b"><dl class="kv" style="grid-template-columns:110px minmax(0,1fr)">
      ${kv("Source", e.source)}${kv("Référence", e.sourceRef ? `<span class="mono small">${esc(e.sourceRef)}</span>` : "", !!e.sourceRef)}${kv("Licence", e.licence)}${kv("Vérifiée le", e.dateVerification ? fmtDate(e.dateVerification) : "")}${kv("Créée le", fmtDateTime(e.createdAt), true)}${kv("Modifiée le", fmtDateTime(e.updatedAt), true)}
    </dl>${S.canWrite ? `<button type="button" class="sm" style="margin-top:12px" data-act="verify-entreprise" data-id="${esc(e.id)}">Marquer comme vérifiée aujourd'hui</button>` : ""}</div></div>
    <div class="banner info small"><div>Ces informations sont <b>publiques</b> (registres, annuaires, cartographie ouverte). Les éléments confidentiels recueillis auprès du prospect sont conservés à part, dans les onglets Prospection et Dossiers.</div></div></div></div>`;
}

function ficheProspection(e, pr) {
  const st = statutOf(e.id);
  return `<div class="cols"><div class="stack"><div class="panel"><div class="panel-h"><h3>Suivi commercial</h3><span class="tag conf">Confidentiel</span></div><div class="panel-b">
    <form id="pr-form" class="grid g2">
      <label>Statut<select name="statut" id="pr-statut">${STATUTS.map(s => opt(s.k, s.l, st)).join("")}</select></label>
      <label>Prochaine relance<input type="date" name="prochaineRelance" id="pr-relance" value="${esc((pr.prochaineRelance || "").slice(0, 10))}"></label>
      <label>Interlocuteur<input name="interlocuteur" id="pr-inter" value="${esc(pr.interlocuteur || "")}" placeholder="Nom et fonction"></label>
      <label>Contact direct<input name="contactDirect" id="pr-contact" value="${esc(pr.contactDirect || "")}" placeholder="Téléphone ou e-mail fourni par le prospect"></label>
      <label>Assureur actuel<input name="assureurActuel" id="pr-assureur" value="${esc(pr.assureurActuel || "")}"></label>
      <label>Potentiel estimé (prime annuelle, FCFA)<input name="potentiel" id="pr-potentiel" inputmode="numeric" value="${esc(pr.potentiel ?? "")}"></label>
      <label class="span-all">Notes<textarea name="notes" id="pr-notes" rows="3">${esc(pr.notes || "")}</textarea></label>
      <div class="span-all actions"><button type="submit" class="primary">Enregistrer le suivi</button>${pr.commercial !== S.me.id && S.me.id ? `<button type="button" data-act="assign-me" data-id="${esc(e.id)}">M'attribuer ce prospect</button>` : ""}<span class="muted small">Commercial : ${esc(personName(pr.commercial))}</span></div>
    </form></div></div>
    <div class="panel"><div class="panel-h"><h3>Opposition à la prospection</h3></div><div class="panel-b stack">
      ${pr.optOut ? `<div class="banner bad"><div><b>Refus enregistré le ${fmtDate(pr.optOutDate)}.</b> ${esc(pr.optOutMotif || "")} Aucune sollicitation commerciale ne doit être adressée à cette entreprise.</div></div><div><button type="button" data-act="optout-off" data-id="${esc(e.id)}">Lever l'opposition (sur demande écrite du prospect)</button></div>`
      : `<p class="muted small">Si l'entreprise refuse d'être sollicitée, enregistrez son opposition : les relances, propositions d'e-mail et exports de prospection l'excluront.</p><div><button type="button" class="danger" data-act="optout-on" data-id="${esc(e.id)}">Enregistrer un refus de prospection</button></div>`}
    </div></div></div>
    <div class="stack"><div class="panel"><div class="panel-h"><h3>Dernières activités</h3></div><div class="panel-b">${timeline(actsOf(e.id).slice(0, 5)) || '<p class="muted small">Aucune activité enregistrée.</p>'}</div></div></div></div>`;
}
VIEWS.fiche.after = function (id) {
  const f = $("#pr-form"); if (!f) return;
  f.addEventListener("submit", async ev => {
    ev.preventDefault(); S.formDirty = false; const d = formData(f); const pr = prospectOf(id) || {};
    if (pr.optOut && !["non_interesse", "deja_assure", "a_contacter"].includes(d.statut) && d.statut !== pr.statut) { toast("Refus de prospection enregistré : ce statut n'est pas autorisé.", true); return; }
    const next = { ...pr, statut: d.statut, prochaineRelance: d.prochaineRelance || null, interlocuteur: d.interlocuteur, contactDirect: d.contactDirect, assureurActuel: d.assureurActuel, potentiel: toNum(d.potentiel), notes: d.notes, commercial: pr.commercial || S.me.id, entrepriseNom: entName(id) };
    delete next.id;
    if (d.statut !== (pr.statut || "a_contacter")) next.statutDepuis = nowIso();
    if (d.statut === "conclu") next.client = true;
    if (await saveDoc("prospects", id, next, "suivi commercial", entName(id))) toast("Suivi enregistré.");
  });
};
ACTIONS["assign-me"] = async d => { const pr = { ...(prospectOf(d.id) || { statut: "a_contacter" }) }; delete pr.id; pr.commercial = S.me.id; pr.entrepriseNom = entName(d.id); if (await saveDoc("prospects", d.id, pr, "attribution", entName(d.id))) toast("Prospect attribué."); };
ACTIONS["optout-on"] = d => {
  openModal("Refus de prospection", `<p>L'entreprise <b>${esc(entName(d.id))}</b> ne sera plus sollicitée. Le refus est daté et conservé pour preuve.</p><label>Motif ou canal du refus<input id="oo-motif" placeholder="Ex. refus exprimé par téléphone au standard"></label>`,
    `<button type="button" data-close>Annuler</button><button type="button" class="danger" id="oo-ok">Enregistrer le refus</button>`, "narrow");
  $("#oo-ok").onclick = async () => { const pr = { ...(prospectOf(d.id) || { statut: "a_contacter" }) }; delete pr.id; Object.assign(pr, { optOut: true, optOutDate: nowIso(), optOutMotif: $("#oo-motif").value.trim(), optOutPar: S.me.id, prochaineRelance: null, entrepriseNom: entName(d.id) }); if (["a_contacter", "contacte", "a_recontacter", "interesse", "rdv_fixe"].includes(pr.statut)) pr.statut = "non_interesse"; closeModal(); if (await saveDoc("prospects", d.id, pr, "opposition à la prospection", entName(d.id))) toast("Refus de prospection enregistré."); };
};
ACTIONS["optout-off"] = async d => { if (!await confirmBox("Lever l'opposition", "Confirmez-vous disposer d'une demande explicite du prospect pour reprendre contact ?", "Lever l'opposition", false)) return; const pr = { ...prospectOf(d.id) }; delete pr.id; pr.optOut = false; pr.optOutLeveeLe = nowIso(); if (await saveDoc("prospects", d.id, pr, "levée d'opposition", entName(d.id))) toast("Opposition levée."); };

function timeline(acts) {
  if (!acts.length) return "";
  return `<div class="timeline">${acts.map(a => `<div class="tl"><div class="tl-ico">${esc(ACT_TYPES[a.type]?.i || "?")}</div><div><div class="tl-h"><b>${esc(a.objet || ACT_TYPES[a.type]?.l)}</b><span class="muted small">${fmtDateTime(a.date)}</span></div>
    <div class="small muted">${esc(ACT_TYPES[a.type]?.l || "")}${a.resultat ? " · " + esc(a.resultat) : ""}${a.lieu ? " · " + esc(a.lieu) : ""} · ${esc(personName(a.auteur))}${a.relance ? ` · relance le ${fmtDate(a.relance)}${a.relanceFaite ? " (faite)" : ""}` : ""}</div>
    ${a.contenu ? `<p>${esc(a.contenu)}</p>` : ""}${a.emailStatut ? `<div class="small" style="margin-top:4px"><span class="tag">${esc(a.emailStatut)}</span></div>` : ""}
    <div class="actions" style="margin-top:4px">${a.relance && !a.relanceFaite ? `<button type="button" class="sm ghost" data-act="relance-faite" data-id="${esc(a.id)}">Relance effectuée</button>` : ""}<button type="button" class="sm ghost" data-act="edit-activite" data-id="${esc(a.id)}">Modifier</button></div></div></div>`).join("")}</div>`;
}
function ficheActivites(e) {
  const acts = actsOf(e.id);
  return `<div class="panel"><div class="panel-h"><h3>Journal des échanges</h3><div class="actions"><button type="button" class="primary sm" data-act="new-activite" data-id="${esc(e.id)}">Enregistrer une activité</button></div></div><div class="panel-b">${timeline(acts) || emptyState("Aucune activité", "Enregistrez ici les appels, e-mails, rendez-vous et comptes rendus, avec la prochaine relance.")}</div></div>`;
}
function ficheDossiers(e) {
  const ds = dossiersOf(e.id);
  return `<div class="panel"><div class="panel-h"><h3>Dossiers d'assurance</h3><button type="button" class="primary sm" data-act="new-dossier" data-id="${esc(e.id)}">Créer un dossier</button></div>${ds.length ? dossiersTable(ds) : `<div class="panel-b">${emptyState("Aucun dossier", "Créez un dossier dès que le prospect est intéressé : les informations de la fiche y sont reprises automatiquement.")}</div>`}</div>`;
}
function ficheHistorique(e) {
  const ids = new Set([e.id, ...dossiersOf(e.id).map(d => d.id), ...actsOf(e.id).map(a => a.id)]);
  const rows = S.audit.filter(a => a.cible && ids.has(a.cible.id));
  return `<div class="panel"><div class="panel-h"><h3>Historique des modifications</h3><span class="muted small">300 dernières opérations de l'application</span></div>${auditTable(rows)}</div>`;
}

/* ---------- Formulaire entreprise ---------- */
function entrepriseForm(e = {}) {
  const v = k => esc(e[k] ?? "");
  return `<form id="ent-form" class="stack" novalidate>
  <fieldset><legend>Identification</legend><div class="grid g2">
    <label class="span2">Raison sociale *<input name="raisonSociale" id="ef-rs" required value="${v("raisonSociale")}"></label>
    <label>Activité économique<input name="activite" id="ef-act" value="${v("activite")}" placeholder="Ex. Quincaillerie, Transit, Clinique"></label>
    <label>Secteur d'activité<select name="secteur" id="ef-sect">${opt("", "—", e.secteur)}${SECTEURS.map(s => opt(s, s, e.secteur)).join("")}</select></label>
    <label>RCCM<input name="rccm" id="ef-rccm" class="mono" value="${v("rccm")}" placeholder="RB/COT/24 B 12345"></label>
    <label>IFU (13 chiffres)<input name="ifu" id="ef-ifu" class="mono" inputmode="numeric" value="${v("ifu")}"></label>
    <label>Responsable de l'entreprise<input name="responsable" id="ef-resp" value="${v("responsable")}"></label>
    <label>Nombre de salariés<input name="effectif" id="ef-eff" inputmode="numeric" value="${v("effectif")}"></label>
    <label>Chiffre d'affaires (FCFA)<input name="chiffreAffaires" id="ef-ca" inputmode="numeric" value="${v("chiffreAffaires")}"></label>
  </div></fieldset>
  <fieldset><legend>Localisation et contact</legend><div class="grid g2">
    <label>Commune${villeSelect("ville", e.ville || "Cotonou", "—", "ef-ville")}</label>
    <label>Quartier<input name="quartier" id="ef-quart" list="dl-quartiers" value="${v("quartier")}"></label>
    <label class="span2">Adresse<input name="adresse" id="ef-adr" value="${v("adresse")}" placeholder="Rue, carré, repère"></label>
    <label>Latitude<input name="lat" id="ef-lat" inputmode="decimal" value="${v("lat")}" placeholder="6.36…"></label>
    <label>Longitude<input name="lon" id="ef-lon" inputmode="decimal" value="${v("lon")}" placeholder="2.41…"></label>
    <label>Téléphone professionnel<input name="telephone" id="ef-tel" inputmode="tel" value="${v("telephone")}" placeholder="+229 01 XX XX XX XX"></label>
    <label>E-mail professionnel<input name="email" id="ef-mail" type="email" value="${v("email")}"></label>
    <label class="span2">Site Internet<input name="siteWeb" id="ef-web" value="${v("siteWeb")}"></label>
  </div><datalist id="dl-quartiers">${[...QUARTIERS.Cotonou, ...QUARTIERS["Porto-Novo"]].map(q => `<option value="${esc(q)}">`).join("")}</datalist></fieldset>
  <fieldset><legend>Provenance de l'information</legend><div class="grid g3">
    <label>Source *<input name="source" id="ef-src" list="dl-sources" value="${v("source") || ""}" placeholder="Ex. Annuaire CCI Bénin, site officiel"></label>
    <label>Référence (URL, identifiant)<input name="sourceRef" id="ef-ref" value="${v("sourceRef")}"></label>
    <label>Date de vérification<input type="date" name="dateVerification" id="ef-dv" value="${esc((e.dateVerification || today()).slice(0, 10))}"></label>
  </div><datalist id="dl-sources">${["OpenStreetMap", "Overture Maps", "Registre RCCM (GUFE / APIEx)", "Annuaire professionnel", "Site Internet de l'entreprise", "Contact direct", "Saisie terrain"].map(s => `<option value="${esc(s)}">`).join("")}</datalist></fieldset>
  <div id="ef-dups"></div></form>`;
}
function readEntrepriseForm(f, prev = {}) {
  const d = formData(f);
  const lat = toNum(d.lat), lon = toNum(d.lon);
  const out = { ...prev, raisonSociale: d.raisonSociale, activite: d.activite, secteur: d.secteur, rccm: d.rccm, ifu: d.ifu.replace(/\s/g, ""), responsable: d.responsable, effectif: toNum(d.effectif), chiffreAffaires: toNum(d.chiffreAffaires), ville: d.ville, departement: DEP_OF[d.ville] || "", quartier: d.quartier, adresse: d.adresse, lat, lon, telephone: d.telephone, email: d.email, siteWeb: d.siteWeb, source: d.source, sourceRef: d.sourceRef, dateVerification: d.dateVerification };
  out.nomNorm = norm(out.raisonSociale); delete out.id;
  return out;
}
function validateEntreprise(x) {
  if (!x.raisonSociale) return "La raison sociale est obligatoire.";
  if (!x.source) return "Indiquez la source de l'information : aucune fiche sans provenance.";
  if (!validIfu(x.ifu)) return "L'IFU doit comporter 13 chiffres.";
  if ((x.lat != null) !== (x.lon != null)) return "Renseignez la latitude et la longitude, ou aucune des deux.";
  if (x.lat != null && (x.lat < 6 || x.lat > 12.5 || x.lon < 0.7 || x.lon > 3.9)) return "Les coordonnées GPS sont hors du territoire béninois.";
  if (x.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)) return "L'adresse e-mail n'est pas valide.";
  return null;
}
function openEntrepriseModal(e) {
  const isNew = !e;
  openModal(isNew ? "Nouvelle entreprise" : "Modifier la fiche", entrepriseForm(e || {}), `<button type="button" data-close>Annuler</button><button type="button" class="primary" id="ef-save">${isNew ? "Créer la fiche" : "Enregistrer"}</button>`);
  const f = $("#ent-form"); let confirmedDup = false;
  const check = debounce(() => {
    if (!document.body.contains(f)) return;
    const x = readEntrepriseForm(f); if (!x.raisonSociale && !x.telephone && !x.ifu) { $("#ef-dups").innerHTML = ""; return; }
    const d = findDupsFor(x, e && e.id);
    $("#ef-dups").innerHTML = d.length ? `<div class="banner warn"><div><b>Doublon probable :</b> ${d.map(z => `${esc(z.e.raisonSociale)} — ${esc(z.e.ville || "")} (${esc(z.reasons.join(", "))})`).join(" ; ")}</div></div>` : "";
    confirmedDup = false;
  }, 250);
  f.addEventListener("input", check);
  $("#ef-save").onclick = async () => {
    const x = readEntrepriseForm(f, e || {}); const err = validateEntreprise(x);
    if (err) { toast(err, true); return; }
    const d = findDupsFor(x, e && e.id);
    if (isNew && d.length && !confirmedDup) { confirmedDup = true; toast("Doublon probable détecté. Cliquez de nouveau pour créer quand même la fiche.", true); return; }
    const id = e ? e.id : uid("e");
    if (await saveDoc("entreprises", id, x, isNew ? "création" : "modification", x.raisonSociale)) { closeModal(); toast(isNew ? "Fiche créée." : "Fiche enregistrée."); if (isNew) go("fiche-" + id); }
  };
}
ACTIONS["new-entreprise"] = () => { if (requireWrite()) openEntrepriseModal(null); };
ACTIONS["edit-entreprise"] = d => { if (requireWrite()) openEntrepriseModal(S.entreprises.get(d.id)); };
ACTIONS["verify-entreprise"] = async d => { const e = { ...S.entreprises.get(d.id) }; delete e.id; e.dateVerification = today(); e.verifiePar = S.me.id; if (await saveDoc("entreprises", d.id, e, "vérification", e.raisonSociale)) toast("Date de vérification mise à jour."); };
ACTIONS["del-entreprise"] = async d => {
  const e = S.entreprises.get(d.id);
  if (!await confirmBox("Supprimer la fiche", `Supprimer définitivement « ${e.raisonSociale} » de l'annuaire ? Les activités et dossiers liés sont conservés.`, "Supprimer")) return;
  if (await deleteDoc("entreprises", d.id, e.raisonSociale)) { toast("Fiche supprimée."); go("annuaire"); }
};

/* ---------- Activités ---------- */
function openActiviteModal(entrepriseId, a) {
  const isNew = !a; a = a || { type: "appel", date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) };
  const dt = (a.date || "").slice(0, 16);
  openModal(isNew ? "Enregistrer une activité" : "Modifier l'activité", `<p class="muted small">${esc(entName(entrepriseId))}</p><form id="act-form" class="grid g2">
    <label>Type<select name="type" id="af-type">${Object.entries(ACT_TYPES).map(([k, v]) => opt(k, v.l, a.type)).join("")}</select></label>
    <label>Date et heure<input type="datetime-local" name="date" id="af-date" value="${esc(dt)}"></label>
    <label class="span2">Objet<input name="objet" id="af-objet" value="${esc(a.objet || "")}" placeholder="Ex. Premier appel de présentation"></label>
    <label>Résultat<select name="resultat" id="af-res">${["", "Joint", "Absent / messagerie", "Rappel demandé", "Intéressé", "Pas intéressé", "Rendez-vous obtenu", "Documents demandés", "Réalisé", "Annulé"].map(r => opt(r, r || "—", a.resultat)).join("")}</select></label>
    <label>Lieu (rendez-vous)<input name="lieu" id="af-lieu" value="${esc(a.lieu || "")}"></label>
    <label class="span2">Compte rendu / contenu<textarea name="contenu" id="af-contenu" rows="5">${esc(a.contenu || "")}</textarea></label>
    <label>Prochaine relance<input type="date" name="relance" id="af-relance" value="${esc((a.relance || "").slice(0, 10))}"></label>
    <label>Nouveau statut du prospect<select name="statut" id="af-statut">${opt("", "Inchangé", "")}${STATUTS.map(s => opt(s.k, s.l, "")).join("")}</select></label>
  </form>`, `${!isNew ? `<button type="button" class="danger" id="af-del">Supprimer</button>` : ""}<button type="button" data-close>Annuler</button><button type="button" class="primary" id="af-save">Enregistrer</button>`);
  $("#af-save").onclick = async () => {
    const d = formData($("#act-form"));
    if (!d.date) { toast("La date est obligatoire.", true); return; }
    const pr = prospectOf(entrepriseId);
    if (pr && pr.optOut && ["email", "appel", "rdv"].includes(d.type) && isNew && !/^(Pas intéressé|Annulé)$/.test(d.resultat)) {
      if (!await confirmBox("Refus de prospection", "Cette entreprise a refusé la prospection. N'enregistrez une activité que s'il s'agit d'une demande entrante du prospect.", "C'est une demande entrante", false)) return;
    }
    const id = a.id || uid("t");
    const body = { ...a, entrepriseId, entrepriseNom: entName(entrepriseId), type: d.type, date: new Date(d.date).toISOString(), objet: d.objet, resultat: d.resultat, lieu: d.lieu, contenu: d.contenu, relance: d.relance || null, auteur: a.auteur || S.me.id };
    delete body.id;
    if (!await saveDoc("activites", id, body, isNew ? "activité ajoutée" : "activité modifiée", entName(entrepriseId))) return;
    // Mise à jour du suivi : statut, relance, attribution
    const p2 = { ...(pr || { statut: "a_contacter" }) }; delete p2.id; let changed = false;
    if (d.statut && d.statut !== p2.statut) { p2.statut = d.statut; p2.statutDepuis = nowIso(); changed = true; if (d.statut === "conclu") p2.client = true; }
    else if (isNew && (p2.statut || "a_contacter") === "a_contacter" && ["appel", "email", "rdv"].includes(d.type)) { p2.statut = d.type === "rdv" ? "rdv_fixe" : "contacte"; p2.statutDepuis = nowIso(); changed = true; }
    if (d.relance && d.relance !== p2.prochaineRelance) { p2.prochaineRelance = d.relance; changed = true; }
    if (!p2.commercial) { p2.commercial = S.me.id; changed = true; }
    p2.dernierContact = body.date; p2.entrepriseNom = entName(entrepriseId);
    if (changed || isNew) await saveDoc("prospects", entrepriseId, p2, "suivi commercial", entName(entrepriseId), { silentAudit: !changed });
    closeModal(); toast("Activité enregistrée.");
  };
  const del = $("#af-del"); if (del) del.onclick = async () => { closeModal(); if (await confirmBox("Supprimer l'activité", "Supprimer cette activité du journal ?", "Supprimer")) await deleteDoc("activites", a.id, entName(entrepriseId)); };
}
ACTIONS["new-activite"] = d => { if (requireWrite()) openActiviteModal(d.id, null); };
ACTIONS["edit-activite"] = d => { const a = S.activites.get(d.id); if (a && requireWrite()) openActiviteModal(a.entrepriseId, a); };
ACTIONS["relance-faite"] = async d => { const a = { ...S.activites.get(d.id) }; delete a.id; a.relanceFaite = true; if (await saveDoc("activites", d.id, a, "relance effectuée", a.entrepriseNom)) toast("Relance marquée comme effectuée."); };
