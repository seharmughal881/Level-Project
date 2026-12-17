"use client";

import type { StudentProfile } from "@/lib/data";
import type { PlannerData } from "@/lib/planner";
import type { PlannerActions } from "./actions";

export const PLANNER_VIEWS = ["today", "calendar", "syllabus", "revision", "progress", "settings"] as const;
export type PlannerView = (typeof PLANNER_VIEWS)[number];

/** What every planner view is handed: the plan's rows, the writes, and navigation. */
export interface PlannerViewProps {
  profile: StudentProfile;
  data: PlannerData;
  actions: PlannerActions;
  go: (view: PlannerView) => void;
  /** Short confirmation shown under the planner's sub-navigation. */
  notify: (message: string) => void;
  busy: boolean;
  run: (work: () => Promise<unknown>, message?: string) => void;
}
