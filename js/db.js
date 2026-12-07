// IndexedDB wrapper — one object store per kind of data (no single blob).
// Versioning: bump DB_VERSION and add an `if (old < N)` block in onupgradeneeded.
const DB_NAME = 'plate-db';
const DB_VERSION = 1;

export const STORE_DEFS = {
  profile:   { keyPath: 'id' },
  foods:     { keyPath: 'id' },
  meals:     { keyPath: 'id' },
  schedule:  { keyPath: 'id', indexes: [{ name: 'day', keyPath: 'day' }] },
  days:      { keyPath: 'date' },          // daily completion records (history)
  purchases: { keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  settings:  { keyPath: 'key' },
};
export const STORE_NAMES = Object.keys(STORE_DEFS);

let dbPromise;
export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB is not supported in this browser.'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = req.result;
      const old = e.oldVersion;
      if (old < 1) {
        for (const [name, def] of Object.entries(STORE_DEFS)) {
          const s = d.createObjectStore(name, { keyPath: def.keyPath });
          (def.indexes || []).forEach((i) => s.createIndex(i.name, i.keyPath));
        }
      }
      // if (old < 2) { ...future migrations... }
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => d.close();
      resolve(d);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database upgrade blocked. Close other tabs of this app.'));
  });
  return dbPromise;
}

const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (t, val) => new Promise((res, rej) => { t.oncomplete = () => res(val); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Transaction aborted')); });

export const db = {
  async getAll(store) { const d = await openDB(); return wrap(d.transaction(store).objectStore(store).getAll()); },
  async get(store, key) { const d = await openDB(); return wrap(d.transaction(store).objectStore(store).get(key)); },
  async put(store, value) {
    const d = await openDB(); const t = d.transaction(store, 'readwrite');
    t.objectStore(store).put(value); return done(t, value);
  },
  async putMany(store, values) {
    const d = await openDB(); const t = d.transaction(store, 'readwrite');
    const s = t.objectStore(store); values.forEach((v) => s.put(v)); return done(t, values);
  },
  async del(store, key) {
    const d = await openDB(); const t = d.transaction(store, 'readwrite');
    t.objectStore(store).delete(key); return done(t);
  },
  async clear(store) {
    const d = await openDB(); const t = d.transaction(store, 'readwrite');
    t.objectStore(store).clear(); return done(t);
  },
  // Atomically replace the contents of the given stores: { storeName: [records] }
  async replace(data) {
    const names = Object.keys(data);
    const d = await openDB(); const t = d.transaction(names, 'readwrite');
    for (const n of names) { const s = t.objectStore(n); s.clear(); (data[n] || []).forEach((v) => s.put(v)); }
    return done(t);
  },
};

export async function exportAll() {
  const data = {};
  for (const n of STORE_NAMES) data[n] = await db.getAll(n);
  return { app: 'plate', schema: DB_VERSION, exportedAt: new Date().toISOString(), data };
}

export function validateBackup(obj) {
  if (!obj || obj.app !== 'plate' || typeof obj.data !== 'object') throw new Error('This is not a Plate backup file.');
  if (obj.schema > DB_VERSION) throw new Error('This backup was made by a newer version of the app.');
  for (const n of STORE_NAMES) if (obj.data[n] && !Array.isArray(obj.data[n])) throw new Error(`Backup is damaged (${n}).`);
  if (!Array.isArray(obj.data.foods) || !Array.isArray(obj.data.meals) || !Array.isArray(obj.data.schedule)) throw new Error('Backup is missing foods, meals or schedule.');
  return true;
}

export async function importAll(obj) {
  validateBackup(obj);
  const data = {};
  for (const n of STORE_NAMES) data[n] = obj.data[n] || [];
  await db.replace(data);
}

export async function wipeAll() {
  const data = {}; STORE_NAMES.forEach((n) => (data[n] = []));
  await db.replace(data);
}
