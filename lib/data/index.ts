"use client";

// Entry point for student data. Swap `LocalRepo` for an API-backed implementation here
// when a backend exists; nothing else changes.
import { useEffect, useState } from "react";
import { IDB } from "./idb";
import { LocalRepo } from "./local-repo";
import type { StudentRepo } from "./repo";

export type * from "./types";
export type { StudentRepo } from "./repo";

let instance: StudentRepo | null = null;

/** The repository for this browser. Call only on the client. */
export function getRepo(): StudentRepo {
  if (!IDB.supported) throw new Error("This browser does not support offline storage.");
  return (instance ??= new LocalRepo());
}

/** Read something from the repo and re-read it whenever the repo changes. `undefined` until the first read lands. */
export function useRepoQuery<T>(query: (repo: StudentRepo) => Promise<T>, deps: readonly unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    if (!IDB.supported) return;
    const repo = getRepo();
    let alive = true;
    const run = () => { query(repo).then((v) => { if (alive) setValue(v); }).catch(() => { if (alive) setValue(undefined); }); };
    run();
    const off = repo.subscribe(run);
    return () => { alive = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
