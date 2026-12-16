import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import WhyPTP from "@/components/Ptp";
import PageHeading from "@/components/papers/PageHeading";

export const metadata: Metadata = { title: "Video Demo – PakTestPro" };

// Paste the YouTube embed URL here once the demo is recorded, e.g.
// "https://www.youtube-nocookie.com/embed/VIDEO_ID"
const DEMO_VIDEO_URL = "";

const STEPS = [
  { n: 1, title: "Login", text: "Sign in with your institute account or a sub-user account created by your admin." },
  { n: 2, title: "Pick class & book", text: "Choose the PTB syllabus, the class (1st to 12th) and the subject book." },
  { n: 3, title: "Build the paper", text: "Select the past papers and boards you want to base your test on, name the exam and save." },
  { n: 4, title: "Download & print", text: "Every saved paper is in your Saved Papers list, ready to open, download or print." },
];

export default function DemoPage() {
  return (
    <>
      <Navbar />
      <section className="bg-white py-16 px-4">
        <PageHeading title="Video" accent="Demo" subtitle="See how an institute generates and saves papers in PakTestPro." />
        <div className="max-w-4xl mx-auto">
          {DEMO_VIDEO_URL ? (
            <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-xl bg-black">
              <iframe
                className="w-full h-full"
                src={DEMO_VIDEO_URL}
                title="PakTestPro demo video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-xl bg-[#1f3d2b] text-white flex flex-col items-center justify-center text-center px-6">
              <p className="text-2xl font-bold">Demo video coming soon</p>
              <p className="text-sm opacity-80 mt-2 max-w-md">
                WhatsApp us on <a className="font-semibold underline" href="https://wa.me/923064869689" target="_blank" rel="noopener noreferrer">0306-4869689</a> and we will send you a live walkthrough of the paper generator.
              </p>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-6 mt-14">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl bg-[#E8F3EA] p-6 flex gap-4">
                <span className="w-10 h-10 shrink-0 rounded-full bg-[#2f855a] text-white font-bold flex items-center justify-center">{s.n}</span>
                <div>
                  <h3 className="font-semibold text-gray-900">{s.title}</h3>
                  <p className="text-sm text-gray-600 mt-1">{s.text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Link href="/login" className="inline-block bg-[#2f855a] hover:bg-[#276749] text-white px-8 py-3 rounded-lg font-semibold">
              Try the trial account
            </Link>
          </div>
        </div>
      </section>
      <WhyPTP />
      <Footer />
    </>
  );
}
