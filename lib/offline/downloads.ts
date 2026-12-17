"use client";

// The download manager: saves one paper's PDF into the Cache Storage so the service worker can
// serve it offline, and keeps a small record of what is saved in IndexedDB.
//
// Why two stores: the bytes belong in the Cache, because that is what a fetch for the same URL
// is answered from later — no blob URLs, no second copy, the viewer and the download link keep
// working unchanged. The record (title, size, date) belongs in a database, because that is what
// the manager screen lists and sorts.
//
// Downloads run one at a time. On a 2G link two parallel 4 MB files finish no sooner than one
// after the other, and a queue keeps memory on a low-end phone to a single file.
import { IDB } from "@/lib/data/idb";
import { DOWNLOADS_STORE, MAX_SAVED_PAPERS, OFFLINE_DB, OFFLINE_DB_VERSION, PAPERS_CACHE, QUOTA_CEILING } from "./constants";
import type { PaperPart } from "./parts";

export interface SavedPaper {
  /** The paper key, "class/subject/year/board". */
  id: string;
  /** Same-origin URL the bytes are cached under; a later fetch of this URL is served offline. */
  url: string;
  /**
   * Every cached URL for this paper. One entry for an ordinary paper; one per group for the few
   * the board published in parts. Older records predate this field — read it through `partsOf`.
   */
  parts?: { url: string; label?: string }[];
  title: string;
  fileName: string;
  classId: number;
  subject: string;
  year: number;
  board: string;
  size: number;
  savedAt: string;
}

export type TaskStatus = "queued" | "downloading" | "error";

export interface DownloadTask {
  id: string;
  title: string;
  status: TaskStatus;
  received: number;
  /** 0 when the server did not send a content-length. */
  total: number;
  /** Which part is in flight, for a paper published in several. 1-based; 1 of 1 for most. */
  part: number;
  partCount: number;
  error?: string;
}

export interface PaperRef {
  id: string;
  /** Every file this paper needs to be complete offline — see lib/offline/parts.ts. */
  parts: PaperPart[];
  title: string;
  fileName: string;
  classId: number;
  subject: string;
  year: number;
  board: string;
}

/** The cached URLs of a saved paper, including records written before parts existed. */
export const partsOf = (p: SavedPaper): { url: string; label?: string }[] =>
  p.parts?.length ? p.parts : [{ url: p.url }];

export class OfflineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfflineError";
  }
}

/** A real out-of-space failure, as opposed to a dropped connection or an aborted stream. */
const isQuotaError = (e: unknown): boolean =>
  e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22);

export const supportsOffline = () =>
  typeof window !== "undefined" && "caches" in window && "serviceWorker" in navigator && "indexedDB" in window;

/* ------------------------------------------------------------------ storage accounting */

export interface StorageUse {
  usage: number;
  quota: number;
  /** True when the browser does not report an estimate; the UI then hides the meter. */
  unknown: boolean;
}

export async function storageUse(): Promise<StorageUse> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return { usage: 0, quota: 0, unknown: true };
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota, unknown: quota === 0 };
  } catch {
    return { usage: 0, quota: 0, unknown: true };
  }
}

/** Ask the browser to keep this data when the device runs low. Silently ignored if refused. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ the manager */

const EVENT = "ptp-downloads-change";

class DownloadManager {
  private db = new IDB(OFFLINE_DB, OFFLINE_DB_VERSION, [{ name: DOWNLOADS_STORE, keyPath: "id" }]);
  private queue: PaperRef[] = [];
  private tasks = new Map<string, DownloadTask>();
  private controllers = new Map<string, AbortController>();
  private running = false;

  /* ---- reads ---- */

  async list(): Promise<SavedPaper[]> {
    const rows = await this.db.getAll<SavedPaper>(DOWNLOADS_STORE);
    return rows.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  async get(id: string): Promise<SavedPaper | undefined> {
    return this.db.get<SavedPaper>(DOWNLOADS_STORE, id);
  }

  activeTasks(): DownloadTask[] {
    return [...this.tasks.values()];
  }

  taskFor(id: string): DownloadTask | undefined {
    return this.tasks.get(id);
  }

  /* ---- changes ---- */

  subscribe(cb: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    window.addEventListener(EVENT, cb);
    return () => window.removeEventListener(EVENT, cb);
  }

  private notify() {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
  }

  /* ---- downloading ---- */

  /** Queue a paper. Resolves when it has been saved, or rejects with a message for the student. */
  async save(paper: PaperRef): Promise<void> {
    if (!supportsOffline()) throw new OfflineError("This browser cannot save papers for offline use.");
    if (await this.get(paper.id)) return;
    if (this.tasks.has(paper.id)) return;

    const saved = await this.list();
    if (saved.length >= MAX_SAVED_PAPERS) {
      throw new OfflineError(`You have ${MAX_SAVED_PAPERS} papers saved. Remove one before saving another.`);
    }

    this.tasks.set(paper.id, { id: paper.id, title: paper.title, status: "queued", received: 0, total: 0, part: 1, partCount: paper.parts.length });
    this.queue.push(paper);
    this.notify();
    void this.drain();

    return new Promise((resolve, reject) => {
      const settle = (off: () => void) => {
        const task = this.tasks.get(paper.id);
        if (!task) {
          off();
          resolve();
          return true;
        }
        if (task.status === "error") {
          off();
          reject(new OfflineError(task.error ?? "Download failed."));
          return true;
        }
        return false;
      };
      const off = this.subscribe(() => settle(off));
      settle(off); // in case the download finished before this listener was attached
    });
  }

  cancel(id: string) {
    this.controllers.get(id)?.abort();
    this.queue = this.queue.filter((p) => p.id !== id);
    this.tasks.delete(id);
    this.notify();
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const paper = this.queue.shift()!;
        if (!this.tasks.has(paper.id)) continue; // cancelled while queued
        try {
          await this.download(paper);
          this.tasks.delete(paper.id);
        } catch (e) {
          const task = this.tasks.get(paper.id);
          if (task) {
            // A cancel removes the task; anything still here is a real failure worth showing.
            task.status = "error";
            task.error = e instanceof Error ? e.message : "Download failed.";
          }
        }
        this.notify();
      }
    } finally {
      this.running = false;
    }
  }

  private async download(paper: PaperRef) {
    const task = this.tasks.get(paper.id)!;
    task.status = "downloading";
    this.notify();

    const controller = new AbortController();
    this.controllers.set(paper.id, controller);

    let received = 0;
    let lastPaint = 0;
    // Repainting on every chunk is wasted work on a slow phone; four times a second is plenty.
    const count = (n: number) => {
      received += n;
      task.received = received;
      const now = Date.now();
      if (now - lastPaint > 250) {
        lastPaint = now;
        this.notify();
      }
    };

    const cache = await caches.open(PAPERS_CACHE);
    const written: string[] = [];

    try {
      // Most papers are one file. The handful the board published as separate groups are saved
      // in full, one part after another, so "saved" never means "part of it is saved".
      for (const [i, part] of paper.parts.entries()) {
        task.part = i + 1;
        task.received = received;
        this.notify();
        await this.fetchPart(paper, part, { controller, cache, count, totalSoFar: received, task });
        written.push(part.url);
      }
    } catch (e) {
      // Leave nothing half-saved behind: a paper is either on the device or it is not.
      await Promise.all(written.map((u) => cache.delete(u, { ignoreSearch: true }).catch(() => false)));
      if (e instanceof DOMException && e.name === "AbortError") throw new OfflineError("Download cancelled.");
      if (e instanceof OfflineError) throw e;
      throw new OfflineError("You appear to be offline. The paper was not saved.");
    } finally {
      this.controllers.delete(paper.id);
    }

    const record: SavedPaper = {
      id: paper.id,
      url: paper.parts[0].url,
      parts: paper.parts.map(({ url, label }) => ({ url, ...(label ? { label } : {}) })),
      title: paper.title,
      fileName: paper.fileName,
      classId: paper.classId,
      subject: paper.subject,
      year: paper.year,
      board: paper.board,
      size: received,
      savedAt: new Date().toISOString(),
    };
    await this.db.put(DOWNLOADS_STORE, record);
    void requestPersistence();
  }

  /** Fetch one file and put it in the cache, reporting bytes as they arrive. */
  private async fetchPart(
    paper: PaperRef,
    part: PaperPart,
    ctx: { controller: AbortController; cache: Cache; count: (n: number) => void; totalSoFar: number; task: DownloadTask },
  ) {
    const { controller, cache, count, totalSoFar, task } = ctx;

    const res = await fetch(part.url, { signal: controller.signal, credentials: "omit" });
    if (!res.ok || !res.body) {
      throw new OfflineError(
        res.status === 504 || res.status === 502
          ? "The paper could not be fetched from its source. Try again later."
          : `Could not download this paper (${res.status}).`,
      );
    }

    const declared = Number(res.headers.get("content-length") || 0);
    // For a multi-part paper this is the total so far plus this part: enough for a sane bar.
    task.total = declared ? totalSoFar + declared : 0;
    this.notify();

    // Refuse before downloading anything if the device clearly cannot hold it.
    const use = await storageUse();
    if (!use.unknown && declared > 0 && use.usage + declared > use.quota * QUOTA_CEILING) {
      throw new OfflineError("Your device is low on storage. Remove some saved papers first.");
    }

    // Each part needs its own filename, or saving "Group II" hands the student a file named
    // after the whole paper — the same name part one already has.
    const name = part.label
      ? paper.fileName.replace(/\.pdf$/i, `_${part.label.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "")}.pdf`)
      : paper.fileName;

    const headers = {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${name}"`,
      "x-ptp-saved-at": new Date().toISOString(),
    };

    try {
      if (typeof TransformStream === "function") {
        // Hand the body to the cache as it arrives, counting bytes on the way through, so a
        // 4 MB paper is never held in the tab's memory in one piece.
        const meter = new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            count(chunk.length);
            controller.enqueue(chunk);
          },
        });
        await cache.put(part.url, new Response(res.body.pipeThrough(meter), { headers }));
      } else {
        // Older WebViews: read it into memory, then store it.
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          count(value.length);
        }
        await cache.put(part.url, new Response(new Blob(chunks as BlobPart[], { type: "application/pdf" }), { headers }));
      }
    } catch (e) {
      await cache.delete(part.url, { ignoreSearch: true }).catch(() => false);
      // A cancelled stream surfaces differently across browsers; the signal is the truth.
      if (controller.signal.aborted) throw new DOMException("aborted", "AbortError");
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      // Only a genuine quota failure should send the student off to delete things; anything
      // else here is a broken connection, and saying "out of storage" would be a wild goose chase.
      if (isQuotaError(e)) throw new OfflineError("Your device is out of storage. Remove some saved papers first.");
      throw new OfflineError("The connection dropped before the paper was saved. Try again.");
    }
  }

  /* ---- removing ---- */

  async remove(id: string): Promise<void> {
    const row = await this.get(id);
    if (row) {
      const cache = await caches.open(PAPERS_CACHE);
      await Promise.all(partsOf(row).map((part) => cache.delete(part.url, { ignoreSearch: true })));
      await this.db.delete(DOWNLOADS_STORE, id);
    }
    this.tasks.delete(id);
    this.notify();
  }

  /** Remove every saved paper and drop the cache itself, so nothing is left behind. */
  async removeAll(): Promise<void> {
    for (const task of this.tasks.keys()) this.cancel(task);
    await caches.delete(PAPERS_CACHE);
    await this.db.clear(DOWNLOADS_STORE);
    this.notify();
  }

  /**
   * Drop the pages and assets the service worker cached on its own. Saved papers are kept:
   * those were asked for, and re-downloading them on a slow link is the expensive case.
   */
  async clearBrowsingCache(): Promise<void> {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith("ptp-") && n !== PAPERS_CACHE).map((n) => caches.delete(n)));
    this.notify();
  }
}

let instance: DownloadManager | null = null;

/** The download manager for this browser. Call only on the client. */
export function downloads(): DownloadManager {
  return (instance ??= new DownloadManager());
}
