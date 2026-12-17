// Shared constants for offline support. The cache names are duplicated in public/sw.js —
// that file is plain JavaScript served as-is, so it cannot import from here. Change both.

/** Cache holding papers the student explicitly saved. Never written to by the service worker. */
export const PAPERS_CACHE = "ptp-papers-v1";

/** IndexedDB holding what was saved, and when. The bytes live in PAPERS_CACHE. */
export const OFFLINE_DB = "paktestpro-offline";
export const OFFLINE_DB_VERSION = 1;
export const DOWNLOADS_STORE = "downloads";

/** Stop accepting downloads once the origin is using this share of its quota. */
export const QUOTA_CEILING = 0.8;

/** Papers kept at once. A guard rail against filling a low-end device, not a licence limit. */
export const MAX_SAVED_PAPERS = 60;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
