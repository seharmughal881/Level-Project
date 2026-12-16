"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./components/Sidebar";
import AdminNavbar from "./components/AdminNavbar";
import { useStore } from "@/lib/store";

function Loader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="relative flex items-center justify-center">
        <div className="w-20 h-20 border-4 border-[#D0E8D5] border-t-transparent rounded-full animate-spin" />
        <span className="absolute text-black font-bold text-sm">PTP</span>
      </div>
    </div>
  );
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { ready, session } = useStore();
  const isLoginPage = pathname === "/login";

  useEffect(() => {
    if (!ready) return;
    if (!session && !isLoginPage) router.replace("/login");
    if (session && isLoginPage) router.replace("/login/dashboard");
  }, [ready, session, isLoginPage, router]);

  if (isLoginPage) {
    if (ready && session) return <Loader />;
    return <div className="min-h-screen bg-[#E8F3EA]">{children}</div>;
  }

  if (!ready || !session) return <Loader />;

  return (
    <div className="flex h-screen bg-white overflow-hidden">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
