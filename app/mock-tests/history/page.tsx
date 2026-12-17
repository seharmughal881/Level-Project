import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import HistoryPanel from "@/components/mock/HistoryPanel";

export const metadata: Metadata = {
  title: "My Mock Test History – PakTestPro",
  description: "Every mock examination you have attempted on this device, with marks, percentage, grade, time consumed and subject performance.",
  robots: { index: false },
};

export default function MockHistoryPage() {
  return (
    <>
      <Navbar />
      <section className="w-full min-h-screen bg-white py-12 px-4">
        <PageHeading
          title="Test"
          accent="History"
          subtitle="Saved on this device · included when you export your data from the student settings"
          crumbs={[
            { href: "/mock-tests", label: "Mock Tests" },
            { href: "/mock-tests/history", label: "History" },
          ]}
        />
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex justify-end">
            <Link href="/mock-tests" className="inline-flex items-center gap-2 rounded-lg bg-[#2f855a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#276749]">
              <PlusCircle size={16} /> New mock test
            </Link>
          </div>
          <HistoryPanel />
        </div>
      </section>
      <Footer />
    </>
  );
}
