/* =====================================================================
   Module 2 — Pipeline, agenda, propositions d'e-mails
   Module 6 — Tableau de bord
   ===================================================================== */
function needWriteView(title) {
  return `<div class="page-head"><div><h1>${esc(title)}</h1></div></div>` + emptyState("Accès réservé", "Cette rubrique contient des informations commerciales confidentielles. Elle est réservée aux commerciaux et aux administrateurs du cabinet.");
}

VIEWS.prospection = function () {
  if (!S.canWrite) return needWriteView("Pipeline commercial");
  const mine = S.f.mine; const q = norm(S.f.pq || "");
  let prs = [...S.prospects.values()].filter(p => S.entreprises.has(p.id));
  if (mine) prs = prs.filter(p => p.commercial === S.me.id);
  if (q) prs = prs.filter(p => norm(entName(p.id)).includes(q));
  const byStatut = Object.fromEntries(STATUTS.map(s => [s.k, []]));
  prs.forEach(p => (byStatut[p.statut || "a_contacter"] || byStatut.a_contacter).push(p));
  const nonSuivies = S.entreprises.size - [...S.prospects.keys()].filter(k => S.entreprises.has(k)).length;
  const lanes = STATUTS.map(s => {
    const items = byStatut[s.k].sort((a, b) => (a.prochaineRelance || "9").localeCompare(b.prochaineRelance || "9"));
    return `<div class="lane"><div class="lane-h"><span><span class="dot" style="background:${s.c}"></span>${esc(s.l)}</span><span class="muted num">${items.length}${s.k === "a_contacter" && nonSuivies > 0 ? ` +${fmtNum(nonSuivies)}` : ""}</span></div>
    ${items.slice(0, 60).map(p => { const e = S.entreprises.get(p.id); const late = p.prochaineRelance && p.prochaineRelance.slice(0, 10) < today();
      return `<div class="card" data-act="open-fiche" data-id="${esc(p.id)}" tabindex="0"><div class="t">${esc(e.raisonSociale)}</div><div class="m">${esc([e.ville, e.secteur].filter(Boolean).join(" · "))}</div>
      ${p.prochaineRelance ? `<div class="m" style="${late ? "color:var(--bad);font-weight:600" : ""}">Relance ${fmtDate(p.prochaineRelance)}</div>` : ""}${p.optOut ? `<span class="tag optout">Opposition</span>` : ""}${p.potentiel ? `<div class="m num">Potentiel ${fmtFcfa(p.potentiel)}</div>` : ""}</div>`; }).join("")}
    ${items.length > 60 ? `<div class="m muted small">… et ${items.length - 60} autres</div>` : ""}
    ${s.k === "a_contacter" && nonSuivies > 0 ? `<a class="small" href="#annuaire">${fmtNum(nonSuivies)} entreprise(s) de l'annuaire jamais contactée(s)</a>` : ""}</div>`;
  }).join("");
  return `<div class="page-head"><div><div class="eyebrow">Module 2</div><h1>Pipeline commercial</h1><p class="sub">Les 13 étapes de prospection, de la première prise de contact à la conclusion du contrat. Ouvrez une carte pour mettre à jour le statut ou enregistrer un échange.</p></div>
  <div class="actions"><input id="p-q" type="search" placeholder="Filtrer par nom" value="${esc(S.f.pq || "")}" style="width:200px"><label class="check"><input type="checkbox" id="p-mine" ${mine ? "checked" : ""}> Mes prospects</label><button type="button" data-act="export-prospects" data-fmt="xlsx">Exporter (Excel)</button></div></div>
  <div class="board">${lanes}</div>`;
};
VIEWS.prospection.after = function () {
  const q = $("#p-q"); if (q) q.addEventListener("input", debounce(() => { S.f.pq = q.value; scheduleRender(); }, 180));
  const m = $("#p-mine"); if (m) m.addEventListener("change", () => { S.f.mine = m.checked; ls("filtres", S.f); scheduleRender(); });
};

/* ---------- Agenda ---------- */
VIEWS.agenda = function () {
  if (!S.canWrite) return needWriteView("Agenda et rappels");
  const all = rappels(); const mineOnly = S.f.agMine;
  const items = mineOnly ? all.filter(i => !i.commercial || i.commercial === S.me.id) : all;
  const groups = [["En retard", i => i.jours < 0], ["Aujourd'hui", i => i.jours === 0], ["Demain", i => i.jours === 1], ["7 prochains jours", i => i.jours > 1 && i.jours <= 7], ["Plus tard", i => i.jours > 7]];
  const tl = { rdv: "RDV", relance: "REL", echeance: "ÉCH" };
  const sec = groups.map(([l, fn]) => { const xs = items.filter(fn); if (!xs.length) return ""; return `<div class="panel"><div class="panel-h"><h3>${esc(l)}</h3><span class="muted num">${xs.length}</span></div><div class="panel-b"><div class="timeline">${xs.map(i => `<div class="tl"><div class="tl-ico" style="${i.retard ? "background:var(--bad-soft);color:var(--bad)" : i.type === "echeance" ? "background:var(--ochre-soft);color:var(--ochre)" : ""}">${tl[i.type]}</div><div><div class="tl-h"><a href="#fiche-${esc(i.entrepriseId)}"><b>${esc(entName(i.entrepriseId))}</b></a><span class="small ${i.retard ? "" : "muted"}" style="${i.retard ? "color:var(--bad);font-weight:600" : ""}">${i.type === "rdv" ? fmtDateTime(i.date) : fmtDate(i.date)}${i.retard ? ` · ${-i.jours} j de retard` : ""}</span></div><div class="small muted">${esc(i.label)}${i.lieu ? " · " + esc(i.lieu) : ""}${i.commercial ? " · " + esc(personName(i.commercial)) : ""}</div>
      <div class="actions" style="margin-top:4px">${i.actId ? `<button type="button" class="sm ghost" data-act="relance-faite" data-id="${esc(i.actId)}">Relance effectuée</button>` : ""}${i.type !== "echeance" ? `<button type="button" class="sm ghost" data-act="new-activite" data-id="${esc(i.entrepriseId)}">Enregistrer l'échange</button>` : `<a class="small" href="#dossier-${esc(i.dossierId)}">Ouvrir le dossier</a>`}</div></div></div>`).join("")}</div></div></div>`; }).join("");
  const p = S.params;
  return `<div class="page-head"><div><div class="eyebrow">Module 2</div><h1>Agenda et rappels</h1><p class="sub">Rendez-vous, relances et échéances de contrats. Les alertes apparaissent ${p.rappelRelanceJours} jour(s) avant une relance, ${p.rappelRdvJours} jour(s) avant un rendez-vous et ${esc((p.echeanceJours || []).join(", "))} jours avant une échéance (réglable dans Administration).</p></div>
  <div class="actions"><label class="check"><input type="checkbox" id="ag-mine" ${mineOnly ? "checked" : ""}> Mes rappels uniquement</label></div></div>
  <div class="stack">${sec || emptyState("Aucun rappel", "Les relances et rendez-vous saisis dans les fiches entreprises apparaîtront ici, triés par date.")}</div>`;
};
VIEWS.agenda.after = () => { const m = $("#ag-mine"); if (m) m.addEventListener("change", () => { S.f.agMine = m.checked; scheduleRender(); }); };

/* ---------- Propositions d'e-mails (validation humaine obligatoire) ---------- */
const MODELES_EMAIL = {
  presentation: { l: "Présentation du cabinet", sujet: "Protéger l'activité de {raison} : proposition d'échange",
    corps: "Madame, Monsieur{resp},\n\nJe me permets de vous contacter au nom du cabinet Tadagbé, courtier en assurance installé au Bénin. Nous accompagnons les entreprises du secteur {secteur} à {ville} dans l'analyse de leurs risques et la recherche des meilleures garanties auprès des compagnies agréées.\n\nPour une activité comme la vôtre ({activite}), les points d'attention habituels sont : {risques}.\n\nSeriez-vous disponible pour un échange de 20 minutes, sans engagement, afin d'examiner vos contrats actuels et vos besoins ?\n\nJe vous remercie de votre attention.\n\n{signature}\n\n{opposition}" },
  relance: { l: "Relance après premier contact", sujet: "Suite à notre échange — {raison}",
    corps: "Madame, Monsieur{resp},\n\nSuite à notre récent échange, je reviens vers vous concernant la couverture d'assurance de {raison}.\n\nComme convenu, je peux vous proposer une analyse gratuite de vos contrats existants et une mise en concurrence des compagnies sur les garanties suivantes : {risques}.\n\nQuelles disponibilités auriez-vous la semaine prochaine ?\n\n{signature}\n\n{opposition}" },
  rdv: { l: "Confirmation de rendez-vous", sujet: "Confirmation de notre rendez-vous — {raison}",
    corps: "Madame, Monsieur{resp},\n\nJe vous confirme notre rendez-vous. Afin de préparer au mieux notre entretien, pourriez-vous rassembler si possible : vos contrats d'assurance en cours, le relevé de sinistres des trois dernières années et une estimation de la valeur de vos biens et stocks ?\n\nAu plaisir de vous rencontrer.\n\n{signature}" },
};
const RISQUES_SECTEUR = {
  "Commerce et distribution": "incendie et dégâts sur les stocks, vol, responsabilité civile vis-à-vis de la clientèle",
  "Industrie et transformation": "incendie, bris de machines, pertes d'exploitation, responsabilité civile produits",
  "BTP et immobilier": "tous risques chantier, responsabilité civile décennale et professionnelle, engins",
  "Transport et logistique": "flotte automobile, marchandises transportées, responsabilité du transporteur",
  "Hôtellerie, restauration et tourisme": "incendie, responsabilité civile vis-à-vis des clients, pertes d'exploitation",
  "Santé et pharmacie": "responsabilité civile professionnelle, matériel médical, stocks de médicaments",
  "Agriculture et agro-industrie": "incendie des récoltes et stocks, matériel agricole, transport",
  "Énergie et carburants": "incendie et explosion, responsabilité civile environnementale, transport",
};
function fillModele(m, e) {
  const p = S.params;
  const map = { raison: e.raisonSociale, resp: e.responsable ? " " + e.responsable : "", secteur: (e.secteur || "économique").toLowerCase(), ville: e.ville || "Cotonou", activite: (e.activite || "votre activité").toLowerCase(), risques: RISQUES_SECTEUR[e.secteur] || "dommages aux biens, responsabilité civile, flotte automobile", signature: p.signature, opposition: p.mentionOpposition };
  const f = s => s.replace(/\{(\w+)\}/g, (_, k) => map[k] ?? "");
  return { sujet: f(m.sujet), corps: f(m.corps) };
}
ACTIONS["draft-email"] = d => {
  if (!requireWrite()) return;
  const e = S.entreprises.get(d.id); const pr = prospectOf(d.id) || {};
  if (pr.optOut) { toast("Refus de prospection enregistré : aucune sollicitation possible.", true); return; }
  const dest = pr.contactDirect && pr.contactDirect.includes("@") ? pr.contactDirect : (e.email || "");
  const first = fillModele(MODELES_EMAIL.presentation, e);
  openModal("Proposition d'e-mail", `<div class="banner info small"><div>Ce brouillon n'est <b>jamais envoyé automatiquement</b>. Relisez-le, adaptez-le, puis validez-le : il sera enregistré dans le journal et vous pourrez le copier dans votre messagerie.</div></div>
    <div class="grid g2"><label>Modèle<select id="em-modele">${Object.entries(MODELES_EMAIL).map(([k, m]) => opt(k, m.l, "presentation")).join("")}</select></label><label>Destinataire<input id="em-dest" value="${esc(dest)}" placeholder="adresse@entreprise.bj"></label></div>
    <label>Objet<input id="em-sujet" value="${esc(first.sujet)}"></label>
    <label>Message<textarea id="em-corps" rows="14">${esc(first.corps)}</textarea></label>
    ${S.sample ? `<div class="row" style="align-items:center"><button type="button" id="em-ai">Personnaliser avec Claude</button><span class="muted small" id="em-ai-st">Claude propose une version adaptée à partir des seules données publiques de la fiche.</span></div>` : ""}
    <label class="check"><input type="checkbox" id="em-ok"> J'ai relu ce message et je confirme qu'il peut être envoyé à ce destinataire.</label>`,
    `<button type="button" data-close>Fermer</button><button type="button" id="em-copy">Copier le texte</button><button type="button" class="primary" id="em-validate">Valider et journaliser</button>`);
  $("#em-modele").onchange = ev => { const r = fillModele(MODELES_EMAIL[ev.target.value], e); $("#em-sujet").value = r.sujet; $("#em-corps").value = r.corps; };
  $("#em-copy").onclick = async () => { const txt = `Objet : ${$("#em-sujet").value}\n\n${$("#em-corps").value}`; try { await navigator.clipboard.writeText(txt); toast("Texte copié."); } catch (err) { $("#em-corps").select(); toast("Sélectionnez le texte puis copiez-le (Ctrl+C)."); } };
  const ai = $("#em-ai");
  if (ai) ai.onclick = async () => {
    ai.disabled = true; $("#em-ai-st").textContent = "Rédaction en cours…";
    const pub = { raisonSociale: e.raisonSociale, activite: e.activite, secteur: e.secteur, ville: e.ville, quartier: e.quartier, responsable: e.responsable };
    try {
      const r = await S.sample(`Tu es chargé d'affaires dans un cabinet de courtage en assurance au Bénin (cabinet Tadagbé). Rédige en français un e-mail de prospection B2B court (150 à 220 mots), courtois et sobre, sans promesse chiffrée, à partir de ces données publiques : ${JSON.stringify(pub)}. Base-toi sur ce brouillon et améliore-le :\n---\n${$("#em-corps").value}\n---\nConserve la signature et termine par cette mention d'opposition exacte : "${S.params.mentionOpposition}". Réponds uniquement par le corps du message, sans objet.`, { modelTier: "default", cache: false, onText: ({ text }) => { $("#em-corps").value = text; } });
      $("#em-corps").value = r.text; $("#em-ai-st").textContent = "Version proposée par Claude : relisez-la attentivement avant validation.";
    } catch (err) { $("#em-ai-st").textContent = err && err.code === "not_granted" ? "Assistance de Claude non autorisée pour cette page." : "Rédaction assistée indisponible pour le moment."; }
    ai.disabled = false;
  };
  $("#em-validate").onclick = async () => {
    if (!$("#em-ok").checked) { toast("Cochez la case de relecture pour valider le message.", true); return; }
    const body = { entrepriseId: d.id, entrepriseNom: e.raisonSociale, type: "email", date: nowIso(), objet: $("#em-sujet").value, contenu: `À : ${$("#em-dest").value}\n\n${$("#em-corps").value}`, emailStatut: "Validé — à envoyer depuis la messagerie du cabinet", validePar: S.me.id, auteur: S.me.id };
    if (await saveDoc("activites", uid("t"), body, "e-mail validé", e.raisonSociale)) {
      const p2 = { ...(prospectOf(d.id) || { statut: "a_contacter" }) }; delete p2.id;
      if ((p2.statut || "a_contacter") === "a_contacter") { p2.statut = "contacte"; p2.statutDepuis = nowIso(); }
      p2.commercial = p2.commercial || S.me.id; p2.dernierContact = nowIso(); p2.entrepriseNom = e.raisonSociale;
      await saveDoc("prospects", d.id, p2, "suivi commercial", e.raisonSociale, { silentAudit: true });
      toast("E-mail validé et enregistré dans le journal. Copiez-le pour l'envoyer.");
    }
  };
};

/* ---------- Tableau de bord ---------- */
VIEWS.tableau = function () {
  const ents = [...S.entreprises.values()]; const prs = [...S.prospects.values()].filter(p => S.entreprises.has(p.id));
  const nb = k => prs.filter(p => k(p.statut || "a_contacter")).length;
  const contactees = nb(s => ST_CONTACTES.has(s)); const interesses = nb(s => ST_INTERESSES.has(s)); const offres = nb(s => ST_OFFRE_ENVOYEE.has(s)); const conclus = nb(s => s === "conclu");
  const rdvs = [...S.activites.values()].filter(a => a.type === "rdv").length;
  const contrats = [...S.dossiers.values()].filter(d => d.contrat && d.contrat.police);
  const primes = contrats.reduce((s, d) => s + (toNum(d.contrat.prime) || 0), 0);
  const comms = contrats.reduce((s, d) => s + (toNum(d.contrat.commission) || 0), 0);
  const prev = [...S.dossiers.values()].filter(d => !(d.contrat && d.contrat.police) && d.statut !== "Classé sans suite").reduce((s, d) => s + (toNum(d.primeEstimee) || 0) * (toNum(d.tauxCommission) ?? S.params.tauxCommissionDefaut) / 100, 0);
  const taux = contactees ? (conclus / contactees * 100) : 0;
  const k = (v, l, d = "") => `<div class="kpi"><span class="v">${v}</span><span class="l">${esc(l)}</span>${d ? `<span class="d">${esc(d)}</span>` : ""}</div>`;
  const kpisPub = k(fmtNum(ents.length), "Entreprises recensées", `${fmtNum(ents.filter(e => VILLES_PRIORITAIRES.includes(e.ville)).length)} à Cotonou et Porto-Novo`);
  const kpis = S.canWrite ? kpisPub + k(fmtNum(contactees), "Entreprises contactées") + k(fmtNum(interesses), "Prospects intéressés", "intéressés et étapes suivantes") + k(fmtNum(rdvs), "Rendez-vous enregistrés") + k(fmtNum(offres), "Offres envoyées") + k(fmtNum(conclus), "Contrats conclus") + k(taux.toFixed(1).replace(".", ",") + " %", "Taux de conversion", "contrats conclus / entreprises contactées") + k(fmtFcfa(primes), "Volume de primes", `${contrats.length} police(s) enregistrée(s)`) + k(fmtFcfa(comms), "Commissions réalisées") + k(fmtFcfa(prev), "Commissions prévisionnelles", "dossiers en cours × taux de commission")
    : kpisPub + k(fmtNum(new Set(ents.map(e => e.ville).filter(Boolean)).size), "Communes couvertes") + k(fmtNum(new Set(ents.map(e => e.secteur).filter(Boolean)).size), "Secteurs représentés");
  const group = (keyFn, list) => { const m = new Map(); list.forEach(x => { const kk = keyFn(x) || "Non renseigné"; m.set(kk, (m.get(kk) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const villeRows = group(e => e.ville, ents).slice(0, 8).map(([l, v]) => ({ l, v }));
  const sectRows = group(e => e.secteur, ents).slice(0, 10).map(([l, v]) => ({ l, v }));
  let commercial = "", funnel = "", parVille = "";
  if (S.canWrite) {
    funnel = bars(STATUTS.map(s => ({ l: s.l, v: nb(x => x === s.k), c: s.c })), "funnel");
    const byCom = new Map();
    prs.forEach(p => { const c = p.commercial || "—"; const o = byCom.get(c) || { suivis: 0, contactes: 0, conclus: 0, primes: 0 }; o.suivis++; if (ST_CONTACTES.has(p.statut || "a_contacter")) o.contactes++; if (p.statut === "conclu") o.conclus++; byCom.set(c, o); });
    contrats.forEach(d => { const c = (prospectOf(d.entrepriseId) || {}).commercial || d.createdBy || "—"; const o = byCom.get(c) || { suivis: 0, contactes: 0, conclus: 0, primes: 0 }; o.primes += toNum(d.contrat.prime) || 0; byCom.set(c, o); });
    resolveProfiles([...byCom.keys()].filter(x => x !== "—"));
    commercial = byCom.size ? `<div class="table-wrap"><table><thead><tr><th>Commercial</th><th class="r">Suivis</th><th class="r">Contactés</th><th class="r">Conclus</th><th class="r">Primes</th></tr></thead><tbody>${[...byCom.entries()].map(([c, o]) => `<tr><td>${esc(c === "—" ? "Non attribué" : personName(c))}</td><td class="r num">${o.suivis}</td><td class="r num">${o.contactes}</td><td class="r num">${o.conclus}</td><td class="r num">${fmtFcfa(o.primes)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">Aucun prospect suivi pour l'instant.</p>`;
    const vm = new Map(); prs.forEach(p => { const e = S.entreprises.get(p.id); const v = e.ville || "Non renseigné"; const o = vm.get(v) || { c: 0, i: 0, k: 0 }; if (ST_CONTACTES.has(p.statut || "a_contacter")) o.c++; if (ST_INTERESSES.has(p.statut)) o.i++; if (p.statut === "conclu") o.k++; vm.set(v, o); });
    parVille = vm.size ? `<div class="table-wrap"><table><thead><tr><th>Ville</th><th class="r">Contactées</th><th class="r">Intéressées</th><th class="r">Conclues</th></tr></thead><tbody>${[...vm.entries()].sort((a, b) => b[1].c - a[1].c).map(([v, o]) => `<tr><td>${esc(v)}</td><td class="r num">${o.c}</td><td class="r num">${o.i}</td><td class="r num">${o.k}</td></tr>`).join("")}</tbody></table></div>` : "";
  }
  const alerts = S.canWrite ? rappels().filter(r => r.alerte).slice(0, 6) : [];
  return `<div class="page-head"><div><div class="eyebrow">Module 6</div><h1>Tableau de bord</h1><p class="sub">Vue d'ensemble de la prospection et du portefeuille. Les indicateurs sont calculés en temps réel à partir des données saisies.</p></div>${S.canWrite ? `<div class="actions"><button type="button" class="primary" data-act="new-entreprise">Nouvelle entreprise</button></div>` : ""}</div>
  ${!ents.length && S.loaded.entreprises ? `<div class="banner info"><div><b>Premiers pas :</b> l'annuaire est vide. Commencez par <a href="#import">importer</a> un export OpenStreetMap ou Overture de Cotonou et Porto-Novo, ou un fichier Excel/CSV issu d'un annuaire professionnel.</div></div>` : ""}
  <div class="kpis ${S.canWrite ? "" : "k3"}">${kpis}</div>
  <div class="grid g2">
    ${S.canWrite ? `<div class="panel"><div class="panel-h"><h3>Entonnoir de prospection</h3><span class="muted small">prospects par statut</span></div><div class="panel-b">${funnel}</div></div>
    <div class="panel"><div class="panel-h"><h3>À traiter</h3><a class="small" href="#agenda">Voir l'agenda</a></div><div class="panel-b">${alerts.length ? `<ul class="list-plain">${alerts.map(a => `<li><a href="#fiche-${esc(a.entrepriseId)}">${esc(entName(a.entrepriseId))}</a><div class="small muted">${esc(a.label)} · ${a.type === "rdv" ? fmtDateTime(a.date) : fmtDate(a.date)}${a.retard ? ` · <b style="color:var(--bad)">en retard</b>` : ""}</div></li>`).join("")}</ul>` : `<p class="muted small">Aucune relance ni échéance imminente.</p>`}</div></div>` : ""}
    <div class="panel"><div class="panel-h"><h3>Entreprises par ville</h3></div><div class="panel-b">${villeRows.length ? bars(villeRows) : '<p class="muted small">Pas encore de données.</p>'}</div></div>
    <div class="panel"><div class="panel-h"><h3>Entreprises par secteur</h3></div><div class="panel-b">${sectRows.length ? bars(sectRows.map(r => ({ ...r, o: true }))) : '<p class="muted small">Pas encore de données.</p>'}</div></div>
    ${S.canWrite ? `<div class="panel"><div class="panel-h"><h3>Résultats par commercial</h3></div>${commercial.startsWith("<p") ? `<div class="panel-b">${commercial}</div>` : commercial}</div>
    <div class="panel"><div class="panel-h"><h3>Résultats par ville</h3></div>${parVille || '<div class="panel-b"><p class="muted small">Aucun prospect suivi pour l\'instant.</p></div>'}</div>` : ""}
  </div>`;
};
