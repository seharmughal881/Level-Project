"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, FilePlus2, ClipboardList, Users, BookOpen, Activity, Key, Settings, Power, X } from "lucide-react";
import { useState } from "react";
import { logout, useStore, fmtDay } from "@/lib/store";

type SidebarProps = { open: boolean; onClose: () => void };

const ITEMS = [
  { href: "/login/dashboard", label: "Dashboard", icon: Home, exact: true },
  { href: "/login/dashboard/getsyllabus", label: "Generate Paper", icon: FilePlus2 },
  { href: "/login/dashboard/savedpapers", label: "Saved Papers", icon: ClipboardList },
  { href: "/login/dashboard/SubUsers", label: "Sub Users", icon: Users, adminOnly: true },
  { href: "/past-papers", label: "Past Papers", icon: BookOpen },
  { href: "/login/dashboard/activities", label: "Account Activities", icon: Activity },
  { href: "/login/dashboard/change-password", label: "Change Password", icon: Key },
  { href: "/login/dashboard/settings", label: "Settings", icon: Settings, adminOnly: true },
];

export default function Sidebar({ open, onClose }: SidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, account } = useStore();
  const isAdmin = session?.role === "admin";

  const handleLogout = () => {
    logout();
    router.replace("/login");
  };

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const expired = account.validTill.slice(0, 10) < today;

  return (
    <>
      {open && <div onClick={onClose} className="fixed inset-0 bg-black/40 z-40 sm:hidden" />}

      <aside
        className={`fixed sm:static z-50 top-0 left-0 h-screen w-64 bg-[#f0fdf4] text-[#2f855a] shadow-lg transform transition-transform duration-300 ${open ? "translate-x-0" : "-translate-x-full"} sm:translate-x-0 flex flex-col`}
      >
        <div className="p-5 border-b border-gray-200 flex items-center justify-between">
          <div className="text-center flex-1">
            <img src="/images/logo4.png" alt="PakTestPro" className="h-10 mx-auto object-contain" />
            <h2 className="font-semibold mt-2 text-gray-800 text-sm truncate">{account.institute}</h2>
            <span className="text-xs text-gray-500">{session?.name} · {isAdmin ? "Administrator" : "Sub user"}</span>
          </div>
          <button onClick={onClose} aria-label="Close menu" className="sm:hidden"><X /></button>
        </div>

        <div className={`mx-4 mt-4 rounded-xl text-white text-center py-3 ${expired ? "bg-red-600" : "bg-green-600"}`}>
          <p className="text-[10px] font-semibold tracking-widest uppercase">{expired ? "Expired on" : "Valid till"}</p>
          <p className="text-lg font-extrabold">{fmtDay(account.validTill)}</p>
        </div>

        <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
          {ITEMS.filter((i) => !i.adminOnly || isAdmin).map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition ${active ? "bg-[#2f855a] text-white" : "hover:bg-[#e6f4ed]"}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t mt-auto">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-red-500 hover:bg-red-100">
            <Power size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
