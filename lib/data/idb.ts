// Minimal promise wrapper over IndexedDB. No dependencies; only what the repository needs.
export interface StoreSpec { name: string; keyPath: string; indexes?: { name: string; keyPath: string | string[]; unique?: boolean }[] }

export class IDB {
  private db: IDBDatabase | null = null;
  private opening: Promise<IDBDatabase> | null = null;

  constructor(private readonly name: string, private readonly version: number, private readonly stores: StoreSpec[]) {}

  static get supported() { return typeof indexedDB !== "undefined"; }

  private open(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);
    if (this.opening) return this.opening;
    this.opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, this.version);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of this.stores) {
          const store = db.objectStoreNames.contains(s.name) ? req.transaction!.objectStore(s.name) : db.createObjectStore(s.name, { keyPath: s.keyPath });
          for (const ix of s.indexes ?? []) if (!store.indexNames.contains(ix.name)) store.createIndex(ix.name, ix.keyPath, { unique: ix.unique ?? false });
        }
      };
      req.onsuccess = () => { this.db = req.result; this.db.onversionchange = () => { this.db?.close(); this.db = null; }; resolve(this.db); };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("IndexedDB upgrade blocked by another tab"));
    });
    return this.opening;
  }

  private async run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  get<T>(store: string, key: IDBValidKey) { return this.run<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>); }
  getAll<T>(store: string) { return this.run<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>); }
  getAllBy<T>(store: string, index: string, value: IDBValidKey) { return this.run<T[]>(store, "readonly", (s) => s.index(index).getAll(value) as IDBRequest<T[]>); }
  put<T>(store: string, value: T) { return this.run<IDBValidKey>(store, "readwrite", (s) => s.put(value)); }
  delete(store: string, key: IDBValidKey) { return this.run<undefined>(store, "readwrite", (s) => s.delete(key)); }
  clear(store: string) { return this.run<undefined>(store, "readwrite", (s) => s.clear()); }

  /** Write or delete many rows of one store in a single transaction. */
  private batch(store: string, fn: (s: IDBObjectStore) => void): Promise<void> {
    return this.open().then((db) => new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      fn(tx.objectStore(store));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  }

  putMany<T>(store: string, values: T[]): Promise<void> {
    if (!values.length) return Promise.resolve();
    return this.batch(store, (s) => { for (const v of values) s.put(v); });
  }

  deleteMany(store: string, keys: IDBValidKey[]): Promise<void> {
    if (!keys.length) return Promise.resolve();
    return this.batch(store, (s) => { for (const k of keys) s.delete(k); });
  }

  /** Replace the contents of several stores atomically (used by import). */
  async replaceAll(data: Record<string, unknown[]>): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const names = Object.keys(data);
      const tx = db.transaction(names, "readwrite");
      for (const n of names) { const s = tx.objectStore(n); s.clear(); for (const v of data[n]) s.put(v); }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}
