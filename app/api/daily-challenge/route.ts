// The day's challenge questions. The question bank is server-side only (data/questions.json must
// not ship to the browser), while the student's class and subjects live in their browser, so the
// client asks for its own day here and gets back only the handful of questions it needs.
import { NextResponse } from "next/server";
import { dailyChallenge } from "@/lib/engagement/question-source";
import { CHALLENGE_SIZE } from "@/lib/engagement/challenge";
import { parseClassId, getSubject } from "@/lib/papers/taxonomy";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const classId = parseClassId(params.get("class") ?? "");
  if (!classId) return NextResponse.json({ error: "Unknown class." }, { status: 400 });

  const date = params.get("date") ?? "";
  if (!DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return NextResponse.json({ error: "A date in YYYY-MM-DD form is required." }, { status: 400 });
  }

  // Unknown subject slugs are dropped rather than rejected, so an old profile still gets a challenge.
  const subjects = (params.get("subjects") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && getSubject(classId, s));

  const size = Math.min(10, Math.max(1, Number(params.get("size")) || CHALLENGE_SIZE));

  return NextResponse.json(dailyChallenge({ classId, subjects, date, size }), {
    // One student's day is the same for everyone in that class, so it caches well; it still has to
    // change at their midnight, not the server's, which is why the date is part of the request.
    headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
  });
}
