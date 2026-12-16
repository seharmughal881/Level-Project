"use client";

/**
 * Client-side persistence for the admin portal (localStorage).
 * There is no backend yet; everything an institute does in the portal is kept
 * in the browser so the UI is fully functional. Swap these functions for API
 * calls when a server exists – components only use this module.
 */
import { useSyncExternalStore } from "react";

export interface Account {
  email: string;
  password: string;
  institute: string;
  address: string;
  phone: string;
  validTill: string; // ISO date
}

export interface SubUser {
  id: string;
  fullName: string;
  contact: string;
  email: string;
  password: string;
  createdDate: string; // ISO
  status: "Active" | "Inactive";
}

export interface SavedPaperItem {
  class: number;
  subject: string;
  year: number;
  board: string;
  url: string;
}

export interface SavedPaper {
  id: string;
  paperName: string;
  examName: string;
  classId: number;
  subject: string;
  items: SavedPaperItem[];
  createdAt: string; // ISO
  createdBy: string;
}

export interface Activity {
  id: string;
  at: string; // ISO
  user: string;
  action: string;
  detail?: string;
}

export interface Session {
  email: string;
  name: string;
  role: "admin" | "subuser";
  at: string;
}

export interface Snapshot {
  ready: boolean;
  session: Session | null;
  account: Account;
  subUsers: SubUser[];
  savedPapers: SavedPaper[];
  activities: Activity[];
}

export const DEMO_ACCOUNT: Account = {
  email: "admin@paktestpro.com",
  password: "admin123",
  institute: "IT Skill College and Academy",
  address: "Sher Shah Road, Badami Bagh, Lahore",
  phone: "0306-4869689",
  validTill: "2027-04-01",
};

const KEYS = {
  account: "ptp.account",
  session: "ptp.session",
  subUsers: "ptp.subusers",
  savedPapers: "ptp.savedpapers",
  activities: "ptp.activities",
} as const;

const EVENT = "ptp-store-change";
const isBrowser = typeof window !== "undefined";

function read<T>(key: string, fallback: T): T {
  if (!isBrowser) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  if (!isBrowser) return;
  window.localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(EVENT));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------- snapshot / subscription ----------
const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  session: null,
  account: DEMO_ACCOUNT,
  subUsers: [],
  savedPapers: [],
  activities: [],
};

let cached: Snapshot | null = null;

function buildSnapshot(): Snapshot {
  return {
    ready: true,
    session: read<Session | null>(KEYS.session, null),
    account: read<Account>(KEYS.account, DEMO_ACCOUNT),
    subUsers: read<SubUser[]>(KEYS.subUsers, []),
    savedPapers: read<SavedPaper[]>(KEYS.savedPapers, []),
    activities: read<Activity[]>(KEYS.activities, []),
  };
}

function getSnapshot(): Snapshot {
  if (!cached) cached = buildSnapshot();
  return cached;
}

function subscribe(cb: () => void) {
  const handler = () => { cached = null; cb(); };
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** React hook: live view of everything in the store. `ready` is false during SSR / first paint. */
export function useStore(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

// ---------- activity log ----------
export function logActivity(action: string, detail?: string) {
  const session = read<Session | null>(KEYS.session, null);
  const list = read<Activity[]>(KEYS.activities, []);
  list.unshift({ id: uid(), at: new Date().toISOString(), user: session?.name ?? "System", action, detail });
  write(KEYS.activities, list.slice(0, 500));
}

export function clearActivities() {
  write(KEYS.activities, []);
}

// ---------- auth ----------
export function getSession(): Session | null {
  return read<Session | null>(KEYS.session, null);
}

export function login(email: string, password: string): { ok: true; session: Session } | { ok: false; error: string } {
  const e = email.trim().toLowerCase();
  const account = read<Account>(KEYS.account, DEMO_ACCOUNT);
  let session: Session | null = null;

  if (e === account.email.toLowerCase() && password === account.password) {
    session = { email: account.email, name: "Administrator", role: "admin", at: new Date().toISOString() };
  } else {
    const sub = read<SubUser[]>(KEYS.subUsers, []).find((u) => u.email.toLowerCase() === e);
    if (sub && sub.password === password) {
      if (sub.status !== "Active") return { ok: false, error: "This sub-user account is inactive. Ask your administrator." };
      session = { email: sub.email, name: sub.fullName, role: "subuser", at: new Date().toISOString() };
    }
  }

  if (!session) return { ok: false, error: "Incorrect email or password." };
  write(KEYS.session, session);
  logActivity("Logged in");
  return { ok: true, session };
}

export function logout() {
  logActivity("Logged out");
  write(KEYS.session, null);
}

export function changePassword(current: string, next: string): { ok: boolean; error?: string } {
  const session = getSession();
  if (!session) return { ok: false, error: "Not logged in." };
  if (next.length < 6) return { ok: false, error: "New password must be at least 6 characters." };
  if (session.role === "admin") {
    const account = read<Account>(KEYS.account, DEMO_ACCOUNT);
    if (account.password !== current) return { ok: false, error: "Current password is incorrect." };
    write(KEYS.account, { ...account, password: next });
  } else {
    const list = read<SubUser[]>(KEYS.subUsers, []);
    const idx = list.findIndex((u) => u.email === session.email);
    if (idx < 0 || list[idx].password !== current) return { ok: false, error: "Current password is incorrect." };
    list[idx] = { ...list[idx], password: next };
    write(KEYS.subUsers, list);
  }
  logActivity("Changed password");
  return { ok: true };
}

export function updateAccount(patch: Partial<Omit<Account, "password">>) {
  const account = read<Account>(KEYS.account, DEMO_ACCOUNT);
  write(KEYS.account, { ...account, ...patch });
  logActivity("Updated account settings");
}

// ---------- sub users ----------
export function addSubUser(data: Omit<SubUser, "id" | "createdDate">): { ok: boolean; error?: string } {
  const list = read<SubUser[]>(KEYS.subUsers, []);
  const account = read<Account>(KEYS.account, DEMO_ACCOUNT);
  const e = data.email.trim().toLowerCase();
  if (e === account.email.toLowerCase() || list.some((u) => u.email.toLowerCase() === e)) {
    return { ok: false, error: "A user with this email already exists." };
  }
  list.push({ ...data, email: data.email.trim(), id: uid(), createdDate: new Date().toISOString() });
  write(KEYS.subUsers, list);
  logActivity("Added sub user", data.fullName);
  return { ok: true };
}

export function updateSubUser(id: string, patch: Partial<Omit<SubUser, "id" | "createdDate">>) {
  const list = read<SubUser[]>(KEYS.subUsers, []);
  const idx = list.findIndex((u) => u.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], ...patch };
  write(KEYS.subUsers, list);
  logActivity("Updated sub user", list[idx].fullName);
}

export function deleteSubUser(id: string) {
  const list = read<SubUser[]>(KEYS.subUsers, []);
  const victim = list.find((u) => u.id === id);
  write(KEYS.subUsers, list.filter((u) => u.id !== id));
  if (victim) logActivity("Deleted sub user", victim.fullName);
}

// ---------- saved papers ----------
export function savePaper(data: Omit<SavedPaper, "id" | "createdAt" | "createdBy">): SavedPaper {
  const session = getSession();
  const list = read<SavedPaper[]>(KEYS.savedPapers, []);
  const paper: SavedPaper = { ...data, id: uid(), createdAt: new Date().toISOString(), createdBy: session?.name ?? "Guest" };
  list.unshift(paper);
  write(KEYS.savedPapers, list);
  logActivity("Saved paper", `${paper.paperName} (${paper.items.length} file${paper.items.length === 1 ? "" : "s"})`);
  return paper;
}

export function deleteSavedPaper(id: string) {
  const list = read<SavedPaper[]>(KEYS.savedPapers, []);
  const victim = list.find((p) => p.id === id);
  write(KEYS.savedPapers, list.filter((p) => p.id !== id));
  if (victim) logActivity("Deleted saved paper", victim.paperName);
}

export function renameSavedPaper(id: string, paperName: string, examName: string) {
  const list = read<SavedPaper[]>(KEYS.savedPapers, []);
  const idx = list.findIndex((p) => p.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], paperName, examName };
  write(KEYS.savedPapers, list);
  logActivity("Renamed saved paper", paperName);
}

// ---------- formatting helpers ----------
export function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function fmtDay(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
