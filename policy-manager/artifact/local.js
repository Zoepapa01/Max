/* Version navigateur (artifact claude.ai) : le même code métier (src/) s'exécute dans la page.
   - SQLite : sql.js (build asm.js) ; la base est enregistrée dans la base partagée de l'artifact (capacité « db »), découpée en morceaux.
   - PDF : pdfkit (build navigateur) ; téléchargements via la capacité « downloads ».
   - Les appels fetch("/api/...") de l'interface sont servis localement par src/routes.js. */
/* global initSqlJs, PDFDocument, __MODULES */
(function () {
  "use strict";
  /* ---------- Petites bibliothèques de remplacement des modules Node.js ---------- */
  function sha256Octets(m) {
    const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const l = m.length, nb = ((l + 9 + 63) >> 6) << 6, p = new Uint8Array(nb); p.set(m); p[l] = 0x80;
    const dv = new DataView(p.buffer); dv.setUint32(nb - 4, (l * 8) >>> 0); dv.setUint32(nb - 8, Math.floor(l / 0x20000000));
    const w = new Uint32Array(64); const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < nb; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0; h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return [...H].map(x => x.toString(16).padStart(8, "0")).join("");
  }
  const enc = new TextEncoder();
  const sha256 = x => sha256Octets(typeof x === "string" ? enc.encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x));
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const deb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const aleatoire = n => crypto.getRandomValues(new Uint8Array(n));
  const jeton = () => b64(aleatoire(32)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const SHIMS = {
    fs: { existsSync: () => false, mkdirSync() {}, writeFileSync() {}, readFileSync() { throw new Error("fs indisponible"); }, statSync: () => ({ size: 0, isDirectory: () => false }), readdirSync: () => [] },
    path: { join: (...a) => a.filter(Boolean).join("/").replace(/\/+/g, "/"), resolve: (...a) => a.filter(Boolean).join("/"), dirname: p => String(p).replace(/\/[^/]*$/, ""), basename: p => String(p).split("/").pop(), normalize: p => p, extname: p => (String(p).match(/\.[^./]*$/) || [""])[0] },
    crypto: { randomBytes: n => { const u = aleatoire(n); return { toString: e => e === "hex" ? [...u].map(x => x.toString(16).padStart(2, "0")).join("") : b64(u).replace(/\+/g, e === "base64url" ? "-" : "+").replace(/\//g, e === "base64url" ? "_" : "/").replace(/=+$/, e === "base64url" ? "" : "$&") }; },
      createHash: () => { let d = null; return { update(x) { d = x; return this; }, digest: () => sha256(d) }; } },
    pdfkit: null, // résolu à l'exécution (window.PDFDocument)
    "node:sqlite": {
      DatabaseSync: class {
        constructor() { this.d = window.__TPM_OCTETS ? new window.__SQL.Database(window.__TPM_OCTETS) : new window.__SQL.Database(); window.__TPM_BASE = this; }
        exec(sql) { this.d.exec(String(sql).replace(/PRAGMA journal_mode\s*=\s*WAL;?/i, "")); }
        prepare(sql) {
          const d = this.d; const norm = a => a.map(v => v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "bigint" ? Number(v) : v);
          const avec = (a, fn) => { const st = d.prepare(sql); try { st.bind(norm(a)); return fn(st); } finally { st.free(); } };
          return {
            get: (...a) => avec(a, st => st.step() ? st.getAsObject() : undefined),
            all: (...a) => avec(a, st => { const r = []; while (st.step()) r.push(st.getAsObject()); return r; }),
            run: (...a) => { avec(a, st => st.step()); return { changes: d.getRowsModified(), lastInsertRowid: d.exec("SELECT last_insert_rowid()")[0].values[0][0] }; }
          };
        }
        close() {}
        exporter() { const o = this.d.export(); this.d.exec("PRAGMA foreign_keys = ON;"); return o; }
      }
    },
    // Mots de passe : empreinte SHA-256 salée (version de démonstration navigateur). Le serveur utilise scrypt et le chiffrement AES-256-GCM.
    "./securite": {
      hashPassword: pw => { const sel = b64(aleatoire(16)); return `sha256$${sel}$${sha256(sel + ":" + pw)}`; },
      verifyPassword: (pw, st) => { const [alg, sel, h] = String(st).split("$"); return alg === "sha256" && sha256(sel + ":" + pw) === h; },
      politiqueMotDePasse: pw => { const e = []; pw = pw || ""; if (pw.length < 10) e.push("10 caractères minimum"); if (!/[A-Z]/.test(pw)) e.push("une majuscule"); if (!/[a-z]/.test(pw)) e.push("une minuscule"); if (!/\d/.test(pw)) e.push("un chiffre"); return e; },
      token: jeton, sha256, chiffrer: v => v ?? null, dechiffrer: v => v
    }
  };
  window.process = window.process || { env: { TPM_ENV: "test" } };

  /* ---------- Chargeur CommonJS minimal pour les modules de src/ ---------- */
  const cache = {};
  function resoudre(depuis, nom) {
    const base = depuis.split("/").slice(0, -1);
    for (const part of nom.split("/")) { if (part === "..") base.pop(); else if (part !== ".") base.push(part); }
    const p = base.join("/");
    for (const c of [p, p + ".js", p + "/index.js"]) if (__MODULES[c]) return c;
    throw new Error("Module introuvable : " + nom + " depuis " + depuis);
  }
  function exiger(depuis) {
    return nom => {
      if (nom === "pdfkit") return window.PDFDocument;
      if (Object.prototype.hasOwnProperty.call(SHIMS, nom) && (nom !== "./securite")) return SHIMS[nom];
      if (nom === "./securite" || nom === "../securite") return SHIMS["./securite"];
      const cle = resoudre(depuis, nom);
      if (!cache[cle]) { const module = { exports: {} }; cache[cle] = module; __MODULES[cle](module, module.exports, exiger(cle), "/" + cle.split("/").slice(0, -1).join("/"), "/" + cle); }
      return cache[cle].exports;
    };
  }
  const req = exiger("src/index.js");

  /* ---------- Stockage dans la base de l'artifact ---------- */
  const MORCEAU = 200000; let STORE = null, manifeste = null, enCours = false, encore = false, minuterie = null, etatStockage = "chargement";
  function badge(texte, cls) { let b = document.getElementById("tpm-stockage"); if (!b) { b = document.createElement("div"); b.id = "tpm-stockage"; document.body.appendChild(b); } b.className = cls || ""; b.textContent = texte; }
  function planifier() { clearTimeout(minuterie); minuterie = setTimeout(sauver, 600); badge("Modifications en attente…", "attente"); }
  async function sauver() {
    if (!STORE) { badge("Démonstration : les données ne sont pas enregistrées ici", "erreur"); return; }
    if (enCours) { encore = true; return; } enCours = true; badge("Enregistrement…", "attente");
    try {
      const octets = window.__TPM_BASE.exporter(); const txt = b64(octets); const gen = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const n = Math.ceil(txt.length / MORCEAU) || 1;
      for (let i = 0; i < n; i++) await STORE.doc(`stockage/m-${gen}-${i}`).set({ d: txt.slice(i * MORCEAU, (i + 1) * MORCEAU) });
      const prec = manifeste; manifeste = { gen, n, taille: octets.length, maj: new Date().toISOString(), format: "sqlite-base64-v1" };
      await STORE.doc("stockage/manifeste").set(manifeste);
      if (prec && prec.gen !== gen) for (let i = 0; i < prec.n; i++) await STORE.doc(`stockage/m-${prec.gen}-${i}`).delete().catch(() => {});
      badge("Enregistré ✓", "ok");
    } catch (e) { console.error(e); badge("Échec de l'enregistrement : " + (e.code || e.message || "erreur") + ". Vos dernières modifications ne sont pas sauvegardées.", "erreur"); }
    finally { enCours = false; if (encore) { encore = false; sauver(); } }
  }
  async function charger() {
    const avecDelai = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error("délai dépassé")), ms))]);
    try { STORE = window.claude && window.claude.use ? await window.claude.use("db") : null; } catch { STORE = null; }
    if (!STORE) return null;
    const m = await avecDelai(STORE.doc("stockage/manifeste").get(), 15000);
    if (!m.exists) return null;
    manifeste = m.data(); const parts = [];
    for (let i = 0; i < manifeste.n; i++) { const c = await avecDelai(STORE.doc(`stockage/m-${manifeste.gen}-${i}`).get(), 15000); if (!c.exists) throw new Error("morceau manquant"); parts.push(c.data().d); }
    return deb64(parts.join(""));
  }

  let JETON = null; try { JETON = sessionStorage.getItem("tpm_jeton"); } catch {}
  const memoriser = t => { JETON = t; try { if (t) sessionStorage.setItem("tpm_jeton", t); else sessionStorage.removeItem("tpm_jeton"); } catch {} };
  let API, S, cfg;
  const PRET = (async () => {
    window.__SQL = await initSqlJs();
    let octets = null, erreurChargement = null;
    try { octets = await charger(); } catch (e) { erreurChargement = e; }
    window.__TPM_OCTETS = octets;
    cfg = req("./config"); const db = req("./db"); const seed = req("./seed"); S = req("./services"); API = req("./routes");
    db.ouvrir(":memory:"); seed.reference();
    if (!octets) { if (erreurChargement) { STORE = null; badge("Données enregistrées inaccessibles (" + erreurChargement.message + ") : session de démonstration non enregistrée.", "erreur"); } else { seed.demo(); if (STORE) await sauver(); else badge("Démonstration : les données ne sont pas enregistrées ici", "erreur"); } }
    else badge("Enregistré ✓", "ok");
  })();

  const reponse = (status, corps, type) => new Response(corps instanceof Uint8Array || typeof corps === "string" ? corps : JSON.stringify(corps), { status, headers: { "Content-Type": type || "application/json; charset=utf-8" } });
  async function traiter(method, url, corps, entetes) {
    await PRET;
    const u = new URL(url, "https://local.invalid"); const chemin = decodeURIComponent(u.pathname); const query = Object.fromEntries(u.searchParams);
    let sortie;
    try {
      const body = corps ? JSON.parse(corps) : {};
      if (chemin === "/api/auth/login" && method === "POST") { const r = API.connexion(body, "navigateur"); memoriser(r.jeton); sortie = reponse(200, r.reponse); }
      else {
        const user = API.session(JETON); if (!user) throw new S.Erreur(401, "Session expirée ou absente. Veuillez vous connecter.");
        if (chemin === "/api/admin/sauvegarde") sortie = reponse(200, { fichier: "Enregistrement automatique dans l'artifact", taille: manifeste ? manifeste.taille : 0 });
        else if (chemin === "/api/admin/sauvegardes") sortie = reponse(200, manifeste ? [{ fichier: `Base enregistrée le ${manifeste.maj.replace("T", " ").slice(0, 16)} (automatique)`, taille: manifeste.taille }] : []);
        else {
          const out = await API.executer(user, method, chemin, query, body, (entetes || {})["X-CSRF-Token"]);
          if (out.__deconnexion) { memoriser(null); sortie = reponse(200, { ok: true }); }
          else if (out.__html) sortie = reponse(200, out.__html, "text/html; charset=utf-8");
          else if (out.__fichier) sortie = reponse(200, out.__fichier.contenu, out.__fichier.mime);
          else sortie = reponse(200, out);
        }
      }
    } catch (e) {
      if (!(e instanceof S.Erreur)) { console.error(e); e = new S.Erreur(500, "Erreur interne : " + e.message); }
      sortie = reponse(e.status, { erreur: e.message, details: e.details });
    }
    if (method !== "GET") planifier();
    return sortie;
  }
  const fetchReel = window.fetch.bind(window);
  window.fetch = (entree, opts = {}) => {
    const url = typeof entree === "string" ? entree : entree.url;
    if (!url.startsWith("/api/")) return fetchReel(entree, opts);
    return traiter((opts.method || "GET").toUpperCase(), url, opts.body, opts.headers);
  };

  const CLE_PROFIL = "tpm_profil";
  window.TPM_LOCAL = {
    async profils() { await PRET; return req("./db").all("SELECT login, nom, role FROM utilisateurs WHERE actif=1 ORDER BY CASE role WHEN 'commercial' THEN 1 WHEN 'gestionnaire' THEN 2 WHEN 'validateur' THEN 3 WHEN 'technique' THEN 4 WHEN 'administrateur' THEN 5 ELSE 6 END, nom"); },
    // Entrée sans code : ouvre une session pour le profil choisi (le lien de l'artifact est déjà privé).
    async entrer(login) {
      await PRET; const db = req("./db"); const sec = SHIMS["./securite"];
      const u = db.one("SELECT * FROM utilisateurs WHERE login=? AND actif=1", login); if (!u) throw new Error("Profil introuvable.");
      db.run("UPDATE utilisateurs SET doit_changer=0, echecs=0, bloque_jusqua=NULL WHERE id=?", u.id);
      const t = sec.token(), csrf = sec.token(); db.run("INSERT INTO sessions(jeton_hash, utilisateur_id, csrf, expire_le) VALUES (?,?,?,?)", sec.sha256(t), u.id, csrf, new Date(Date.now() + 30 * 864e5).toISOString());
      S.audit(u, "connexion.sans_code", "utilisateur", u.id); memoriser(t); try { localStorage.setItem(CLE_PROFIL, login); } catch {}
      planifier();
      return { utilisateur: { id: u.id, login: u.login, nom: u.nom, role: u.role, compagnie_id: u.compagnie_id, doit_changer: false }, csrf, environnement: cfg.ENV };
    },
    dernierProfil() { try { return localStorage.getItem(CLE_PROFIL); } catch { return null; } },
    oublierProfil() { try { localStorage.removeItem(CLE_PROFIL); } catch {} },
    texte: async url => (await traiter("GET", url)).text(),
    async telecharger(id) {
      const r = await traiter("GET", `/api/documents/${id}/telecharger`); if (!r.ok) throw new Error((await r.json()).erreur);
      const doc = req("./db").one("SELECT nom_fichier, format FROM documents WHERE id=?", id);
      // Le format Word est un document HTML Office : enregistré en .html (ouvrable dans Word) car l'extension .doc n'est pas autorisée ici.
      const nom = doc.format === "doc" ? doc.nom_fichier.replace(/\.doc$/, "-word.html") : doc.nom_fichier;
      const dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
      if (!dl) throw new Error("Le téléchargement n'est pas disponible dans cette vue. Ouvrez l'artifact dans claude.ai.");
      try { await dl.save({ filename: nom, data: new Uint8Array(await r.arrayBuffer()) }); }
      catch (e) { if (e && e.code === "declined") return; throw new Error("Téléchargement impossible : " + ((e && e.message) || e)); }
    }
  };
})();
