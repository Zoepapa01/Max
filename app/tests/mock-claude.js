// Simulation locale de window.claude (db, user, downloads, sample) pour les tests automatisés.
// Le rôle est lu dans localStorage("mock:role") : admin | commercial | lecture.
(function () {
  const KEY = "mock:store"; const role = localStorage.getItem("mock:role") || "admin";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let store = load(); const save = () => localStorage.setItem(KEY, JSON.stringify(store));
  const CONF = ["prospects", "activites", "dossiers", "audit", "sites", "photos", "meta"]; const ADMIN = ["config", "sauvegardes"];
  const canRead = col => !(role === "lecture" && CONF.includes(col)) && !(col === "sauvegardes" && role !== "admin");
  const canWrite = col => role !== "lecture" && !(ADMIN.includes(col) && role !== "admin");
  const listeners = new Set(); const notify = () => setTimeout(() => listeners.forEach(f => f()), 5);
  const err = code => Object.assign(new Error(code), { code });
  const snapDoc = (id, data) => ({ id, exists: data !== undefined, data: () => data && JSON.parse(JSON.stringify(data)), metadata: { fromCache: false, hasPendingWrites: false } });
  function docRef(path) {
    const parts = path.split("/"); const col = parts.slice(0, -1).join("/"); const id = parts[parts.length - 1];
    return { id, path,
      async get() { return snapDoc(id, canRead(col) ? (store[col] || {})[id] : undefined); },
      async set(d) { if (!canWrite(col)) throw err("invalid_argument"); (store[col] ||= {})[id] = JSON.parse(JSON.stringify(d)); save(); notify(); },
      async update(d) { if (!canWrite(col)) throw err("invalid_argument"); if (!(store[col] || {})[id]) throw err("invalid_argument"); Object.assign(store[col][id], d); save(); notify(); },
      async delete() { if (!canWrite(col)) throw err("invalid_argument"); if (store[col]) delete store[col][id]; save(); notify(); },
      onSnapshot(next) { const f = async () => next(await this.get()); listeners.add(f); f(); return () => listeners.delete(f); },
      collection(p) { return colRef(path + "/" + p); } };
  }
  function colRef(path, q = { where: [], order: null, lim: null }) {
    const run = () => {
      let docs = canRead(path) ? Object.entries(store[path] || {}).map(([id, d]) => ({ id, d })) : [];
      for (const [f, op, v] of q.where) docs = docs.filter(x => op === "==" ? x.d[f] === v : true);
      if (q.order) { const [f, dir] = q.order; docs.sort((a, b) => String(a.d[f] ?? "").localeCompare(String(b.d[f] ?? "")) * (dir === "desc" ? -1 : 1)); }
      if (q.lim) docs = docs.slice(0, q.lim);
      const ds = docs.map(x => snapDoc(x.id, x.d));
      return { docs: ds, size: ds.length, empty: !ds.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
    };
    return { path,
      where: (f, op, v) => colRef(path, { ...q, where: [...q.where, [f, op, v]] }),
      orderBy: (f, dir) => colRef(path, { ...q, order: [f, dir] }),
      limit: n => colRef(path, { ...q, lim: n }),
      async get() { return run(); },
      onSnapshot(next) { const f = () => next(run()); listeners.add(f); setTimeout(f, 10); return () => listeners.delete(f); },
      doc: id => docRef(path + "/" + (id || Math.random().toString(36).slice(2))),
      async add(d) { const r = docRef(path + "/" + Math.random().toString(36).slice(2)); await r.set(d); return r; } };
  }
  const db = { doc: docRef, collection: p => colRef(p) };
  const meId = "u_test_" + role;
  const user = { me: async () => ({ id: meId, name: role === "admin" ? "Admin Test" : role === "commercial" ? "Commercial Test" : "Lecteur Test", avatarUrl: "", color: "#888", email: null, isOwner: role === "admin", canEdit: role === "admin" }),
    canEdit: async () => role === "admin", can: async n => n === "data.write" ? role !== "lecture" : false, isOwner: async () => role === "admin", id: async () => meId,
    profiles: async ids => Object.fromEntries([].concat(ids).map(i => [i, { id: i, name: i.replace("u_test_", "Test "), avatarUrl: "", color: "#888", email: null, isMe: i === meId, guest: false, roles: null }])) };
  window.__downloads = [];
  const downloads = { save: async ({ filename, data }) => { window.__downloads.push({ filename, size: data.size ?? data.length ?? data.byteLength }); return { status: "saved" }; } };
  window.claude = { use: async n => ({ db, user, downloads }[n] ?? null) };
})();
