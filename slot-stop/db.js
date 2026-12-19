// db.js — IndexedDB（ブラウザの中にある、端末内だけのデータ保存庫）の読み書き。
// データは外部に送信しません。

let dbName = 'slot-stop';
let dbPromise = null;

// テストのときだけ、本番と別の保存庫を使うための切り替え
export function useDatabase(name) {
  closeDB();
  dbName = name;
}

export function closeDB() {
  if (dbPromise) dbPromise.then((db) => db.close()).catch(() => {});
  dbPromise = null;
}

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      // records：記録。id は自動で振られる番号
      const rs = db.createObjectStore('records', { keyPath: 'id', autoIncrement: true });
      rs.createIndex('date', 'date');
      // kv：設定やタイマーなど「名前→値」の形で入れる場所
      db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

// 1回の読み書き（トランザクション）をまとめて行う小さな道具
async function run(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = fn(store);
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addRecord(rec) {
  const { id, ...rest } = rec;
  return run('records', 'readwrite', (s) => s.add({ ...rest, createdAt: rest.createdAt || Date.now() }));
}

export function updateRecord(rec) {
  if (rec.id == null) throw new Error('id がありません');
  return run('records', 'readwrite', (s) => s.put({ ...rec, updatedAt: Date.now() }));
}

export function deleteRecord(id) {
  return run('records', 'readwrite', (s) => s.delete(id));
}

export function getRecord(id) {
  return run('records', 'readonly', (s) => s.get(id));
}

// 新しい日付順に並べて返す
export async function listRecords() {
  const all = (await run('records', 'readonly', (s) => s.getAll())) || [];
  return all.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
}

export async function getKV(key, fallback = null) {
  const row = await run('kv', 'readonly', (s) => s.get(key));
  return row ? row.value : fallback;
}

export function setKV(key, value) {
  return run('kv', 'readwrite', (s) => s.put({ key, value }));
}

export function deleteKV(key) {
  return run('kv', 'readwrite', (s) => s.delete(key));
}
