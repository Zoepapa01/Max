/* Rendu HTML du même contenu : aperçu à l'écran et export Word (.doc, HTML Office, ouvert nativement par Microsoft Word). */
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function corps(model) {
  const toc = model.blocs.filter(b => b.t === "h" && b.n);
  return model.blocs.map(b => {
    switch (b.t) {
      case "couverture": return `<div class="couv"><div class="marque">TADAGBÉ — COURTAGE EN ASSURANCE</div><h1>${esc(b.titre)}</h1><div class="st">${esc(b.sous_titre)}</div></div><table class="kv">${b.lignes.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>${b.mentions.map(m => `<p class="note">${esc(m)}</p>`).join("")}<br style="page-break-before:always" clear="all">`;
      case "sommaire": return `<h2 class="som">Sommaire</h2><ol class="toc">${toc.map(h => `<li value="${h.n}"><a href="#s${h.n}">${esc(h.texte)}</a></li>`).join("")}</ol><br style="page-break-before:always" clear="all">`;
      case "h": return `<h2 id="s${b.n || ""}">${b.n ? b.n + ". " : ""}${esc(b.texte)}</h2>`;
      case "h2": return `<h3>${esc(b.texte)}</h3>`;
      case "p": return `<p>${esc(b.texte).replace(/\n/g, "<br>")}</p>`;
      case "kv": return `<table class="kv">${b.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}</table>`;
      case "table": return `<table class="t"><thead><tr>${b.cols.map(c => `<th${c[2] === "r" ? ' class="r"' : ""}>${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${(b.rows.length ? b.rows : [b.cols.map((c, i) => i ? "" : "Aucune donnée")]).map(r => `<tr>${r.map((x, i) => `<td${b.cols[i][2] === "r" ? ' class="r"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("")}${b.total ? `<tr class="tot">${b.total.map((x, i) => `<td${b.cols[i][2] === "r" ? ' class="r"' : ""}>${esc(x)}</td>`).join("")}</tr>` : ""}</tbody></table>`;
      case "note": return `<p class="note">${esc(b.texte)}</p>`;
      case "alerte": return `<p class="alerte">${esc(b.texte)}</p>`;
      case "liste": return `<ul>${b.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
      case "signatures": return `<table class="sig"><tr>${b.blocs.map((s, i) => `${i && i % 2 === 0 ? "</tr><tr>" : ""}<td><b>${esc(s.titre)}</b><br>${s.lignes.map(esc).join("<br>")}<br><br><br></td>`).join("")}</tr></table>`;
      default: return "";
    }
  }).join("\n");
}
const CSS = `body{font-family:Calibri,Arial,sans-serif;font-size:10pt;color:#1d2733}h1{font-size:22pt;margin:6px 0}h2{color:#0f5c4d;font-size:13pt;border-bottom:1.5px solid #0f5c4d;margin-top:18px}h3{font-size:10.5pt;margin:12px 0 4px}
.couv{background:#0f5c4d;color:#fff;padding:24px}.couv .marque{font-size:9pt;letter-spacing:2px}.couv .st{font-size:12pt}
table{border-collapse:collapse;width:100%;margin:4px 0 10px}table.t th{background:#0f5c4d;color:#fff;text-align:left;padding:4px;font-size:8.5pt}table.t td{border-bottom:1px solid #c9d1d6;padding:4px;font-size:8.5pt;vertical-align:top}.r{text-align:right}tr.tot td{background:#eef3f1;font-weight:bold}
table.kv th{width:34%;text-align:left;color:#5b6670;padding:3px 6px 3px 0;vertical-align:top;font-size:9pt}table.kv td{padding:3px 0;font-size:9pt}
.note{background:#eef3f1;border-left:3px solid #0f5c4d;padding:6px 10px;font-style:italic;font-size:9pt}.alerte{background:#fff4ed;border-left:3px solid #9a3412;color:#9a3412;padding:6px 10px;font-weight:bold;font-size:9pt}
table.sig td{border:1px solid #c9d1d6;width:50%;padding:8px;vertical-align:top;font-size:9pt}`;
function pageApercu(model) {
  const fil = model.meta.filigrane;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(model.meta.titre)} ${esc(model.meta.numero)}</title><style>${CSS}
html{background:#d9dfe3}body{max-width:794px;margin:16px auto;background:#fff;padding:48px 56px;box-shadow:0 2px 12px rgba(0,0,0,.15);position:relative}
@media (max-width:820px){body{margin:0;padding:20px 16px}}
.fil{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:9}.fil span{transform:rotate(-40deg);font:bold 54px Arial;color:rgba(185,28,28,.14);white-space:nowrap}
.entete{display:flex;justify-content:space-between;font-size:8pt;color:#5b6670;border-bottom:1px solid #c9d1d6;margin-bottom:10px}.pied{margin-top:24px;font-size:8pt;color:#5b6670;border-top:1px solid #c9d1d6;padding-top:6px}
@media print{html{background:#fff}body{box-shadow:none;margin:0;max-width:none}}</style></head><body>${fil ? `<div class="fil"><span>${esc(fil)}</span></div>` : ""}<div class="entete"><span>${esc(model.meta.titre)} — ${esc(model.meta.numero)}${model.meta.fictif ? " — DONNÉES FICTIVES" : ""}</span><span>Aperçu avant téléchargement</span></div>${corps(model)}<div class="pied">${esc(model.meta.pied || "")}</div></body></html>`;
}
const octets = t => typeof Buffer !== "undefined" ? Buffer.from(t, "utf8") : new TextEncoder().encode(t);
function word(model) {
  const fil = model.meta.filigrane;
  return octets(`﻿<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(model.meta.titre)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page Section1{size:595.3pt 841.9pt;margin:56pt 50pt 56pt 50pt;mso-header-margin:28pt;mso-footer-margin:28pt;mso-header:h1;mso-footer:f1}div.Section1{page:Section1}${CSS}p.MsoHeader,p.MsoFooter{font-size:8pt;color:#5b6670}</style></head>
<body><div class="Section1">${fil ? `<p class="alerte" style="text-align:center;font-size:14pt">${esc(fil)}</p>` : ""}${corps(model)}
<div style="mso-element:header" id="h1"><p class="MsoHeader">${esc(model.meta.titre)} — ${esc(model.meta.numero)}${fil ? " — " + esc(fil) : ""}</p></div>
<div style="mso-element:footer" id="f1"><p class="MsoFooter">${esc(model.meta.pied || "")} — Page <span style="mso-field-code:' PAGE '"></span> / <span style="mso-field-code:' NUMPAGES '"></span></p></div></div></body></html>`);
}
module.exports = { pageApercu, word };
