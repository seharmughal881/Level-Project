import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = { title: "Student settings", robots: { index: false } };

export default function StudentSettingsPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="settings" />
      <Footer />
    </>
  );
}
