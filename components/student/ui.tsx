"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { paperLabel, viewerPath } from "@/lib/papers/model";
import { getBoard, getSubject, CLASSES } from "@/lib/papers/taxonomy";
import { parseKey } from "@/lib/data/metrics";

export function Card({ children, className = "", title, action }: { children: ReactNode; className?: string; title?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold text-gray-900">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-gray-100 ${className}`} />;
}

export function EmptyState({ icon = <Inbox size={22} />, title, body, cta }: { icon?: ReactNode; title: string; body?: string; cta?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center">
      <span className="mb-2 rounded-full bg-white p-2 text-gray-400 shadow-sm">{icon}</span>
      <p className="text-sm font-semibold text-gray-800">{title}</p>
      {body && <p className="mt-1 max-w-xs text-xs text-gray-500">{body}</p>}
      {cta && (
        <Link href={cta.href} className="mt-3 rounded-lg bg-[#2f855a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#276749]">
          {cta.label}
        </Link>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center">
      <AlertTriangle size={18} className="shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-red-700 shadow-sm hover:bg-red-100">
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  );
}

export function ProgressRing({ percent, size = 128, stroke = 12, label }: { percent: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${p}% ${label ?? "complete"}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8F3EA" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2f855a" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-black text-gray-900">{p}%</span>
        {label && <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{label}</span>}
      </div>
    </div>
  );
}

export function Bar({ percent, tone = "emerald" }: { percent: number; tone?: "emerald" | "amber" | "sky" }) {
  const color = tone === "amber" ? "bg-amber-500" : tone === "sky" ? "bg-sky-500" : "bg-[#2f855a]";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
      <div className={`h-full rounded-full ${color} transition-[width] duration-700`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </div>
  );
}

/** Human label for a paper key; falls back to the raw key if it no longer parses. */
export function labelForKey(key: string) {
  const ref = parseKey(key);
  return ref ? paperLabel(ref) : key;
}

export function PaperLink({ paperKey, meta, right, className = "" }: { paperKey: string; meta?: string; right?: ReactNode; className?: string }) {
  const ref = parseKey(paperKey);
  if (!ref) return null;
  const cls = CLASSES.find((c) => c.id === ref.class)?.label ?? ref.class;
  const subj = getSubject(ref.class, ref.subject)?.name ?? ref.subject;
  const board = getBoard(ref.board)?.name ?? ref.board;
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA] text-xs font-bold text-[#2f855a]">{cls}</span>
      <div className="min-w-0 flex-1">
        <Link href={viewerPath(ref)} className="block truncate text-sm font-semibold text-gray-900 hover:text-[#2f855a]">
          {subj} · {board} {ref.year}
        </Link>
        {meta && <p className="truncate text-xs text-gray-500">{meta}</p>}
      </div>
      {right}
    </div>
  );
}

export const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 60000;
  if (diff < 1) return "just now";
  if (diff < 60) return `${Math.floor(diff)} min ago`;
  if (diff < 60 * 24) return `${Math.floor(diff / 60)} h ago`;
  if (diff < 60 * 24 * 7) return `${Math.floor(diff / 1440)} d ago`;
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};
