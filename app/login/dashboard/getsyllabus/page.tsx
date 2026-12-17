"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { SUBJECTS, isClassId } from "@/lib/papers/taxonomy";
import { groupSubjects } from "@/lib/papers/model";
import { paperCount } from "@/lib/papers/stats";

// Books for classes without past papers (1st–8th). Shown for completeness; the
// paper builder itself only works for 9th–12th where past papers exist.
const JUNIOR_BOOKS: Record<number, string[]> = {
  1: ["English", "Urdu", "General Science", "Mathematics", "Islamiat"],
  2: ["English", "Urdu", "General Science", "Mathematics", "Islamiat"],
  3: ["English", "Urdu", "General Science", "Mathematics", "Islamiat"],
  4: ["English", "Urdu", "General Science", "Mathematics", "Islamiat", "Social Studies"],
  5: ["English", "Urdu", "General Science", "Mathematics", "Islamiat", "Social Studies"],
  6: ["English", "Urdu Lazmi", "Mathematics", "General Knowledge", "Computer", "History", "Geography", "Islamiat Lazmi", "Ikhlaqiat"],
  7: ["English", "Urdu Lazmi", "Mathematics", "General Knowledge", "Computer", "History", "Geography", "Islamiat Lazmi", "Ikhlaqiat"],
  8: ["English", "Urdu Lazmi", "Mathematics", "Computer", "History", "Geography", "Islamiat Lazmi", "Ikhlaqiat", "Tarjuma tul Quran", "Punjabi", "Zarai Taleem"],
};

const classGradients = [
  "from-blue-400 to-blue-600",
  "from-green-400 to-green-600",
  "from-purple-400 to-purple-600",
  "from-pink-400 to-pink-600",
  "from-yellow-400 to-yellow-500",
  "from-indigo-400 to-indigo-600",
];

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

function Loader() {
  return (
    <div className="absolute inset-0 flex items-center justify-center z-50 bg-white/50">
      <div className="relative flex items-center justify-center">
        <div className="w-20 h-20 border-4 border-[#D0E8D5] border-t-transparent rounded-full animate-spin" />
        <span className="absolute text-black font-bold text-sm">PTP</span>
      </div>
    </div>
  );
}

export default function SyllabusPage() {
  const router = useRouter();
  const [step, setStep] = useState<"syllabus" | "classes" | "books">("syllabus");
  const [selectedClass, setSelectedClass] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const classes = Array.from({ length: 12 }, (_, i) => i + 1);

  const go = (fn: () => void, ms = 500) => {
    setLoading(true);
    setTimeout(() => { setLoading(false); fn(); }, ms);
  };

  const handleBack = () => {
    setNotice(null);
    if (step === "syllabus") router.push("/login/dashboard");
    else if (step === "classes") setStep("syllabus");
    else setStep("classes");
  };

  const handleBookClick = (cls: number, slug?: string) => {
    if (isClassId(cls) && slug) {
      go(() => router.push(`/login/dashboard/generate/${cls}/${slug}`), 400);
    } else {
      setNotice(`Past papers for ${ordinal(cls)} class are not available – paper generation covers 9th to 12th class.`);
    }
  };

  return (
    <div className="flex flex-col bg-white relative min-h-[70vh]">
      <div className="flex items-center mb-6">
        <button onClick={handleBack} aria-label="Back" className="mr-4 text-gray-600 hover:text-gray-900 text-2xl">←</button>
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            {step === "syllabus" && "Select Syllabus"}
            {step === "classes" && "PTB Classes"}
            {step === "books" && selectedClass && `PTB Books – ${ordinal(selectedClass)} Class`}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Step {step === "syllabus" ? 1 : step === "classes" ? 2 : 3} of 4 · Syllabus → Class → Book → Build paper
          </p>
        </div>
      </div>

      {loading && <Loader />}

      {notice && (
        <div className="mb-6 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3 flex justify-between gap-4">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="font-semibold">✕</button>
        </div>
      )}

      {step === "syllabus" && (
        <div className="flex justify-start gap-4 flex-wrap">
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => go(() => setStep("classes"))}
            className="w-[220px] bg-gradient-to-r from-green-200 to-green-400 rounded-2xl shadow-lg p-4 flex flex-col items-center cursor-pointer hover:shadow-xl"
          >
            <img src="/images/punjab.png" alt="PTB" className="w-28 h-28 object-contain mb-3" />
            <h3 className="text-xl font-bold text-center">PTB Syllabus</h3>
            <p className="text-sm text-center">1st – 12th</p>
          </motion.button>
        </div>
      )}

      {step === "classes" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6">
          {classes.map((cls, idx) => (
            <motion.button
              key={cls}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              onClick={() => go(() => { setSelectedClass(cls); setStep("books"); })}
              className={`relative bg-gradient-to-r ${classGradients[idx % classGradients.length]} rounded-2xl shadow-lg p-6 flex items-center justify-center cursor-pointer hover:shadow-xl text-white font-bold`}
            >
              {ordinal(cls)} Class
              {isClassId(cls) && (
                <span className="absolute bottom-2 right-3 text-[10px] font-medium bg-white/30 rounded-full px-2 py-0.5">
                  {paperCount(cls)} papers
                </span>
              )}
            </motion.button>
          ))}
        </div>
      )}

      {step === "books" && selectedClass && (
        isClassId(selectedClass) ? (
          <div className="space-y-8">
            {groupSubjects(SUBJECTS[selectedClass]).map((g) => (
              <div key={g.group}>
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">{g.group}</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {g.subjects.map((s) => {
                    const n = paperCount(selectedClass, s.slug);
                    return (
                      <motion.button
                        key={s.slug}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        onClick={() => handleBookClick(selectedClass, s.slug)}
                        className="bg-white rounded-xl shadow p-4 flex flex-col items-center cursor-pointer hover:shadow-lg border border-transparent hover:border-[#2f855a] text-left"
                      >
                        <span className="w-14 h-14 rounded-xl bg-[#E8F3EA] text-[#2f855a] font-bold text-xl flex items-center justify-center mb-2">
                          {s.name.replace(/[()]/g, "").split(" ").slice(0, 2).map((w) => w[0]).join("")}
                        </span>
                        <p className="font-bold text-center leading-tight">{s.urdu ?? s.name}</p>
                        {s.urdu && <p className="text-xs text-gray-500">{s.name}</p>}
                        <p className={`text-[11px] mt-2 rounded-full px-2 py-0.5 ${n ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-400"}`}>
                          {n ? `${n} past papers` : "no papers yet"}
                        </p>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {JUNIOR_BOOKS[selectedClass]?.map((name) => (
              <button
                key={name}
                onClick={() => handleBookClick(selectedClass)}
                className="bg-white rounded-xl shadow p-4 flex flex-col items-center cursor-pointer hover:shadow-lg opacity-80"
              >
                <span className="w-14 h-14 rounded-xl bg-gray-100 text-gray-500 font-bold text-xl flex items-center justify-center mb-2">
                  {name.split(" ").slice(0, 2).map((w) => w[0]).join("")}
                </span>
                <p className="font-bold text-center">{name}</p>
                <p className="text-xs text-gray-400 mt-1">{ordinal(selectedClass)} Class</p>
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}
