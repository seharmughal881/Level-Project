import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = {
  title: "My progress",
  description: "Subject-by-subject completion, weekly study goals, your learning streak and what is due for revision.",
  robots: { index: false },
};

export default function ProgressPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="progress" />
      <Footer />
    </>
  );
}
