/* Rendu PDF A4 : couverture, sommaire paginé, en-têtes, pieds de page, tableaux, filigrane des projets. */
const PDFDocument = require("pdfkit");
const F = require("../core/format");

// Les polices standard PDF utilisent le codage WinAnsi : on normalise les caractères hors de ce jeu.
const WIN = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"].map(c => c.codePointAt(0)));
const MAP = { " ": " ", " ": " ", "−": "-", "→": "->", "≠": "<>", "≤": "<=", "≥": ">=", "✓": "OK", "²": "²", "‑": "-" };
function txt(s) { return String(s ?? "").replace(/./gsu, ch => { if (MAP[ch] !== undefined) return MAP[ch]; const c = ch.codePointAt(0); return (c < 0x80 || (c >= 0xa0 && c <= 0xff) || WIN.has(c) || c === 10) ? ch : "?"; }); }

// Concaténation compatible Node.js et navigateur.
function concat(c) { if (typeof Buffer !== "undefined" && Buffer.concat) return Buffer.concat(c); let n = 0; c.forEach(x => n += x.length); const o = new Uint8Array(n); let p = 0; c.forEach(x => { o.set(x, p); p += x.length; }); return o; }

const C = { encre: "#1d2733", accent: "#0f5c4d", gris: "#5b6670", ligne: "#c9d1d6", fond: "#eef3f1", alerte: "#9a3412", fondAlerte: "#fff4ed" };

function rendre(model) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 62, bottom: 62, left: 54, right: 54 }, bufferPages: true, info: { Title: txt(`${model.meta.titre} ${model.meta.numero}`), Author: "Tadagbé Policy Manager", Subject: txt(model.meta.titre) } });
    const chunks = []; doc.on("data", c => chunks.push(c)); doc.on("end", () => resolve(concat(chunks))); doc.on("error", reject);
    const W = doc.page.width - doc.page.margins.left - doc.page.margins.right, L = doc.page.margins.left;
    const bas = () => doc.page.height - doc.page.margins.bottom;
    const place = h => { if (doc.y + h > bas()) doc.addPage(); };
    const toc = []; let sommairePage = null;

    function table(b) {
      const tot = b.cols.reduce((s, c) => s + c[1], 0); const ws = b.cols.map(c => c[1] / tot * W); const pad = 4; doc.fontSize(8);
      const hauteur = (cells, bold) => Math.max(...cells.map((c, i) => doc.font(bold ? "Helvetica-Bold" : "Helvetica").heightOfString(txt(c), { width: ws[i] - pad * 2 }))) + pad * 2;
      const ligne = (cells, style) => {
        const h = hauteur(cells, style !== "body"); if (doc.y + h > bas()) { doc.addPage(); if (style === "body") ligne(b.cols.map(c => c[0]), "head"); }
        const y = doc.y; let x = L;
        if (style === "head") doc.rect(L, y, W, h).fill(C.accent); else if (style === "total") doc.rect(L, y, W, h).fill(C.fond);
        cells.forEach((c, i) => { doc.fillColor(style === "head" ? "#ffffff" : C.encre).font(style === "body" ? "Helvetica" : "Helvetica-Bold").fontSize(8).text(txt(c), x + pad, y + pad, { width: ws[i] - pad * 2, align: b.cols[i][2] === "r" ? "right" : "left" }); x += ws[i]; });
        doc.moveTo(L, y + h).lineTo(L + W, y + h).lineWidth(0.4).strokeColor(C.ligne).stroke(); doc.x = L; doc.y = y + h;
      };
      place(40); ligne(b.cols.map(c => c[0]), "head");
      if (!b.rows.length) ligne(b.cols.map((c, i) => i === 0 ? "Aucune donnée" : ""), "body");
      b.rows.forEach(r => ligne(r, "body")); if (b.total) ligne(b.total, "total"); doc.moveDown(0.6);
    }
    function kv(rows) {
      const wk = W * 0.34; doc.fontSize(9);
      for (const [k, v] of rows) {
        const hv = doc.font("Helvetica").heightOfString(txt(v), { width: W - wk - 8 }), hk = doc.font("Helvetica-Bold").heightOfString(txt(k), { width: wk - 6 }); const h = Math.max(hv, hk) + 5;
        place(h); const y = doc.y; doc.font("Helvetica-Bold").fillColor(C.gris).text(txt(k), L, y, { width: wk - 6 }); doc.font("Helvetica").fillColor(C.encre).text(txt(v), L + wk, y, { width: W - wk - 8 }); doc.x = L; doc.y = y + h;
      }
      doc.moveDown(0.4);
    }
    function encadre(texte, alerte) { doc.fontSize(8.5).font(alerte ? "Helvetica-Bold" : "Helvetica-Oblique"); const h = doc.heightOfString(txt(texte), { width: W - 16 }) + 10; place(h); const y = doc.y; doc.rect(L, y, W, h).fill(alerte ? C.fondAlerte : C.fond); doc.rect(L, y, 3, h).fill(alerte ? C.alerte : C.accent); doc.fillColor(alerte ? C.alerte : C.encre).text(txt(texte), L + 10, y + 5, { width: W - 16 }); doc.x = L; doc.y = y + h + 6; }

    for (const b of model.blocs) {
      if (b.t === "couverture") {
        doc.rect(0, 0, doc.page.width, 210).fill(C.accent);
        doc.fillColor("#ffffff").font("Helvetica").fontSize(10).text("TADAGBÉ — COURTAGE EN ASSURANCE", L, 60, { characterSpacing: 1.5 });
        doc.font("Helvetica-Bold").fontSize(24).text(txt(b.titre), L, 95, { width: W }); doc.font("Helvetica").fontSize(13).text(txt(b.sous_titre), L, 135, { width: W });
        doc.y = 250; kv(b.lignes); doc.moveDown(1); b.mentions.forEach(m => encadre(m, /FICTIVES|n'engage aucun/.test(m)));
        doc.addPage();
      } else if (b.t === "sommaire") { sommairePage = doc.bufferedPageRange().count - 1; doc.addPage(); }
      else if (b.t === "h") { place(60); doc.moveDown(0.5); toc.push({ n: b.n, texte: b.texte, page: doc.bufferedPageRange().count }); doc.font("Helvetica-Bold").fontSize(13).fillColor(C.accent).text(txt((b.n ? b.n + ". " : "") + b.texte), L, doc.y, { width: W }); doc.moveTo(L, doc.y + 2).lineTo(L + W, doc.y + 2).lineWidth(1).strokeColor(C.accent).stroke(); doc.moveDown(0.6); }
      else if (b.t === "h2") { place(40); doc.font("Helvetica-Bold").fontSize(10).fillColor(C.encre).text(txt(b.texte), L, doc.y, { width: W }); doc.moveDown(0.3); }
      else if (b.t === "p") { doc.font("Helvetica").fontSize(9).fillColor(C.encre); place(doc.heightOfString(txt(b.texte), { width: W }) > 200 ? 30 : doc.heightOfString(txt(b.texte), { width: W }) + 4); doc.text(txt(b.texte), L, doc.y, { width: W, align: "justify" }); doc.moveDown(0.5); }
      else if (b.t === "kv") kv(b.rows);
      else if (b.t === "table") table(b);
      else if (b.t === "note") encadre(b.texte, false);
      else if (b.t === "alerte") encadre(b.texte, true);
      else if (b.t === "liste") { doc.font("Helvetica").fontSize(9).fillColor(C.encre); b.items.forEach(i => { place(14); doc.text("•  " + txt(i), L + 6, doc.y, { width: W - 6 }); }); doc.moveDown(0.5); }
      else if (b.t === "signatures") {
        const colW = (W - 16) / 2; let i = 0;
        for (const s of b.blocs) { const h = 96; if (i % 2 === 0) place(h + 8); const x = L + (i % 2) * (colW + 16), y = doc.y; doc.rect(x, y, colW, h).lineWidth(0.6).strokeColor(C.ligne).stroke(); doc.font("Helvetica-Bold").fontSize(8.5).fillColor(C.accent).text(txt(s.titre), x + 6, y + 6, { width: colW - 12 }); doc.font("Helvetica").fontSize(8).fillColor(C.encre); s.lignes.forEach(l => doc.text(txt(l), x + 6, doc.y + 2, { width: colW - 12 })); doc.y = i % 2 === 0 ? y : y + h + 8; i++; }
        if (i % 2 === 1) doc.y += 104; doc.x = L;
      }
    }
    // Sommaire (page réservée), en-têtes, pieds de page et filigrane.
    const range = doc.bufferedPageRange(); const N = range.count;
    if (sommairePage !== null) {
      doc.switchToPage(sommairePage); doc.y = doc.page.margins.top; doc.font("Helvetica-Bold").fontSize(16).fillColor(C.accent).text("Sommaire", L, doc.y); doc.moveDown(0.8);
      doc.fontSize(9.5).fillColor(C.encre);
      for (const e of toc) { const y = doc.y; doc.font("Helvetica").text(txt(`${e.n ? e.n + ". " : ""}${e.texte}`), L, y, { width: W - 40 }); doc.text(String(e.page), L + W - 40, y, { width: 40, align: "right" }); doc.moveTo(L, doc.y + 1).lineTo(L + W, doc.y + 1).lineWidth(0.2).strokeColor(C.ligne).stroke(); doc.y += 4; }
    }
    const fil = model.meta.filigrane;
    for (let i = 0; i < N; i++) {
      doc.switchToPage(i); const pw = doc.page.width, ph = doc.page.height; const mb = doc.page.margins.bottom; doc.page.margins.bottom = 0;
      if (i > 0) { doc.font("Helvetica").fontSize(7.5).fillColor(C.gris).text(txt(`${model.meta.titre} — ${model.meta.numero}${model.meta.fictif ? " — DONNÉES FICTIVES" : ""}`), L, 30, { width: W, align: "left", lineBreak: false }); doc.font(fil ? "Helvetica-Bold" : "Helvetica").fillColor(fil ? "#b91c1c" : C.gris).text(txt(fil || "Tadagbé Policy Manager"), L, 30, { width: W, align: "right", lineBreak: false }); doc.moveTo(L, 44).lineTo(L + W, 44).lineWidth(0.4).strokeColor(C.ligne).stroke(); }
      doc.moveTo(L, ph - 46).lineTo(L + W, ph - 46).lineWidth(0.4).strokeColor(C.ligne).stroke();
      doc.font("Helvetica").fontSize(7).fillColor(C.gris).text(txt(model.meta.pied || ""), L, ph - 40, { width: W - 70, lineBreak: true, height: 22, ellipsis: true });
      doc.font("Helvetica-Bold").fontSize(8).text(`Page ${i + 1} / ${N}`, L + W - 70, ph - 40, { width: 70, align: "right", lineBreak: false });
      if (fil) { doc.save(); doc.rotate(-50, { origin: [pw / 2, ph / 2] }); doc.font("Helvetica-Bold").fontSize(fil.length > 18 ? 46 : 60).fillColor("#b91c1c").opacity(0.13).text(txt(fil), pw / 2 - 360, ph / 2 - 30, { width: 720, align: "center", lineBreak: false }); doc.restore(); doc.opacity(1); }
      doc.page.margins.bottom = mb;
    }
    doc.end();
  });
}
module.exports = { rendre, txt };
