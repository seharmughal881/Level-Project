import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import RegistrationProcedure from "@/components/Regiter";

export const metadata: Metadata = { title: "Register – PakTestPro" };

export default function RegisterPage() {
  return (
    <>
      <Navbar />
      <section className="min-h-[70vh] bg-[#E8F3EA] py-16 px-4">
        <RegistrationProcedure inline />
      </section>
      <Footer />
    </>
  );
}
