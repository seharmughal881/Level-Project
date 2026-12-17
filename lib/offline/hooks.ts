"use client";

// Small client hooks for offline state. Each one subscribes to a browser event rather than
// polling, so an idle tab on a cheap phone costs nothing.
import { useCallback, useEffect, useRef, useState } from "react";
import { downloads, storageUse, type DownloadTask, type SavedPaper, type StorageUse } from "./downloads";

/**
 * Whether the browser believes it is online, plus a flag for the moment it comes back, so the
 * UI can show "Back online" briefly instead of a permanent badge.
 *
 * Starts as `true` on the server and before hydration: an offline bar that flashes on every
 * page load would be worse than one that appears a frame late.
 */
export function useOnline(): { online: boolean; justReconnected: boolean } {
  const [online, setOnline] = useState(true);
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    const sync = () => {
      const now = navigator.onLine;
      setOnline(now);
      if (!now) {
        wasOffline.current = true;
        setJustReconnected(false);
      } else if (wasOffline.current) {
        wasOffline.current = false;
        setJustReconnected(true);
      }
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (!justReconnected) return;
    const t = setTimeout(() => setJustReconnected(false), 4000);
    return () => clearTimeout(t);
  }, [justReconnected]);

  return { online, justReconnected };
}

export interface DownloadsState {
  saved: SavedPaper[];
  tasks: DownloadTask[];
  storage: StorageUse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/** The saved-papers list and any download in flight, kept in step with the manager. */
export function useDownloads(): DownloadsState {
  const [state, setState] = useState<Omit<DownloadsState, "reload">>({
    saved: [],
    tasks: [],
    storage: null,
    loading: true,
    error: null,
  });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    const manager = downloads();
    const read = async () => {
      try {
        const [saved, storage] = await Promise.all([manager.list(), storageUse()]);
        if (alive) setState({ saved, tasks: manager.activeTasks(), storage, loading: false, error: null });
      } catch (e) {
        if (alive) {
          setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "Could not read saved papers." }));
        }
      }
    };
    void read();
    const off = manager.subscribe(() => void read());
    return () => {
      alive = false;
      off();
    };
  }, [tick]);

  return { ...state, reload };
}

/** Whether one paper is saved on this device, and the task downloading it if there is one. */
export function useSavedPaper(paperKey: string): { saved: SavedPaper | null; task: DownloadTask | null; loading: boolean } {
  const [state, setState] = useState<{ saved: SavedPaper | null; task: DownloadTask | null; loading: boolean }>({
    saved: null,
    task: null,
    loading: true,
  });

  useEffect(() => {
    let alive = true;
    const manager = downloads();
    const read = async () => {
      try {
        const saved = (await manager.get(paperKey)) ?? null;
        if (alive) setState({ saved, task: manager.taskFor(paperKey) ?? null, loading: false });
      } catch {
        if (alive) setState({ saved: null, task: null, loading: false });
      }
    };
    void read();
    const off = manager.subscribe(() => void read());
    return () => {
      alive = false;
      off();
    };
  }, [paperKey]);

  return state;
}
