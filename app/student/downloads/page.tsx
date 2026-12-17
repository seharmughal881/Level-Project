import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = { title: "Offline downloads", robots: { index: false } };

export default function DownloadsPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="downloads" />
      <Footer />
    </>
  );
}
