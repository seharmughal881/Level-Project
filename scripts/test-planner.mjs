// Unit tests for lib/planner — the framework-free scheduling and progress core.
// No test runner and no new dependencies: the TypeScript already in devDependencies transpiles
// each module (types stripped, no type-checking — `npx tsc --noEmit` covers that), the output
// goes to a temp folder, and the assertions run against it. `npm run test:planner`.
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["dates", "schedule", "progress", "syllabus", "index"];

const out = mkdtempSync(join(tmpdir(), "planner-test-"));
mkdirSync(join(out, "planner"), { recursive: true });
for (const f of FILES) {
  const src = readFileSync(join(ROOT, "lib", "planner", `${f}.ts`), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: `${f}.ts`,
  }).outputText;
  writeFileSync(join(out, "planner", `${f}.js`), js);
}
const P = require(join(out, "planner", "index.js"));

/* ---- tiny assertion helpers ---- */
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) { passed++; console.log(`  ok   ${msg}`); } else { failed++; console.log(`  FAIL ${msg}`); } };
const eq = (a, b, msg) => ok(a === b, `${msg}${a === b ? "" : ` — got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`}`);
const group = (name) => console.log(`\n${name}`);

/* ---- fixtures ---- */
const TODAY = "2027-01-04"; // a Monday, so weekday maths is easy to read
let seq = 0;
const id = (p) => `${p}_${++seq}`;
const stamp = (r) => ({ id: r.id ?? id("x"), createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z", ...r });

function makePlan(over = {}) {
  return stamp({
    id: "plan1", userId: "u1", examDate: "2027-04-14", classId: 10,
    subjects: ["physics", "chemistry", "biology", "mathematics"],
    dailyMinutes: 150, defaultTopicMinutes: 40, offDays: [0], revisionBufferDays: 14,
    revisionIntervals: [1, 3, 7, 16], ...over,
  });
}

/** n chapters per subject, m topics per chapter, 40 minutes each. */
function makeSyllabus(plan, chaptersPer = 5, topicsPer = 6, minutes = 40) {
  const chapters = [], topics = [];
  for (const subject of plan.subjects) {
    for (let c = 1; c <= chaptersPer; c++) {
      const chapter = stamp({ id: id("chp"), planId: plan.id, subject, name: `${subject} ch ${c}`, number: c, order: c - 1 });
      chapters.push(chapter);
      for (let t = 0; t < topicsPer; t++) {
        topics.push(stamp({
          id: id("top"), planId: plan.id, chapterId: chapter.id, subject,
          title: `${subject} ${c}.${t + 1}`, estimatedMinutes: minutes, difficulty: 2, status: "pending", order: t,
        }));
      }
    }
  }
  return { chapters, topics };
}

const session = (date, minutes, source = "task") => stamp({ id: id("ses"), planId: "plan1", date, minutes, source });
/** Apply a ScheduleResult the way the UI does, so later assertions see realistic rows. */
const applyResult = (tasks, res) => [...tasks.filter((t) => !res.removeIds.includes(t.id)), ...res.create.map((t) => stamp({ id: id("tsk"), ...t }))];

/* ================= dates ================= */
group("dates");
eq(P.addDays(TODAY, 1), "2027-01-05", "addDays crosses to the next day");
eq(P.addDays("2027-02-28", 1), "2027-03-01", "addDays crosses a month end");
eq(P.addDays("2027-12-31", 1), "2028-01-01", "addDays crosses a year end");
eq(P.diffDays(TODAY, "2027-01-11"), 7, "diffDays counts whole days");
eq(P.diffDays("2027-01-11", TODAY), -7, "diffDays is negative backwards");
eq(P.rangeDays(TODAY, "2027-01-08").length, 5, "rangeDays is inclusive at both ends");
eq(P.rangeDays("2027-01-08", TODAY).length, 0, "rangeDays of a backwards range is empty");
eq(P.dowOf(TODAY), 1, "dowOf: 4 Jan 2027 is a Monday");
eq(P.startOfWeek("2027-01-07"), TODAY, "startOfWeek returns the Monday");
eq(P.parseDay("not-a-date"), null, "parseDay rejects nonsense");
eq(P.fmtMinutes(45), "45m", "fmtMinutes under an hour");
eq(P.fmtMinutes(150), "2h 30m", "fmtMinutes with a remainder");
eq(P.fmtMinutes(120), "2h", "fmtMinutes on the hour");
eq(P.plural(1, "day"), "1 day", "plural keeps the singular");
eq(P.plural(2, "day"), "2 days", "plural adds an s");

/* ================= planWindow ================= */
group("planWindow");
{
  const plan = makePlan();
  const w = P.planWindow(plan, TODAY);
  eq(w.daysToExam, 100, "100 days to the exam");
  eq(w.revisionStart, "2027-03-31", "revision window starts 14 days before the exam");
  eq(w.studyEnd, "2027-03-30", "new topics stop the day before revision");
  eq(w.revisionDays.length, 15, "revision window spans the buffer plus exam day");
  ok(w.studyDays.every((d) => P.dowOf(d) !== 0), "no Sunday among the study days");
  eq(w.studyDays.length, 86 - 12, "study days exclude the 12 Sundays in the window");

  eq(P.planWindow(makePlan({ examDate: "2026-12-01" }), TODAY), null, "a past exam date yields no window");
  eq(P.planWindow(makePlan({ examDate: "" }), TODAY), null, "a missing exam date yields no window");

  const tight = P.planWindow(makePlan({ examDate: P.addDays(TODAY, 5) }), TODAY);
  eq(tight.studyDays.length, 0, "an exam inside the buffer leaves no study days");
  eq(tight.revisionStart, TODAY, "…and revision starts today");
  eq(tight.revisionDays.length, 6, "…covering every day up to the paper");

  const defaults = P.planWindow(stamp({ id: "p", userId: "u", examDate: "2027-04-14", classId: 10, subjects: [] }), TODAY);
  eq(defaults.revisionStart, "2027-03-31", "a plan without planner fields falls back to the 14-day default");
  eq(P.settingsOf({}).dailyMinutes, 150, "settingsOf fills in the default daily target");
}

/* ================= buildSchedule ================= */
group("buildSchedule");
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan);          // 20 chapters, 120 topics
  const res = P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY });
  const study = res.create.filter((t) => t.kind === "study");
  const final = res.create.filter((t) => t.round === "final");

  eq(topics.length, 120, "fixture has 120 topics");
  eq(study.length, 120, "every pending topic is scheduled exactly once");
  eq(new Set(study.map((t) => t.topicId)).size, 120, "no topic is scheduled twice");
  eq(res.stats.overflow, 0, "nothing overflows at 150 min/day");
  eq(final.length, 20, "the final sweep covers all 20 chapters");
  ok(final.every((t) => t.scope === "chapter"), "final sweep tasks are chapter-scoped");
  ok(study.every((t) => t.auto === true), "generated tasks are marked auto");
  ok(study.every((t) => P.diffDays(t.date, res.window.studyEnd) >= 0), "no new topic lands in the revision window");
  ok(study.every((t) => P.dowOf(t.date) !== 0), "no new topic lands on an off day");
  ok(final.every((t) => P.diffDays(res.window.revisionStart, t.date) >= 0), "sweep tasks sit inside the revision window");

  const load = new Map();
  for (const t of study) load.set(t.date, (load.get(t.date) ?? 0) + t.minutes);
  eq([...load.values()].filter((m) => m > 150).length, 0, `no day exceeds the target (worst ${Math.max(...load.values())}m)`);

  const firstDay = study.filter((t) => t.date === res.window.studyDays[0]);
  ok(new Set(firstDay.map((t) => t.subject)).size > 1, `day one mixes subjects (${new Set(firstDay.map((t) => t.subject)).size})`);

  eq(res.stats.requiredPerDay, Math.ceil(120 * 40 / res.stats.studyDays), "requiredPerDay is pending minutes over study days");
}

/* ---- a topic longer than the whole daily target still gets a day ---- */
{
  const plan = makePlan({ dailyMinutes: 60 });
  const chapter = stamp({ id: "c1", planId: plan.id, subject: "physics", name: "Long", number: 1, order: 0 });
  const topic = stamp({ id: "t1", planId: plan.id, chapterId: "c1", subject: "physics", title: "Whole chapter", estimatedMinutes: 240, difficulty: 3, status: "pending", order: 0 });
  const res = P.buildSchedule({ plan, chapters: [chapter], topics: [topic], tasks: [], from: TODAY });
  eq(res.create.filter((t) => t.kind === "study").length, 1, "an oversized topic is still scheduled");
  eq(res.stats.overflow, 0, "…and is not counted as overflow");
}

/* ---- overload: more syllabus than time ---- */
{
  const plan = makePlan({ dailyMinutes: 40 });
  const { chapters, topics } = makeSyllabus(plan);
  const res = P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY });
  const study = res.create.filter((t) => t.kind === "study");
  eq(study.length, 120, "every topic is still scheduled when the target is too small");
  eq(new Set(study.map((t) => t.topicId)).size, 120, "…with no duplicates");
  ok(res.stats.overflow > 0, `…and the overflow is reported (${res.stats.overflow})`);
  eq(study.filter((t) => t.overflow).length, res.stats.overflow, "overflow tasks are flagged for the UI");
  ok(res.stats.requiredPerDay > res.stats.targetPerDay, "the required pace exceeds the target");
}

/* ---- rebuild preserves work already done ---- */
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan, 2, 3);
  let tasks = applyResult([], P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY }));

  const done = tasks.find((t) => t.kind === "study");
  const skipped = tasks.filter((t) => t.kind === "study")[1];
  const manual = stamp({ id: "manual1", planId: plan.id, date: P.addDays(TODAY, 3), title: "Past paper 2024", done: false, kind: "study", auto: false, minutes: 60 });
  const past = stamp({ id: "past1", planId: plan.id, date: P.addDays(TODAY, -2), title: "Yesterday", done: false, kind: "study", auto: true, minutes: 40 });
  tasks = tasks.map((t) => (t.id === done.id ? { ...t, done: true } : t.id === skipped.id ? { ...t, skipped: true } : t)).concat([manual, past]);

  const res = P.buildSchedule({ plan, chapters, topics: topics.map((t) => (t.id === done.topicId ? { ...t, status: "done" } : t)), tasks, from: TODAY });
  ok(!res.removeIds.includes(done.id), "a completed task is never removed by a rebuild");
  ok(!res.removeIds.includes(skipped.id), "a skipped task is never removed");
  ok(!res.removeIds.includes(manual.id), "a hand-added task is never removed");
  ok(!res.removeIds.includes(past.id), "a pending task on a past day is left alone");

  // Rows written before the planner existed carry no `auto` flag; they are the student's, not ours.
  const legacy = stamp({ id: "legacy1", planId: plan.id, date: P.addDays(TODAY, 2), title: "Past paper 2019", done: false });
  const withLegacy = P.buildSchedule({ plan, chapters, topics, tasks: [...tasks, legacy], from: TODAY });
  ok(!withLegacy.removeIds.includes(legacy.id), "a pre-planner task without an auto flag survives a rebuild");
  eq(res.create.filter((t) => t.kind === "study").length, topics.length - 1, "only pending topics are rescheduled");
  ok(!res.create.some((t) => t.topicId === done.topicId && t.kind === "study"), "the completed topic is not scheduled again");
}

/* ---- room left for revisions already queued in the window ---- */
{
  const plan = makePlan({ dailyMinutes: 80 });
  const { chapters, topics } = makeSyllabus(plan, 1, 2);
  const revision = stamp({ id: "rev1", planId: plan.id, date: TODAY, title: "Revise something", done: false, kind: "revision", scope: "topic", round: 1, minutes: 60, auto: false });
  const res = P.buildSchedule({ plan, chapters, topics, tasks: [revision], from: TODAY });
  const onToday = res.create.filter((t) => t.date === TODAY && t.kind === "study");
  eq(onToday.reduce((n, t) => n + t.minutes, 0) + 60 <= 80 ? "fits" : "overbooked", "fits", "a revision already on the day reserves its minutes");
}

/* ---- a topic whose own task survived the rebuild is not queued twice ---- */
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan, 1, 3);
  const taskFor = (topic, over) => stamp({
    planId: plan.id, title: topic.title, done: false, kind: "study", scope: "topic",
    topicId: topic.id, chapterId: topic.chapterId, subject: topic.subject, minutes: 40, ...over,
  });
  const overdue = taskFor(topics[0], { id: "overdue1", date: P.addDays(TODAY, -3), auto: true });
  const byHand = taskFor(topics[1], { id: "byhand1", date: P.addDays(TODAY, 2), auto: false });
  const res = P.buildSchedule({ plan, chapters, topics, tasks: [overdue, byHand], from: TODAY });
  const study = res.create.filter((t) => t.kind === "study");
  ok(!res.removeIds.includes(overdue.id), "an overdue generated task is kept, so the work stays visible");
  ok(!study.some((t) => t.topicId === topics[0].id), "…and its topic is not scheduled a second time");
  ok(!study.some((t) => t.topicId === topics[1].id), "a topic with a hand-added task waiting is left to it");
  eq(res.stats.carried, 2, "both are counted as carried");
  eq(study.length, topics.length - 2, "every other pending topic is scheduled exactly once");
  eq(new Set(study.map((t) => t.topicId)).size, study.length, "…with no duplicates");
}

/* ---- a chapter sweep that already stands is not duplicated ---- */
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan, 2, 2);
  let tasks = applyResult([], P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY }));
  const sweep = tasks.find((t) => t.round === "final");
  tasks = tasks.map((t) => (t.id === sweep.id ? { ...t, done: true, completedAt: "2027-01-04T10:00:00.000Z" } : t));

  const res = P.buildSchedule({ plan, chapters, topics, tasks, from: TODAY });
  ok(!res.removeIds.includes(sweep.id), "the finished sweep is kept");
  ok(!res.create.some((t) => t.round === "final" && t.chapterId === sweep.chapterId), "…and its chapter gets no second sweep");
  eq(res.create.filter((t) => t.round === "final").length, chapters.length - 1, "every other chapter still gets one");
}

/* ---- nowhere to put the syllabus ---- */
{
  // The exam falls inside the days kept free for revision, so the window is revision only.
  const plan = makePlan({ examDate: P.addDays(TODAY, 5), revisionBufferDays: 14 });
  const { chapters, topics } = makeSyllabus(plan, 1, 2);
  const res = P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY });
  eq(res.stats.studyDays, 0, "no study day is left");
  eq(res.stats.unscheduled, topics.length, "every pending topic is reported unscheduled");
  eq(res.stats.topicsScheduled, 0, "…so none is counted as scheduled");
  eq(res.stats.overflow, 0, "the daily target is not blamed for it");
  eq(res.stats.reason, "exam-inside-buffer", "…and the reason says what to change");
  eq(res.create.filter((t) => t.kind === "study").length, 0, "no study task is written to a day that does not exist");
  ok(res.create.some((t) => t.round === "final"), "the final revision sweep is still scheduled");

  // Runway enough, but every weekday is marked off.
  const allOff = makePlan({ offDays: [0, 1, 2, 3, 4, 5, 6] });
  const off = P.buildSchedule({ plan: allOff, chapters, topics, tasks: [], from: TODAY });
  eq(off.stats.reason, "all-days-off", "a week with no working day is reported as such");
  eq(off.stats.unscheduled, topics.length, "…and nothing is scheduled");

  // One study day is enough for the promise that nothing is dropped.
  const oneDay = makePlan({ offDays: [0, 2, 3, 4, 5, 6], dailyMinutes: 40 });
  const some = P.buildSchedule({ plan: oneDay, chapters, topics, tasks: [], from: TODAY });
  eq(some.stats.unscheduled, 0, "with a single study day every topic still lands");
  eq(some.stats.reason, "ok", "…and the reason is clear");
  eq(some.create.filter((t) => t.kind === "study").length, topics.length, "…every one of them written to that weekday");
}

/* ---- exam in the past ---- */
eq(P.buildSchedule({ plan: makePlan({ examDate: "2026-12-01" }), chapters: [], topics: [], tasks: [], from: TODAY }), null, "no schedule is built once the exam has passed");

/* ================= revisionTasksFor ================= */
group("revisionTasksFor");
{
  const plan = makePlan();
  const topic = stamp({ id: "t9", planId: plan.id, chapterId: "c9", subject: "physics", title: "Kinematics", estimatedMinutes: 50, difficulty: 2, status: "done", order: 0 });
  const revs = P.revisionTasksFor(plan, topic, TODAY);
  eq(revs.length, 4, "one revision per interval");
  eq(revs.map((r) => P.diffDays(TODAY, r.date)).join(","), "1,3,7,16", "spacing follows the plan's intervals");
  eq(revs[0].minutes, 20, "a revision is shorter than the first study pass");
  eq(revs[0].round, 1, "rounds are numbered");
  ok(revs.every((r) => r.kind === "revision" && r.topicId === topic.id), "revisions point back at the topic");

  const late = P.revisionTasksFor(plan, topic, P.addDays(plan.examDate, -5));
  eq(late.length, 2, "revisions that would fall after the exam are dropped");
  eq(P.revisionTasksFor(makePlan({ examDate: "" }), topic, TODAY).length, 0, "no exam date, no revisions");

  const tasks = revs.map((r) => stamp({ id: id("tsk"), ...r })).concat([stamp({ id: "f1", planId: plan.id, topicId: topic.id, kind: "revision", round: "final", date: plan.examDate, title: "sweep", done: false })]);
  eq(P.pendingRevisionIds(tasks, topic.id).length, 4, "undo clears the spaced revisions");
  ok(!P.pendingRevisionIds(tasks, topic.id).includes("f1"), "…but keeps the final sweep");
}

/* ================= progress ================= */
group("progress");
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan, 2, 5);
  const marked = topics.map((t, i) => (i < 10 ? { ...t, status: "done", completedAt: "2027-01-03T10:00:00.000Z" } : t));
  const tasks = applyResult([], P.buildSchedule({ plan, chapters, topics: marked, tasks: [], from: TODAY }));
  const sessions = [session(TODAY, 90), session(TODAY, 30), session(P.addDays(TODAY, -1), 160), session(P.addDays(TODAY, -2), 45), session(P.addDays(TODAY, -4), 60)];
  const data = { plan, chapters, topics: marked, tasks, sessions };

  eq(P.minutesOn(sessions, TODAY), 120, "same-day sessions add up");
  eq(P.streak(sessions, TODAY), 3, "streak counts back over consecutive days");
  eq(P.streak([session(P.addDays(TODAY, -1), 30)], TODAY), 1, "an empty today does not break the streak");
  eq(P.streak([session(P.addDays(TODAY, -2), 30)], TODAY), 0, "a missed yesterday does");
  eq(P.bestStreak(sessions), 3, "bestStreak finds the longest run");
  eq(P.consistency(sessions, 7, TODAY).studied, 4, "consistency counts days with any study time");
  eq(P.consistency(sessions, 7, TODAY).percent, 57, "…as a percentage of the span");

  const week = P.daySeries(data, 7, TODAY);
  eq(week.length, 7, "daySeries returns seven days");
  eq(week[6].date, TODAY, "…ending today");
  eq(week[5].met, true, "a 160m day meets the 150m target");
  eq(week[6].met, false, "a 120m day does not");

  const weeks = P.weekSeries(data, 4, TODAY);
  eq(weeks.length, 4, "weekSeries returns four weeks");
  eq(weeks[3].start, TODAY, "the current week starts on Monday");
  eq(weeks[3].target, 150 * 7, "a week's target is seven daily targets");

  const subjects = P.subjectProgress(data);
  eq(subjects.length, 4, "one row per subject on the plan");
  eq(subjects.reduce((n, s) => n + s.total, 0), 40, "subject rows cover every topic");
  eq(subjects.reduce((n, s) => n + s.done, 0), 10, "…and every completed topic");
  eq(subjects[0].percent, 100, "a fully finished subject reads 100%");

  const o = P.overview(data, TODAY);
  eq(o.totalTopics, 40, "overview counts topics");
  eq(o.doneTopics, 10, "…and completed topics");
  eq(o.percent, 25, "…as a percentage");
  eq(o.todayMinutes, 120, "overview reads today's minutes");
  eq(o.targetPercent, 80, "…against the daily target");
  eq(o.streak, 3, "overview carries the streak");
  eq(o.overdue.length, 0, "a fresh plan has nothing overdue");
  ok(o.studyDaysLeft > 0, "study days remain");
  eq(o.requiredPerDay, Math.ceil(o.pendingMinutes / o.studyDaysLeft), "required pace is derived from what is left");

  // overdue detection
  const stale = [...tasks, stamp({ id: "old1", planId: plan.id, date: P.addDays(TODAY, -3), title: "missed", done: false, kind: "study", minutes: 40 })];
  eq(P.overdueTasks(stale, TODAY).length, 1, "a pending task on an earlier day is overdue");
  eq(P.overdueTasks([...stale.map((t) => ({ ...t, skipped: t.id === "old1" ? true : t.skipped }))], TODAY).length, 0, "a skipped task is not overdue");
}

/* ================= reminders ================= */
group("reminders");
{
  const plan = makePlan();
  const { chapters, topics } = makeSyllabus(plan, 2, 5);
  const base = { plan, chapters, topics, tasks: [], sessions: [] };

  const empty = P.reminders(P.overview({ ...base, topics: [], chapters: [] }, TODAY));
  ok(empty.some((r) => r.kind === "syllabus"), "an empty syllabus is the first thing flagged");

  const noDate = P.reminders(P.overview({ ...base, plan: makePlan({ examDate: "" }) }, TODAY));
  ok(noDate.some((r) => r.kind === "exam" && r.level === "warn"), "a missing exam date is flagged");

  const soon = P.reminders(P.overview({ ...base, plan: makePlan({ examDate: P.addDays(TODAY, 3) }) }, TODAY));
  ok(soon.some((r) => r.kind === "exam" && r.level === "bad"), "an exam three days away is urgent");

  const tasks = applyResult([], P.buildSchedule({ plan, chapters, topics, tasks: [], from: TODAY }));
  // 40 topics fit comfortably in 100 days; a 48-chapter syllabus at 30 min/day does not.
  const heavy = makeSyllabus(plan, 12, 8);
  const behind = P.reminders(P.overview({ plan: makePlan({ dailyMinutes: 30 }), chapters: heavy.chapters, topics: heavy.topics, tasks: [], sessions: [] }, TODAY));
  ok(behind.some((r) => r.kind === "pace" && r.level === "bad"), "an impossible pace is flagged");

  const noRunway = P.reminders(P.overview({ ...base, plan: makePlan({ examDate: P.addDays(TODAY, 5) }) }, TODAY));
  ok(noRunway.some((r) => r.id === "pace-none"), "no study days left before revision week is flagged");

  const onTrack = P.reminders(P.overview({ ...base, tasks }, TODAY));
  ok(onTrack.some((r) => r.kind === "pace" && r.level === "ok"), "a workable pace reads as on track");
  ok(onTrack.some((r) => r.kind === "target" && r.level === "warn"), "an untouched daily target is flagged");

  const hit = P.reminders(P.overview({ ...base, tasks, sessions: [session(TODAY, 160)] }, TODAY));
  ok(hit.some((r) => r.id === "target-done"), "meeting the target is acknowledged");

  const overdue = P.reminders(P.overview({ ...base, tasks: [...tasks, stamp({ id: "o1", planId: plan.id, date: P.addDays(TODAY, -1), title: "missed", done: false, kind: "study", minutes: 40 })] }, TODAY));
  eq(overdue[0] && overdue.find((r) => r.kind === "overdue") ? "flagged" : "missing", "flagged", "carried-over work is flagged");

  const complete = P.reminders(P.overview({ ...base, topics: topics.map((t) => ({ ...t, status: "done" })) }, TODAY));
  ok(complete.some((r) => r.id === "pace-complete"), "a finished syllabus is recognised");
  ok(onTrack.every((r) => r.title && r.detail && (!r.view || typeof r.view === "string")), "every reminder carries title, detail and a target view");
}

/* ================= syllabus text ================= */
group("syllabus parsing");
{
  const parsed = P.parseChapterLines("1. Physical Quantities\n2) Kinematics\n  \nDynamics\n3 - Turning Effect");
  eq(parsed.length, 4, "blank lines are dropped");
  eq(parsed[0].number, 1, "a leading number is kept");
  eq(parsed[0].name, "Physical Quantities", "…and stripped from the name");
  eq(parsed[1].name, "Kinematics", "“2)” is handled");
  eq(parsed[2].number, null, "an unnumbered line keeps no number");
  eq(parsed[3].name, "Turning Effect", "“3 -” is handled");

  const rows = P.chapterRows("plan1", "physics", parsed);
  eq(rows.length, 4, "every parsed chapter becomes a row");
  eq(rows[2].number, 3, "an unnumbered chapter takes its position");
  ok(rows.every((r) => r.planId === "plan1" && r.subject === "physics"), "rows carry plan and subject");

  const titles = P.parseTopicLines("• Concepts\n- Exercise 2.1\n1) Numericals\n\n   Past papers  ");
  eq(titles.join("|"), "Concepts|Exercise 2.1|Numericals|Past papers", "bullets and numbering are stripped from topics");

  const numbered = P.numberedChapters("plan1", "urdu", 3);
  eq(numbered.map((c) => c.name).join(","), "Chapter 1,Chapter 2,Chapter 3", "numbered placeholders are generated");
  eq(P.numberedChapters("plan1", "urdu", 999).length, 60, "the placeholder count is capped");
  eq(P.numberedChapters("plan1", "urdu", 0).length, 1, "…and has a floor of one");
  eq(P.numberedChapters("plan1", "urdu", 2, 5)[0].number, 6, "placeholders continue after existing chapters");

  const tops = P.topicRows({ id: "c1", planId: "plan1", subject: "physics" }, ["A", "B"], 55);
  eq(tops.length, 2, "topic rows are built per title");
  eq(tops[0].estimatedMinutes, 55, "…with the given estimate");
  eq(tops[1].order, 1, "…and ordered");
  eq(P.topicRows({ id: "c1", planId: "p", subject: "s" }, ["A"], 0)[0].estimatedMinutes, 40, "a missing estimate falls back to 40 minutes");

  eq(P.templateFor("mathematics"), "Science / Maths", "maths gets the problem-solving template");
  eq(P.templateFor("english"), "Language", "a language gets the language template");
  eq(P.templateFor("pak-studies"), "Theory subject", "everything else gets the theory template");
  ok(Object.values(P.TOPIC_TEMPLATES).every((v) => Array.isArray(v) && v.length >= 2), "every template has topics");
  eq(P.paperTopicTitle(2023, "Lahore Board"), "Solve 2023 Lahore Board paper", "past-paper topics are titled consistently");
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
