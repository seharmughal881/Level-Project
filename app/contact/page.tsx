import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeading from "@/components/papers/PageHeading";
import { FaWhatsapp } from "react-icons/fa";
import { FiPhoneCall, FiMail, FiMapPin } from "react-icons/fi";

export const metadata: Metadata = { title: "Contact Us – PakTestPro" };

const PHONE = "0306-4869689";
const WA = "https://wa.me/923064869689";

export default function ContactPage() {
  return (
    <>
      <Navbar />
      <section className="bg-white py-16 px-4 min-h-[70vh]">
        <PageHeading title="Contact" accent="Us" subtitle="We reply on WhatsApp within office hours, 9am to 9pm." />
        <div className="max-w-4xl mx-auto grid sm:grid-cols-2 gap-6">
          <a href={WA} target="_blank" rel="noopener noreferrer" className="rounded-2xl bg-[#E8F3EA] p-6 flex items-start gap-4 hover:shadow-lg transition">
            <FaWhatsapp className="text-3xl text-[#25D366] mt-1" />
            <div>
              <p className="text-sm text-gray-600">WhatsApp for quick info</p>
              <p className="font-semibold text-[#2f855a] text-lg">{PHONE}</p>
            </div>
          </a>
          <a href={`tel:+92${PHONE.replace(/\D/g, "").slice(1)}`} className="rounded-2xl bg-[#E8F3EA] p-6 flex items-start gap-4 hover:shadow-lg transition">
            <FiPhoneCall className="text-3xl text-[#2f855a] mt-1" />
            <div>
              <p className="text-sm text-gray-600">Call for quick info</p>
              <p className="font-semibold text-[#2f855a] text-lg">{PHONE}</p>
            </div>
          </a>
          <a href="mailto:info@paktestpro.com" className="rounded-2xl bg-[#E8F3EA] p-6 flex items-start gap-4 hover:shadow-lg transition">
            <FiMail className="text-3xl text-[#2f855a] mt-1" />
            <div>
              <p className="text-sm text-gray-600">Email</p>
              <p className="font-semibold text-[#2f855a] text-lg">info@paktestpro.com</p>
            </div>
          </a>
          <div className="rounded-2xl bg-[#E8F3EA] p-6 flex items-start gap-4">
            <FiMapPin className="text-3xl text-[#2f855a] mt-1" />
            <div>
              <p className="text-sm text-gray-600">Office</p>
              <p className="font-semibold text-gray-800">Sher Shah Road, Badami Bagh, Lahore</p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
