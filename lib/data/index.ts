"use client";

// Entry point for student data. `getRepo()` returns the repository for this browser; swap the
// backend here (localStorage → IndexedDB → API) and nothing else changes.
import { useCallback, useEffect, useRef, useState } from "react";
import { DB_NAME, DB_VERSION, LocalRepo, STORE_NAMES, STORE_SPECS } from "./local-repo";
import type { StudentRepo } from "./repo";
import { IndexedDbTables, LocalStorageTables, StorageError } from "./storage";

export type * from "./types";
export type { StudentRepo, ProfileInput } from "./repo";
export { StorageError } from "./storage";

let instance: StudentRepo | null = null;

/** Which backend this browser uses. localStorage is the default; set `ptp.student.backend=idb` to switch. */
function pickBackend() {
  if (LocalStorageTables.supported && window.localStorage.getItem("ptp.student.backend") === "idb" && IndexedDbTables.supported) {
    return new IndexedDbTables(DB_NAME, DB_VERSION, STORE_SPECS);
  }
  if (LocalStorageTables.supported) return new LocalStorageTables("ptp.student", STORE_NAMES);
  if (IndexedDbTables.supported) return new IndexedDbTables(DB_NAME, DB_VERSION, STORE_SPECS);
  throw new StorageError("This browser does not allow saving data. Enable site data / cookies and reload.");
}

/** The repository for this browser. Call only on the client. */
export function getRepo(): StudentRepo {
  return (instance ??= new LocalRepo(pickBackend()));
}

export interface QueryState<T> { data: T | undefined; loading: boolean; error: string | null; reload: () => void }

/** Read from the repo and re-read whenever it changes. Starts in `loading`; surfaces storage errors as text. */
export function useRepoQuery<T>(query: (repo: StudentRepo) => Promise<T>, deps: readonly unknown[] = []): QueryState<T> {
  const [state, setState] = useState<{ data: T | undefined; loading: boolean; error: string | null }>({ data: undefined, loading: true, error: null });
  const [tick, setTick] = useState(0);
  const queryRef = useRef(query);
  queryRef.current = query;
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    let repo: StudentRepo;
    try { repo = getRepo(); } catch (e) { setState({ data: undefined, loading: false, error: e instanceof Error ? e.message : String(e) }); return; }
    const run = () => {
      queryRef.current(repo)
        .then((v) => { if (alive) setState({ data: v, loading: false, error: null }); })
        .catch((e) => { if (alive) setState((s) => ({ data: s.data, loading: false, error: e instanceof Error ? e.message : String(e) })); });
    };
    run();
    const off = repo.subscribe(run);
    return () => { alive = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  return { ...state, reload };
}
