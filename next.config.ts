import type { NextConfig } from "next";
import legacy from "./data/legacy-routes.json";

const legacyRedirects = Object.entries({ ...legacy.classPages, ...legacy.subjectPages }).map(
  ([source, destination]) => ({ source, destination, permanent: true }),
);

/**
 * Identifies this build to the service worker, which registers as /sw.js?v=<id>.
 * A changed id means a new worker, which retires HTML cached against the previous build's
 * JavaScript chunks. The commit sha is used where the host provides one so that rebuilding
 * the same commit does not needlessly invalidate every phone's cache.
 */
const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ??
  process.env.GITHUB_SHA?.slice(0, 12) ??
  Date.now().toString(36);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },

  async headers() {
    return [
      {
        // The worker must never be served from the HTTP cache, or a deploy can take a day to
        // reach a device. Scope is set explicitly so it may control the whole origin.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        // Papers under /public are immutable in practice: a board paper does not change once
        // published. A long max-age keeps a repeat visit off the network entirely.
        source: "/pdfs/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
      {
        // Private by definition: keep the institute portal out of every shared cache and proxy.
        source: "/login/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, private" }],
      },
    ];
  },

  async redirects() {
    return [
      ...legacyRedirects,
      // Any other old /PDF*, /past/* URL falls back to the class index.
      { source: "/PDF/:path*", destination: "/past-papers/9", permanent: true },
      { source: "/PDF10/:path*", destination: "/past-papers/10", permanent: true },
      { source: "/PDF11/:path*", destination: "/past-papers/11", permanent: true },
      { source: "/PDF12/:path*", destination: "/past-papers/12", permanent: true },
      { source: "/past/:path*", destination: "/past-papers", permanent: true },
    ];
  },
};

export default nextConfig;
