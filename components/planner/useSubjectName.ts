"use client";

import { useCallback } from "react";
import { getSubject, type ClassId } from "@/lib/papers/taxonomy";

/** Display name for a subject slug within the student's class; the slug itself as a fallback. */
export function useSubjectName(classId: ClassId | undefined) {
  return useCallback((slug?: string) => (slug ? (classId && getSubject(classId, slug)?.name) || slug : "—"), [classId]);
}
