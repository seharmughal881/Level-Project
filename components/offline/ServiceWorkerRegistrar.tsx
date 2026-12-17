"use client";

// Registers the service worker. Mounted once, from the root layout.
//
// The build id rides on the registration URL. A new deploy therefore means a new worker file,
// which installs, takes over immediately (see sw.js) and drops the previous build's cached
// HTML — without it, a phone could keep serving pages that point at JavaScript chunks the
// server no longer has.
import { useEffect } from "react";

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "dev";

export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    // In development Next.js serves uncacheable, frequently changing chunks; a worker in front
    // of that only produces confusing stale pages. A worker left behind by a local `next start`
    // would keep doing exactly that, so clear any that is still registered.
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {
          /* nothing registered, or the browser refused: either way, nothing to clean up */
        });
      return;
    }

    let cancelled = false;

    const register = async () => {
      try {
        if (cancelled) return;
        await navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(BUILD_ID)}`, { scope: "/" });
      } catch {
        // No service worker: the site keeps working, just without offline support.
      }
    };

    // Registration competes with the page's own requests for a narrow pipe. Wait for the load
    // event so a first visit on a slow connection is not made slower by it.
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", () => void register(), { once: true });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
