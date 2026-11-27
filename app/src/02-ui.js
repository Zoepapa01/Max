/* =====================================================================
   Interface : navigation, rendu, modales
   ===================================================================== */
const ICONS = {
  tableau: '<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>',
  annuaire: '<path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V4zm4 4v2h6V8H8zm0 4v2h6v-2H8zM20 6h1v14h-1z"/>',
  prospection: '<path d="M3 4h4v16H3zM10 4h4v11h-4zM17 4h4v7h-4z"/>',
  agenda: '<path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10zm2 2v3h3v-3H7z"/>',
  kit: '<path d="M6 2h9l5 5v15H6V2zm8 1.5V8h4.5L14 3.5zM9 11v2h8v-2H9zm0 4v2h8v-2H9zM3 6h2v16h12v2H3V6z"/>',
  dossiers: '<path d="M4 4h6l2 2h8a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm4 7v2h8v-2H8z"/>',
  doublons: '<path d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8V3zM3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8z"/>',
  import: '<path d="M11 3h2v9l3-3 1.4 1.4L12 15.8l-5.4-5.4L8 9l3 3V3zM4 17h16v4H4z"/>',
  admin: '<path d="M12 2 4 5v6c0 5 3.4 9.5 8 11 4.6-1.5 8-6 8-11V5l-8-3zm0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
  feuille: '<path d="M5 3h10l4 4v14H5V3zm9 1.5V8h3.5L14 4.5zM8 12v2h8v-2H8zm0 4v2h6v-2H8z"/>',
};
const NAV = [
  { g: "Pilotage" }, { k: "tableau", l: "Tableau de bord" },
  { g: "Prospection" }, { k: "annuaire", l: "Annuaire des entreprises" }, { k: "prospection", l: "Pipeline commercial" }, { k: "agenda", l: "Agenda et rappels", count: true },
  { g: "Assurance" }, { k: "kit", l: "Dossiers clients" }, { k: "dossiers", l: "Dossiers d'assurance" },
  { g: "Données" }, { k: "doublons", l: "Doublons" }, { k: "import", l: "Importer des données" }, { k: "admin", l: "Administration" }, { k: "feuille", l: "Feuille de route" },
];

function renderNav() {
  const alerts = rappels().filter(r => r.alerte).length;
  $("#nav").innerHTML = NAV.map(n => n.g ? `<div class="nav-group">${esc(n.g)}</div>` :
    `<a href="#${n.k}" ${S.route.view === n.k || (n.k === "annuaire" && S.route.view === "fiche") || (n.k === "dossiers" && S.route.view === "dossier") || (n.k === "kit" && S.route.view === "site") ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[n.k]}</svg>${esc(n.l)}${n.count && alerts && S.canWrite ? `<span class="count">${alerts}</span>` : ""}</a>`).join("");
  const role = S.isAdmin ? "Administrateur" : S.canWrite ? "Commercial" : "Lecture seule";
  $("#side-foot").innerHTML = `${S.me.id ? `<div class="who">${S.me.avatarUrl ? `<img src="${esc(S.me.avatarUrl)}" alt="">` : ""}<div><div>${esc(S.me.name || "Utilisateur connecté")}</div><div class="small" style="color:var(--side-fg-2)">${role}</div></div></div>` : `<div>${role}</div>`}<div>Version ${APP_VERSION} · prototype</div>`;
}

/* ---------- Routeur ---------- */
function parseHash() {
  const h = (location.hash || "").slice(1);
  const m = h.match(/^(fiche|dossier|site)-([A-Za-z0-9_-]+)$/);
  if (m) return { view: m[1], arg: m[2] };
  return { view: NAV.some(n => n.k === h) ? h : "tableau", arg: null };
}
window.addEventListener("hashchange", () => { S.route = parseHash(); if (typeof IMP !== "undefined" && IMP && IMP.progress && IMP.progress.finished && S.route.view !== "import") IMP = null; S.page = 0; if (S.route.view !== "fiche") S.ficheTab = "infos"; $("#side").classList.remove("open"); render(true); window.scrollTo(0, 0); });
const go = h => { location.hash = h; };

let renderQueued = false;
function scheduleRender() { if (renderQueued) return; renderQueued = true; setTimeout(() => { renderQueued = false; render(false); }, 60); }

const VIEWS = {};
function render(full) {
  renderNav();
  if (!S.ready) return;
  const main = $("#main");
  if (full) S.formDirty = false;
  else if (S.formDirty) return; // ne pas écraser une saisie en cours
  // Préserve le focus et la saisie dans les champs de filtre lors d'un rafraîchissement.
  const ae = document.activeElement; const fid = ae && ae.id && main.contains(ae) ? ae.id : null;
  const sel = fid && "selectionStart" in ae ? [ae.selectionStart, ae.selectionEnd] : null;
  if (!full && S.route.view === "annuaire" && S.annuaireMode === "carte" && mapState.map) { updateAnnuaireCounts(); refreshMap(); return; }
  const v = VIEWS[S.route.view] || VIEWS.tableau;
  if (!full && v.noAuto && $("#kit-step")) return; // saisie en cours : pas de rafraîchissement
  main.innerHTML = banners() + v(S.route.arg);
  if (v.after) v.after(S.route.arg);
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
}
function banners() {
  let h = "";
  if (S.dbMissing) h += `<div class="banner bad"><div><b>Base de données indisponible.</b> Ouvrez l'application depuis claude.ai en étant connecté : les données sont enregistrées dans la base partagée de l'application et ne sont pas accessibles hors connexion.</div></div>`;
  else if (S.slowNote) h += `<div class="banner warn"><div><b>La base de données ne répond pas encore.</b> Les données affichées peuvent être incomplètes ; elles se mettront à jour automatiquement.</div></div>`;
  if (S.db && (!S.canWrite || S.readOnlyForced)) h += `<div class="banner info"><div><b>Accès en lecture seule.</b> Vous voyez uniquement l'annuaire public des entreprises. Les informations de prospection et les dossiers clients sont réservés aux commerciaux (accès Contributeur) et aux administrateurs (accès Éditeur).</div></div>`;
  return h;
}

/* ---------- Modales ---------- */
function openModal(title, body, footer, cls = "") {
  const root = $("#modal-root");
  root.innerHTML = `<div class="modal-back" data-close-back><div class="modal ${cls}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-h"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="ghost" data-close aria-label="Fermer">✕</button></div><div class="modal-b">${body}</div>${footer ? `<div class="modal-f">${footer}</div>` : ""}</div></div>`;
  const first = root.querySelector("input,select,textarea"); if (first) setTimeout(() => first.focus(), 30);
  return root.firstElementChild;
}
function closeModal() { $("#modal-root").innerHTML = ""; }
document.addEventListener("click", e => {
  if (e.target.closest("[data-close]") || (e.target.matches("[data-close-back]"))) closeModal();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#modal-root").innerHTML) closeModal(); });
function confirmBox(title, text, okLabel, danger = true) {
  return new Promise(res => {
    openModal(title, `<p>${esc(text)}</p>`, `<button type="button" data-close>Annuler</button><button type="button" class="${danger ? "danger" : "primary"}" id="cf-ok">${esc(okLabel)}</button>`, "narrow");
    $("#cf-ok").onclick = () => { closeModal(); res(true); };
    $$("[data-close]", $("#modal-root")).forEach(b => b.addEventListener("click", () => res(false)));
  });
}
function formData(root) {
  const o = {};
  $$("[name]", root).forEach(el => {
    if (el.type === "checkbox") { if (el.dataset.multi) { (o[el.name] ||= []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
    else o[el.name] = el.value.trim();
  });
  return o;
}

/* ---------- Délégation d'événements ---------- */
const ACTIONS = {};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const fn = ACTIONS[b.dataset.act]; if (fn) { e.preventDefault(); fn(b.dataset, b, e); }
});
document.addEventListener("input", e => { if (e.target.closest("#main form")) S.formDirty = true; });
$("#menu-btn").addEventListener("click", () => $("#side").classList.toggle("open"));

/* ---------- Composants ---------- */
const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${esc(l ?? v)}</option>`;
function villeSelect(name, cur, withEmpty = "—", id = "") {
  return `<select name="${name}" ${id ? `id="${id}"` : ""}>${withEmpty != null ? opt("", withEmpty, cur) : ""}<optgroup label="Villes prioritaires">${VILLES_PRIORITAIRES.map(v => opt(v, v, cur)).join("")}</optgroup>${Object.entries(DEPARTEMENTS).map(([d, cs]) => `<optgroup label="${esc(d)}">${cs.filter(c => !VILLES_PRIORITAIRES.includes(c)).map(c => opt(c, c, cur)).join("")}</optgroup>`).join("")}</select>`;
}
function emptyState(title, text, btn = "") { return `<div class="empty"><h3>${esc(title)}</h3><p>${text}</p>${btn}</div>`; }
function bars(rows, cls = "") {
  const max = Math.max(1, ...rows.map(r => r.v));
  return `<div class="bars ${cls}">${rows.map(r => `<div class="bar-row"><span class="lbl" title="${esc(r.l)}">${esc(r.l)}</span><div class="bar-track"><div class="bar-fill ${r.o ? "o" : ""}" style="width:${(r.v / max * 100).toFixed(1)}%;${r.c ? `background:${r.c}` : ""}"></div></div><span class="num r" style="text-align:right">${esc(r.t ?? fmtNum(r.v))}</span></div>`).join("")}</div>`;
}
