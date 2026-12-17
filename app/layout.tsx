import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";
import { dataYearRange, totalPaperCount } from "@/lib/papers/stats";
import ServiceWorkerRegistrar from "@/components/offline/ServiceWorkerRegistrar";
import NetworkStatus from "@/components/offline/NetworkStatus";
import InstallPrompt from "@/components/offline/InstallPrompt";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const [firstYear, lastYear] = dataYearRange();
const description = `Generate board-pattern test papers for 9th to 12th class and view or download ${totalPaperCount().toLocaleString("en-US")} Punjab board past papers ${firstYear}–${lastYear} from all nine boards, with solved papers.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} – ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description,
  applicationName: SITE.name,
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: `${SITE.name} – ${SITE.tagline}`,
    description,
    locale: "en_PK",
  },
  twitter: { card: "summary", title: `${SITE.name} – ${SITE.tagline}`, description },
  robots: { index: true, follow: true },
  icons: { icon: "/favicon.ico", apple: "/icons/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: SITE.themeColor,
  width: "device-width",
  initialScale: 1,
  // An installed app draws behind the system bars on notched phones.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
        {/* Offline support. All three render nothing until the browser gives them something to do. */}
        <ServiceWorkerRegistrar />
        <NetworkStatus />
        <InstallPrompt />
      </body>
    </html>
  );
}
