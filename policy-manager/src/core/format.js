/* Formatage commun (serveur + navigateur). Montants en FCFA (XOF), entiers. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.TPMFormat = factory(); })(typeof self !== "undefined" ? self : this, function () {
  const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  function nombre(n, dec = 0) {
    if (n === null || n === undefined || n === "" || isNaN(+n)) return "—";
    const x = (+n).toFixed(dec); const neg = x[0] === "-"; const [e, d] = (neg ? x.slice(1) : x).split(".");
    return (neg ? "-" : "") + grp(e) + (d ? "," + d : "");
  }
  const fcfa = n => (n === null || n === undefined || n === "" || isNaN(+n)) ? "—" : nombre(Math.round(+n)) + " FCFA";
  const pct = (n, dec = 2) => (n === null || n === undefined || n === "" || isNaN(+n)) ? "—" : nombre(+n, dec).replace(/,?0+$/, m => m.startsWith(",") ? "" : m) + " %";
  const taux = (t, u) => (t === null || t === undefined || t === "") ? "—" : nombre(+t, 4).replace(/,?0+$/, "") + (u === "pm" ? " ‰" : " %");
  const date = d => { if (!d) return "—"; const s = String(d).slice(0, 10).split("-"); return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(d); };
  return { nombre, fcfa, pct, taux, date };
});
