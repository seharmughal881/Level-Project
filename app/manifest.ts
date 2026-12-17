import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Served at /manifest.webmanifest and linked from the root layout by Next.
//
// `start_url` is the past-paper index rather than the marketing home page: someone who installs
// this has come for papers. `id` is fixed so the installed app keeps its identity if start_url
// ever changes. The maskable icons are the ones an Android launcher uses; the wordmark icons
// stay for everything that renders an icon untouched.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/?app=1",
    name: `${SITE.name} – ${SITE.tagline}`,
    short_name: SITE.name,
    description:
      "Punjab board past papers for 9th to 12th class, all nine boards, with solved papers and a test paper generator. Save papers to read without internet.",
    start_url: "/past-papers?app=1",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#ffffff",
    theme_color: SITE.themeColor,
    lang: "en-PK",
    dir: "ltr",
    categories: ["education", "books"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Past papers", short_name: "Papers", url: "/past-papers" },
      { name: "Saved for offline", short_name: "Offline", url: "/student/downloads" },
      { name: "My dashboard", short_name: "Dashboard", url: "/student" },
    ],
  };
}
