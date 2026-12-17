import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = {
  title: "My statistics",
  description: "Your own learning statistics: papers studied, streaks, study pattern and daily challenge record.",
  robots: { index: false },
};

export default function StatsPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="stats" />
      <Footer />
    </>
  );
}
