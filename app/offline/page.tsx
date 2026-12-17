import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff, Download, RefreshCw, Smartphone } from "lucide-react";
import OfflineLibrary from "@/components/offline/OfflineLibrary";

// The page the service worker falls back to when a request cannot be served from the network
// or the cache. It is precached on install, so it must stand on its own: every link below
// points at something that works without a connection.
export const metadata: Metadata = { title: "You are offline", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col px-4 py-12">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8F3EA] text-[#2f855a]">
        <CloudOff size={24} aria-hidden />
      </span>
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">You are offline</h1>
      <p className="mt-2 text-sm leading-relaxed text-gray-600">
        This page has not been opened on this device before, so there is no copy saved to show you. Pages you have
        already visited, and papers you saved, still open normally.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link
          href="/student/downloads"
          className="inline-flex items-center gap-2 rounded-md bg-[#2f855a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#276749]"
        >
          <Download size={16} aria-hidden /> My saved papers
        </Link>
        <Link
          href="/past-papers"
          className="inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-[#2f855a]"
        >
          Past papers
        </Link>
        <a
          href="/offline"
          className="inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-[#2f855a]"
        >
          <RefreshCw size={16} aria-hidden /> Try again
        </a>
      </div>

      <OfflineLibrary />

      <section className="mt-10 rounded-2xl border border-gray-200 bg-gray-50 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Smartphone size={16} aria-hidden /> Keep papers with you
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-gray-600">
          On any paper, press <strong>Save for offline</strong> before you lose signal. Saved papers open from your
          device with no data use at all. To install PakTestPro on your home screen: on Android, open the browser menu
          and choose <strong>Install app</strong>; on iPhone, open <strong>Share</strong> and choose{" "}
          <strong>Add to Home Screen</strong>.
        </p>
      </section>
    </main>
  );
}
