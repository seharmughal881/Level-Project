import Link from "next/link";
import { BookOpen, Home, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CLASSES } from "@/lib/papers/taxonomy";

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-xl w-full text-center">
          <p className="text-7xl font-black text-emerald-600">404</p>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">We could not find that page</h1>
          <p className="mt-2 text-gray-600">
            The paper, subject or page you asked for does not exist or has moved. Try the archive or search for it.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-700">
              <Home size={16} /> Home
            </Link>
            <Link href="/past-papers" className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              <BookOpen size={16} /> Past papers
            </Link>
            <Link href="/search" className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50">
              <Search size={16} /> Search
            </Link>
          </div>
          <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CLASSES.map((c) => (
              <Link key={c.id} href={`/past-papers/${c.id}`} className={`rounded-xl bg-gradient-to-br ${c.gradient} p-4 text-white font-bold shadow-sm hover:opacity-90`}>
                {c.label}
                <span className="block text-xs font-medium opacity-90">{c.title}</span>
              </Link>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
