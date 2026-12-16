import type { NextConfig } from "next";
import legacy from "./data/legacy-routes.json";

const legacyRedirects = Object.entries({ ...legacy.classPages, ...legacy.subjectPages }).map(
  ([source, destination]) => ({ source, destination, permanent: true }),
);

const nextConfig: NextConfig = {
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
