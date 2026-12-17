import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = {
  title: "Achievements",
  description: "Badges and paper milestones earned from your own study activity.",
  robots: { index: false },
};

export default function AchievementsPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="achievements" />
      <Footer />
    </>
  );
}
