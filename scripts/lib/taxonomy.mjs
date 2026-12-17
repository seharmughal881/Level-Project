// Loads lib/papers/taxonomy.ts into plain JS so the Node scripts stay dependency-free
// and never drift from what the site itself uses.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function loadTaxonomy() {
  const src = fs.readFileSync(path.join(ROOT, "lib", "papers", "taxonomy.ts"), "utf8");
  const js = src
    .replace(/^export type [^\n]*\n/gm, "")
    .replace(/^export interface [\s\S]*?^\}\n/gm, "")
    .replace(/: Record<ClassId, Subject\[\]>/g, "")
    .replace(/: \{ id: ClassId; [^\]]*\}\[\]/g, "")
    .replace(/: Board\[\]/g, "")
    .replace(/: Subject\[\]/g, "")
    .replace(/: number\[\]/g, "")
    .replace(/\(v: unknown\): v is ClassId/g, "(v)")
    .replace(/\(v: string \| number\): ClassId \| null/g, "(v)")
    .replace(/\(id: ClassId\)/g, "(id)")
    .replace(/\(id: ClassId, slug: string\): Subject \| undefined/g, "(id, slug)")
    .replace(/\(slug: string\): Board \| undefined/g, "(slug)")
    .replace(/\(name: string\): string \| null/g, "(name)")
    .replace(/\)!;/g, ");")
    .replace(/^export /gm, "");
  const mod = {};
  new Function(
    "mod",
    js + "\nObject.assign(mod,{CLASSES,BOARDS,SUBJECTS,YEARS,FIRST_YEAR,LAST_YEAR,boardSlugFromName,parseClassId});",
  )(mod);
  return mod;
}

/** Resolve a subject given as slug, display name or Urdu name to its taxonomy slug. */
export function subjectSlug(taxonomy, classId, raw) {
  const list = taxonomy.SUBJECTS[classId];
  if (!list || raw == null) return null;
  const r = String(raw).trim().toLowerCase();
  const squash = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
  const hit =
    list.find((s) => s.slug === r) ||
    list.find((s) => s.name.toLowerCase() === r) ||
    list.find((s) => s.urdu && s.urdu === String(raw).trim()) ||
    list.find((s) => squash(s.name) === squash(r)) ||
    list.find((s) => squash(s.slug) === squash(r));
  return hit ? hit.slug : null;
}
