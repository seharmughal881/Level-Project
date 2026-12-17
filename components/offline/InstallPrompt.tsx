"use client";

// "Add to Home screen". Chrome on Android fires beforeinstallprompt when the site meets the
// install criteria; this keeps the event and shows one unobtrusive bar, dismissible for good.
//
// iOS Safari never fires it and has no API to install, so there it stays hidden — a bar the
// student cannot act on is worse than none. The /offline page explains the Share-menu route.
import { useCallback, useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useOnline } from "@/lib/offline/hooks";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "ptp.install.dismissed";

export default function InstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  // Offline, the connection bar owns the bottom of the screen and installing cannot proceed.
  const { online } = useOnline();

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      /* private mode: treat as not dismissed */
    }
    if (dismissed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it, so the bar below can trigger it at a better moment
      setEvent(e as InstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* nothing to remember it with; the bar returns next visit */
    }
  }, []);

  const install = useCallback(async () => {
    if (!event) return;
    setVisible(false);
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      /* the browser decided not to show it; nothing to report */
    }
    setEvent(null);
  }, [event]);

  if (!visible || !event || !online) return null;

  return (
    <div
      // Clear of the home indicator, now that the viewport is drawn edge to edge.
      style={{ bottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      className="fixed inset-x-2 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3 shadow-lg sm:inset-x-auto sm:right-4"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F3EA] text-[#2f855a]">
        <Download size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-800">Install PakTestPro</p>
        <p className="text-xs text-gray-600">Open past papers from your home screen, even without internet.</p>
      </div>
      <button
        type="button"
        onClick={() => void install()}
        className="shrink-0 rounded-md bg-[#2f855a] px-3 py-2 text-sm font-semibold text-white hover:bg-[#276749]"
      >
        Install
      </button>
      <button type="button" onClick={dismiss} aria-label="Not now" className="shrink-0 text-gray-400 hover:text-gray-600">
        <X size={18} />
      </button>
    </div>
  );
}
