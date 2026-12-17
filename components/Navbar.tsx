"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HiMenu, HiX } from "react-icons/hi";
import RegistrationProcedure from "./Regiter";
import { useStore } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Video" },
  { href: "/login", label: "Trial Account" },
  { href: "/past-papers", label: "Past Papers" },
  { href: "/repeated-questions", label: "Repeated Questions" },
  { href: "/mock-tests", label: "Mock Tests" },
  { href: "/student", label: "Student Zone" },
  { href: "/contact", label: "Contact" },
];

const Navbar: React.FC = () => {
  const [showRegister, setShowRegister] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const { ready, session } = useStore();

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const items = (onClick?: () => void) => (
    <>
      <li>
        <Link href="/" onClick={onClick} className={`hover:text-[#2f855a] ${isActive("/") ? "text-[#2f855a]" : ""}`}>
          Home
        </Link>
      </li>
      <li>
        <button
          onClick={() => { setShowRegister(true); onClick?.(); }}
          className="hover:text-[#2f855a]"
        >
          Register Now
        </button>
      </li>
      {LINKS.slice(1).map((l) => (
        <li key={l.href}>
          <Link href={l.href} onClick={onClick} className={`hover:text-[#2f855a] ${isActive(l.href) ? "text-[#2f855a]" : ""}`}>
            {l.label}
          </Link>
        </li>
      ))}
    </>
  );

  const loginButton = (
    <Link href={ready && session ? "/login/dashboard" : "/login"}>
      <button className="bg-[#2f855a] hover:bg-[#276749] text-white px-6 py-2 rounded-md text-sm font-semibold">
        {ready && session ? "DASHBOARD" : "LOGIN"}
      </button>
    </Link>
  );

  return (
    <>
      <nav className="w-full bg-[#E8F3EA] px-4 sm:px-6 md:px-10 py-4 flex items-center justify-between relative z-50">
        <Link href="/" className="flex items-center">
          <img src="/images/logo4.png" alt="PakTestPro" className="h-10 object-contain scale-125 ml-4 md:ml-0" />
        </Link>

        <ul className="hidden md:flex items-center gap-10 text-sm font-medium text-gray-800 ml-16">{items()}</ul>

        <div className="hidden md:block">{loginButton}</div>

        <div className="md:hidden flex items-center gap-4">
          <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu" className="text-gray-800 hover:text-[#2f855a] focus:outline-none">
            {menuOpen ? <HiX size={28} /> : <HiMenu size={28} />}
          </button>
        </div>

        {menuOpen && (
          <div className="absolute top-full left-0 w-full bg-[#E8F3EA] shadow-md md:hidden z-40">
            <ul className="flex flex-col items-center py-4 gap-4 text-gray-800 font-medium">
              {items(() => setMenuOpen(false))}
              <li>{loginButton}</li>
            </ul>
          </div>
        )}
      </nav>

      {showRegister && <RegistrationProcedure onClose={() => setShowRegister(false)} />}
    </>
  );
};

export default Navbar;
