import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = { title: "My papers", robots: { index: false } };

export default function LibraryPage() {
  return (
    <>
      <Navbar />
      <StudentShell page="library" />
      <Footer />
    </>
  );
}
