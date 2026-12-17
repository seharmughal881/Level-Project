import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StudentShell from "@/components/student/StudentShell";

export const metadata: Metadata = {
  title: "Daily challenge",
  description: "One set of real Punjab board past-paper questions a day, chosen for your class and subjects.",
  robots: { index: false },
};

export default function ChallengePage() {
  return (
    <>
      <Navbar />
      <StudentShell page="challenge" />
      <Footer />
    </>
  );
}
