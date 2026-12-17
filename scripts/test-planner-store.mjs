// Integration tests for the planner's storage wiring: LocalRepo over LocalStorageTables, plus the
// write-actions in components/planner/actions.ts. Covers what the pure unit tests in
// test-planner.mjs cannot — cascade deletes, bulk writes, and the completion/undo round trip.
//
// Same approach as test-planner.mjs: TypeScript (already a devDependency) strips the types, the
// output runs in a stubbed browser. No test runner, no new dependencies.
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = mkdtempSync(join(tmpdir(), "planner-store-"));

/** Transpile one project file, rewriting "@/lib/..." to the path it lands on in the temp tree. */
function build(relPath, outPath) {
  const src = readFileSync(join(ROOT, relPath), "utf8");
  let js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: relPath,
  }).outputText;
  js = js.replace(/require\("@\/lib\/planner"\)/g, 'require("../planner/index.js")')
         .replace(/require\("@\/lib\/data[^"]*"\)/g, 'require("../data/local-repo.js")');
  mkdirSync(dirname(join(out, outPath)), { recursive: true });
  writeFileSync(join(out, outPath), js);
}

for (const f of ["idb", "storage", "local-repo"]) build(`lib/data/${f}.ts`, `data/${f}.js`);
for (const f of ["dates", "schedule", "progress", "syllabus", "index"]) build(`lib/planner/${f}.ts`, `planner/${f}.js`);
build("components/planner/actions.ts", "components/actions.js");

/* ---- stubbed browser ---- */
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
};
globalThis.localStorage = globalThis.window.localStorage;
globalThis.Event = class { constructor(type) { this.type = type; } };
globalThis.indexedDB = undefined;

const { LocalRepo, STORE_NAMES } = require(join(out, "data", "local-repo.js"));
const { LocalStorageTables } = require(join(out, "data", "storage.js"));
const P = require(join(out, "planner", "index.js"));
const { plannerActions } = require(join(out, "components", "actions.js"));

let passed = 0, failed = 0;
const ok = (c, m) => { if (c) { passed++; console.log(`  ok   ${m}`); } else { failed++; console.log(`  FAIL ${m}`); } };
const eq = (a, b, m) => ok(a === b, `${m}${a === b ? "" : ` — got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`}`);
const group = (n) => console.log(`\n${n}`);

const repo = new LocalRepo(new LocalStorageTables("ptp.student", STORE_NAMES));
const TODAY = P.todayKey();
const load = async (plan) => ({
  plan,
  chapters: await repo.plans.chapters(plan.id),
  topics: await repo.plans.topics(plan.id),
  tasks: await repo.plans.tasks(plan.id),
  sessions: await repo.plans.sessions(plan.id),
});

await (async () => {
  /* ================= stores and records ================= */
  group("repository");
  eq(STORE_NAMES.includes("chapters") && STORE_NAMES.includes("topics") && STORE_NAMES.includes("sessions"), true, "the planner's stores are registered");

  const profile = await repo.profile.save({ name: "Ayesha", classId: 10, board: "lahore", subjects: ["physics", "chemistry"], dailyTarget: 2, examDate: P.addDays(TODAY, 90) });
  ok(!!profile.id, "a profile is created for ownership");

  let plan = await repo.plans.save({
    examDate: P.addDays(TODAY, 90), classId: 10, subjects: ["physics", "chemistry"],
    dailyMinutes: 120, defaultTopicMinutes: 40, revisionBufferDays: 10, offDays: [0], revisionIntervals: [1, 3, 7],
  });
  eq(plan.userId, profile.id, "the plan belongs to the profile");
  ok(!!plan.createdAt && !!plan.updatedAt, "records are stamped with timestamps");

  /* bulk writes */
  const chapters = await repo.plans.saveChapters(P.chapterRows(plan.id, "physics", P.parseChapterLines("1. Measurement\n2. Kinematics\n3. Dynamics")));
  eq(chapters.length, 3, "saveChapters writes the whole batch");
  eq((await repo.plans.chapters(plan.id)).length, 3, "…and they read back");
  eq(new Set(chapters.map((c) => c.id)).size, 3, "…each with its own id");

  const chemistry = await repo.plans.saveChapters(P.numberedChapters(plan.id, "chemistry", 2));
  eq((await repo.plans.chapters(plan.id)).length, 5, "a second subject's chapters are added, not replaced");

  for (const c of chapters) await repo.plans.saveTopics(P.topicRows(c, P.TOPIC_TEMPLATES["Science / Maths"], 40));
  for (const c of chemistry) await repo.plans.saveTopics(P.topicRows(c, ["Read", "Exercise"], 30));
  const topics = await repo.plans.topics(plan.id);
  eq(topics.length, 3 * 6 + 2 * 2, "topics are written per chapter");
  ok(topics.every((t) => t.planId === plan.id && t.status === "pending"), "topics carry the plan and start pending");

  /* ================= schedule round trip ================= */
  group("schedule round trip");
  let data = await load(plan);
  let actions = plannerActions(repo, data);
  const stats = await actions.rebuild();
  ok(!!stats, "rebuild returns stats");
  data = await load(plan);
  const studyTasks = data.tasks.filter((t) => t.kind === "study");
  eq(studyTasks.length, topics.length, "every pending topic got a task");
  eq(data.tasks.filter((t) => t.round === "final").length, 5, "the final sweep covers all five chapters");
  ok(data.tasks.every((t) => t.planId === plan.id), "tasks belong to the plan");
  const perDay = new Map();
  for (const t of studyTasks) perDay.set(t.date, (perDay.get(t.date) ?? 0) + t.minutes);
  ok(Math.max(...perDay.values()) <= 120, `no day exceeds the 120-minute target (worst ${Math.max(...perDay.values())}m)`);

  /* rebuilding twice must not duplicate anything */
  actions = plannerActions(repo, data);
  await actions.rebuild();
  const after = await load(plan);
  eq(after.tasks.filter((t) => t.kind === "study").length, topics.length, "rebuilding twice does not duplicate tasks");

  /* ================= completion and undo ================= */
  group("completion");
  data = await load(plan);
  actions = plannerActions(repo, data);
  const first = data.tasks.find((t) => t.kind === "study");
  await actions.toggleTask(first);
  data = await load(plan);

  const doneTask = data.tasks.find((t) => t.id === first.id);
  eq(doneTask.done, true, "the task is marked done");
  eq(data.topics.find((t) => t.id === first.topicId).status, "done", "…its topic is marked done");
  eq(data.sessions.length, 1, "…and the minutes are logged");
  eq(data.sessions[0].minutes, first.minutes, "…as the task's own minutes");
  eq(data.sessions[0].taskId, first.id, "…linked back to the task");
  const spaced = data.tasks.filter((t) => t.topicId === first.topicId && t.kind === "revision" && t.round !== "final");
  eq(spaced.length, 3, "three spaced revisions are queued");
  eq(spaced.map((t) => P.diffDays(TODAY, t.date)).sort((a, b) => a - b).join(","), "1,3,7", "…at the plan's intervals");
  eq(P.minutesOn(data.sessions, TODAY), first.minutes, "today's minutes read back");
  eq(P.streak(data.sessions, TODAY), 1, "the streak starts at one");

  actions = plannerActions(repo, data);
  await actions.toggleTask(data.tasks.find((t) => t.id === first.id));
  data = await load(plan);
  eq(data.tasks.find((t) => t.id === first.id).done, false, "undo clears the task");
  eq(data.topics.find((t) => t.id === first.topicId).status, "pending", "…and the topic");
  eq(data.sessions.length, 0, "…and removes the logged minutes");
  eq(data.tasks.filter((t) => t.topicId === first.topicId && t.kind === "revision" && t.round !== "final").length, 0, "…and the spaced revisions");

  /* completing a revision must not un-finish the topic */
  actions = plannerActions(repo, data);
  await actions.toggleTask(data.tasks.find((t) => t.id === first.id));
  data = await load(plan);
  const revision = data.tasks.find((t) => t.topicId === first.topicId && t.kind === "revision");
  actions = plannerActions(repo, data);
  await actions.toggleTask(revision);
  data = await load(plan);
  eq(data.topics.find((t) => t.id === first.topicId).status, "done", "ticking a revision leaves the topic done");
  eq(data.sessions.length, 2, "…and logs its own minutes");
  eq(data.sessions.filter((s) => s.source === "revision").length, 1, "…recorded as revision time");

  /* ticking a topic in the syllabus goes through its task */
  group("syllabus actions");
  data = await load(plan);
  actions = plannerActions(repo, data);
  const pendingTopic = data.topics.find((t) => t.status !== "done");
  await actions.toggleTopic(pendingTopic);
  data = await load(plan);
  eq(data.topics.find((t) => t.id === pendingTopic.id).status, "done", "the topic is done");
  eq(data.tasks.filter((t) => t.topicId === pendingTopic.id && t.kind === "study" && t.done).length, 1, "…and its scheduled task shows done too");

  /* chapter completion */
  data = await load(plan);
  actions = plannerActions(repo, data);
  const target = chapters[1];
  await actions.completeChapter(target.id);
  data = await load(plan);
  eq(data.topics.filter((t) => t.chapterId === target.id && t.status !== "done").length, 0, "marking a chapter done finishes every topic in it");

  /* ================= two taps on one row ================= */
  // The view re-reads on the repository's change event, so a second tap can still carry the row
  // as it looked before the first one landed. Nothing may be logged or queued twice.
  group("double taps");
  data = await load(plan);
  actions = plannerActions(repo, data);
  const twice = data.tasks.find((t) => t.kind === "study" && !t.done && data.topics.find((x) => x.id === t.topicId)?.status !== "done");
  await actions.toggleTask(twice);
  await actions.toggleTask(twice); // same stale snapshot, tapped again
  data = await load(plan);
  eq(data.tasks.find((t) => t.id === twice.id).done, true, "the task stays done");
  eq(data.sessions.filter((s) => s.taskId === twice.id).length, 1, "…its minutes are logged once");
  eq(data.tasks.filter((t) => t.topicId === twice.topicId && t.kind === "revision" && t.round !== "final").length, 3,
    "…and one set of spaced revisions is queued, not two");

  const twiceTopic = data.topics.find((t) => t.id === twice.topicId);
  actions = plannerActions(repo, data);
  await actions.toggleTopic(twiceTopic);
  await actions.toggleTopic(twiceTopic); // the undo, tapped twice
  data = await load(plan);
  eq(data.topics.find((t) => t.id === twice.topicId).status, "pending", "two taps on a finished topic undo it once");
  eq(data.sessions.filter((s) => s.taskId === twice.id).length, 0, "…clearing its session");
  eq(data.tasks.filter((t) => t.topicId === twice.topicId && t.kind === "revision" && t.round !== "final").length, 0,
    "…and its spaced revisions, without re-queueing them");

  /* ================= save, then rebuild ================= */
  group("saved settings drive the rebuild");
  const maxPerDay = (rows) => {
    const byDay = new Map();
    for (const t of rows.filter((x) => x.kind === "study" && !x.done)) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.minutes);
    return { worst: Math.max(0, ...byDay.values()), days: [...byDay.keys()] };
  };
  data = await load(plan);
  actions = plannerActions(repo, data);
  const saved = await actions.savePlan({ dailyMinutes: 300, offDays: [0, 6] });
  eq(saved.dailyMinutes, 300, "savePlan returns the plan it stored");
  eq((await repo.plans.list()).find((x) => x.id === plan.id).dailyMinutes, 300, "…and the store agrees");

  // The bug this guards against: the settings page holds the plan as it was rendered, so a plain
  // rebuild after saving would schedule against the target the student just replaced.
  await actions.rebuild();
  const stale = maxPerDay((await load(saved)).tasks);
  ok(stale.worst <= 120, `a rebuild from the render snapshot keeps the old 120-minute target (worst ${stale.worst}m)`);

  // The fix: current rows, the plan still as rendered, and the saved plan passed in.
  data = { ...(await load(saved)), plan: data.plan };
  actions = plannerActions(repo, data);
  await actions.rebuild({ plan: saved });
  const live = maxPerDay((await load(saved)).tasks);
  ok(live.worst > 120, `rebuilding against the saved plan uses the new target (worst ${live.worst}m)`);
  ok(live.worst <= 300, "…and stays inside it");
  ok(live.days.every((d) => P.dowOf(d) !== 6 && P.dowOf(d) !== 0), "…and the new off days stay empty");
  plan = saved;

  /* ================= cascade deletes ================= */
  group("cascade deletes");
  data = await load(plan);
  actions = plannerActions(repo, data);
  const victim = chapters[2];
  const victimTopics = data.topics.filter((t) => t.chapterId === victim.id).map((t) => t.id);
  ok(victimTopics.length > 0, `the chapter has ${victimTopics.length} topics to lose`);
  await actions.removeChapter(victim);
  data = await load(plan);
  eq(data.chapters.some((c) => c.id === victim.id), false, "the chapter is gone");
  eq(data.topics.some((t) => victimTopics.includes(t.id)), false, "…its topics with it");
  eq(data.tasks.some((t) => victimTopics.includes(t.topicId)), false, "…and every task that pointed at them");
  eq(data.tasks.some((t) => t.chapterId === victim.id), false, "…including its chapter-level revision");

  data = await load(plan);
  actions = plannerActions(repo, data);
  const loneTopic = data.topics[0];
  await actions.removeTopic(loneTopic);
  data = await load(plan);
  eq(data.tasks.some((t) => t.topicId === loneTopic.id), false, "removing a topic removes its tasks");

  /* ================= export / import ================= */
  group("export and import");
  const dump = await repo.exportAll();
  eq(dump.version, 5, "the export declares the current schema version");
  ok(Array.isArray(dump.chapters) && Array.isArray(dump.topics) && Array.isArray(dump.sessions), "planner rows are included");
  const counts = [dump.chapters.length, dump.topics.length, dump.tasks.length, dump.sessions.length];
  await repo.importAll(dump, "replace");
  const back = await repo.exportAll();
  eq([back.chapters.length, back.topics.length, back.tasks.length, back.sessions.length].join(), counts.join(), "a round trip keeps every planner row");

  const legacy = { ...dump, version: 3, chapters: undefined, topics: undefined, sessions: undefined };
  await repo.importAll(legacy, "replace");
  const afterLegacy = await repo.exportAll();
  eq(afterLegacy.chapters.length, 0, "a version-3 backup imports with the planner empty");
  eq(afterLegacy.plans.length, dump.plans.length, "…while its own rows still import");
  let rejected = false;
  try { await repo.importAll({ version: 9 }, "replace"); } catch { rejected = true; }
  ok(rejected, "an unknown version is rejected");

  /* ================= plan deletion ================= */
  group("plan deletion");
  await repo.importAll(dump, "replace");
  ok((await repo.plans.chapters(plan.id)).length > 0, "the plan is back with its syllabus");
  await repo.plans.remove(plan.id);
  eq((await repo.plans.list()).length, 0, "the plan is gone");
  eq((await repo.plans.chapters(plan.id)).length, 0, "…its chapters");
  eq((await repo.plans.topics(plan.id)).length, 0, "…its topics");
  eq((await repo.plans.tasks(plan.id)).length, 0, "…its tasks");
  eq((await repo.plans.sessions(plan.id)).length, 0, "…and its study log");
  ok(!!(await repo.profile.get()), "the student profile survives");
  eq(store.has("ptp.student.topics"), true, "the stores are still there, just empty");

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
