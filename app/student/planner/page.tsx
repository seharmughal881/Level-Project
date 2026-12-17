import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = {
  title: "Study planner",
  description: "Plan your Punjab Board preparation day by day: chapters, daily targets, revision schedule and progress.",
  robots: { index: false },
};

export default function PlannerPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="planner" />
      <Footer />
    </>
  );
}
