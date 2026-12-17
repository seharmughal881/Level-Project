"use client";

import Link from "next/link";
import { FileText, ClipboardList, Users, Activity, BookOpen, Settings } from "lucide-react";
import { useStore, fmtDate } from "@/lib/store";
import { totalPaperCount } from "@/lib/papers/stats";

export default function DashboardPage() {
  const { session, subUsers, savedPapers, activities } = useStore();
  const isAdmin = session?.role === "admin";

  const cards = [
    { title: "Generate Paper", subtitle: "Build a paper from past papers", icon: <FileText size={28} />, gradient: "from-green-400 to-green-600", route: "/login/dashboard/getsyllabus" },
    { title: "Saved Papers", subtitle: "Download & print", icon: <ClipboardList size={28} />, gradient: "from-blue-400 to-blue-600", route: "/login/dashboard/savedpapers", count: savedPapers.length },
    ...(isAdmin
      ? [{ title: "Sub Users", subtitle: "Manage teacher accounts", icon: <Users size={28} />, gradient: "from-purple-400 to-purple-600", route: "/login/dashboard/SubUsers", count: subUsers.length }]
      : []),
    { title: "Past Papers", subtitle: `${totalPaperCount().toLocaleString()} papers online`, icon: <BookOpen size={28} />, gradient: "from-amber-400 to-orange-500", route: "/past-papers" },
    { title: "Account Activities", subtitle: "Check logs", icon: <Activity size={28} />, gradient: "from-red-400 to-red-600", route: "/login/dashboard/activities", count: activities.length },
    ...(isAdmin
      ? [{ title: "Account Settings", subtitle: "Institute details", icon: <Settings size={28} />, gradient: "from-slate-500 to-slate-700", route: "/login/dashboard/settings" }]
      : []),
  ];

  return (
    <div className="flex flex-col h-full bg-white">
      <div className="flex items-end justify-between mb-6 flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
          <p className="text-sm text-gray-500">Welcome back, {session?.name}.</p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.route}
            className={`relative flex items-center gap-4 p-7 rounded-3xl text-white shadow-lg bg-gradient-to-br ${card.gradient} transition transform hover:scale-[1.02]`}
            style={{ minHeight: "150px" }}
          >
            <div className="p-4 bg-white/20 rounded-full flex items-center justify-center">{card.icon}</div>
            <div>
              <h3 className="text-xl font-bold">{card.title}</h3>
              <p className="text-sm opacity-90 mt-1">{card.subtitle}</p>
            </div>
            {"count" in card && card.count !== undefined && (
              <span className="absolute bottom-4 right-6 text-4xl font-extrabold opacity-90">{card.count}</span>
            )}
          </Link>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Recent activity</h2>
        {activities.length === 0 ? (
          <p className="text-sm text-gray-500">No activity yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-white">
            {activities.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span><strong className="text-gray-800">{a.user}</strong> {a.action.toLowerCase()}{a.detail ? ` – ${a.detail}` : ""}</span>
                <span className="text-xs text-gray-400">{fmtDate(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
