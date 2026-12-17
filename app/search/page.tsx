import type { Metadata } from "next";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import SearchBox from "@/components/search/SearchBox";
import { totalPaperCount, dataYearRange } from "@/lib/papers/stats";

export const metadata: Metadata = {
  title: "Search past papers",
  description: "Search Punjab board past papers by class, subject, board and year.",
};

export default function SearchPage() {
  const [lo, hi] = dataYearRange();
  return (
    <>
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 py-12">
        <PageHeading
          title="Search"
          accent="Past Papers"
          subtitle={`${totalPaperCount().toLocaleString("en-US")} papers, ${lo}–${hi}. Type anything: “9th physics lahore 2023”, “fsc part 2 chemistry pdf”, “urdu 2019”.`}
          crumbs={[{ href: "/", label: "Home" }, { href: "/past-papers", label: "Past papers" }, { href: "/search", label: "Search" }]}
        />
        <Suspense fallback={<div className="h-12 rounded-xl bg-gray-100 animate-pulse" />}>
          <SearchBox />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
