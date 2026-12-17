// Site-wide constants. The public origin is read from NEXT_PUBLIC_SITE_URL so staging and
// production builds emit the right absolute URLs in the sitemap, robots and Open Graph tags.
export const SITE = {
  name: "PakTestPro",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://paktestpro.com").replace(/\/+$/, ""),
  tagline: "Punjab Board Past Papers & Test Paper Generator",
  themeColor: "#2f855a",
} as const;

export const absoluteUrl = (path: string) => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;
