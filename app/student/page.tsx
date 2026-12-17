import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = { title: "Student dashboard", description: "Track your past-paper preparation: progress by subject, daily targets and exam countdown.", robots: { index: false } };

export default function StudentPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="dashboard" />
      <Footer />
    </>
  );
}
