// Centralized storage service. The repository talks to `Tables`, a tiny table-shaped API with
// two backends: LocalStorageTables (default now: simple, synchronous under the hood, fine for
// preferences and a few thousand activity rows) and IndexedDbTables (for when a device's data
// outgrows the ~5 MB localStorage quota). Both keep the same shape a SQL table would have, so
// an API-backed implementation later is a third backend, not a rewrite.
import { IDB, type StoreSpec } from "./idb";

export interface Tables {
  getAll<T>(store: string): Promise<T[]>;
  getAllBy<T>(store: string, field: string, value: unknown): Promise<T[]>;
  get<T>(store: string, id: string): Promise<T | undefined>;
  put<T extends { id: string }>(store: string, value: T): Promise<void>;
  /** Write many rows with a single commit. Writing them one by one rewrites the whole
   *  localStorage table each time, which the planner's 100+ task rebuild would feel. */
  putMany<T extends { id: string }>(store: string, values: T[]): Promise<void>;
  delete(store: string, id: string): Promise<void>;
  deleteMany(store: string, ids: string[]): Promise<void>;
  /** Replace the contents of several stores at once (import / clear). */
  replaceAll(data: Record<string, unknown[]>): Promise<void>;
}

export class StorageError extends Error {
  constructor(message: string, readonly cause?: unknown) { super(message); this.name = "StorageError"; }
}

export class LocalStorageTables implements Tables {
  private cache = new Map<string, Map<string, { id: string }>>();

  constructor(private readonly prefix: string, private readonly stores: readonly string[]) {}

  static get supported() {
    try { return typeof window !== "undefined" && !!window.localStorage; } catch { return false; }
  }

  private key(store: string) { return `${this.prefix}.${store}`; }

  private table(store: string): Map<string, { id: string }> {
    if (!this.stores.includes(store)) throw new StorageError(`unknown store "${store}"`);
    let t = this.cache.get(store);
    if (!t) {
      t = new Map();
      try {
        const raw = window.localStorage.getItem(this.key(store));
        if (raw) for (const r of JSON.parse(raw) as { id: string }[]) t.set(r.id, r);
      } catch (e) {
        throw new StorageError(`stored data for "${store}" is unreadable`, e);
      }
      this.cache.set(store, t);
    }
    return t;
  }

  private flush(store: string) {
    const rows = [...this.table(store).values()];
    try {
      window.localStorage.setItem(this.key(store), JSON.stringify(rows));
    } catch (e) {
      this.cache.delete(store); // drop the unsaved in-memory change so reads stay honest
      throw new StorageError("Storage is full. Export your data from Settings, then clear old activity.", e);
    }
  }

  async getAll<T>(store: string) { return [...this.table(store).values()] as T[]; }
  async getAllBy<T>(store: string, field: string, value: unknown) { return [...this.table(store).values()].filter((r) => (r as Record<string, unknown>)[field] === value) as T[]; }
  async get<T>(store: string, id: string) { return this.table(store).get(id) as T | undefined; }
  async put<T extends { id: string }>(store: string, value: T) { this.table(store).set(value.id, value); this.flush(store); }
  async putMany<T extends { id: string }>(store: string, values: T[]) {
    if (!values.length) return;
    const t = this.table(store);
    for (const v of values) t.set(v.id, v);
    this.flush(store);
  }
  async delete(store: string, id: string) { if (this.table(store).delete(id)) this.flush(store); }
  async deleteMany(store: string, ids: string[]) {
    const t = this.table(store);
    let hit = false;
    for (const id of ids) if (t.delete(id)) hit = true;
    if (hit) this.flush(store);
  }
  async replaceAll(data: Record<string, unknown[]>) {
    for (const [store, rows] of Object.entries(data)) {
      this.cache.set(store, new Map((rows as { id: string }[]).map((r) => [r.id, r])));
      this.flush(store);
    }
  }
}

export class IndexedDbTables implements Tables {
  private db: IDB;
  constructor(name: string, version: number, specs: StoreSpec[]) { this.db = new IDB(name, version, specs); }
  static get supported() { return IDB.supported; }
  getAll<T>(store: string) { return this.db.getAll<T>(store); }
  getAllBy<T>(store: string, field: string, value: unknown) { return this.db.getAllBy<T>(store, field, value as IDBValidKey); }
  get<T>(store: string, id: string) { return this.db.get<T>(store, id); }
  async put<T extends { id: string }>(store: string, value: T) { await this.db.put(store, value); }
  putMany<T extends { id: string }>(store: string, values: T[]) { return this.db.putMany(store, values); }
  async delete(store: string, id: string) { await this.db.delete(store, id); }
  deleteMany(store: string, ids: string[]) { return this.db.deleteMany(store, ids); }
  replaceAll(data: Record<string, unknown[]>) { return this.db.replaceAll(data); }
}
