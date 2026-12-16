"use client";

import Link from "next/link";
import { Menu, Bell } from "lucide-react";
import { useStore } from "@/lib/store";

type Props = { onMenuClick: () => void };

export default function AdminNavbar({ onMenuClick }: Props) {
  const { account, session, activities } = useStore();
  // Activities recorded since this login (excluding the login event itself).
  const since = session ? new Date(session.at).getTime() : 0;
  const recent = activities.filter((a) => new Date(a.at).getTime() > since).length;

  return (
    <header className="bg-[#f0fdf4] shadow-sm">
      <div className="flex items-center justify-between px-4 sm:px-6 h-20">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onMenuClick} aria-label="Open menu" className="sm:hidden p-2"><Menu size={24} /></button>
          <div className="min-w-0">
            <h1 className="font-bold text-gray-800 text-sm sm:text-base">
              PAKTESTPRO <span className="text-[#5db287]">{session?.role === "admin" ? "Admin" : "Teacher"}</span>
            </h1>
            <p className="text-xs text-gray-500 hidden sm:block mt-1 truncate">{account.address}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Link href="/login/dashboard/activities" className="relative text-gray-600" title="Account activities">
            <Bell size={20} />
            {recent > 0 && (
              <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                {recent > 99 ? "99+" : recent}
              </span>
            )}
          </Link>
          <span className="text-sm sm:text-lg font-bold text-gray-700 uppercase truncate max-w-[40vw]">{account.institute}</span>
        </div>
      </div>
    </header>
  );
}
