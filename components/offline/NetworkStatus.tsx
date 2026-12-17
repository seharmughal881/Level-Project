"use client";

// The connection indicator. Offline, it stays on screen with a way to reach the saved papers;
// when the connection returns it says so once and gets out of the way.
//
// Deliberately plain CSS transitions rather than an animation library: this mounts on every
// page, including the first paint on a low-end phone.
import Link from "next/link";
import { CloudOff, Wifi } from "lucide-react";
import { useOnline } from "@/lib/offline/hooks";

export default function NetworkStatus() {
  const { online, justReconnected } = useOnline();

  if (online && !justReconnected) return null;

  const offline = !online;

  return (
    <div
      role="status"
      aria-live="polite"
      // viewportFit is "cover", so the bar has to clear the home indicator itself.
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      className={`fixed inset-x-0 bottom-0 z-[60] flex items-center justify-center gap-2 px-4 pt-2 text-sm font-medium text-white shadow-lg transition-colors ${
        offline ? "bg-gray-800" : "bg-[#2f855a]"
      }`}
    >
      {offline ? (
        <>
          <CloudOff size={16} aria-hidden />
          <span>You are offline. Saved papers still work.</span>
          <Link href="/student/downloads" className="underline underline-offset-2 hover:text-emerald-200">
            My downloads
          </Link>
        </>
      ) : (
        <>
          <Wifi size={16} aria-hidden />
          <span>Back online.</span>
        </>
      )}
    </div>
  );
}
