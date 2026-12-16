"use client";

import React from "react";
import { X } from "lucide-react";

const REQUIREMENTS = [
  "Institute Name",
  "Institute Address",
  "Institute Monogram",
  "Principal Name",
  "Principal Number",
  "Email Address",
];

const PAYMENTS = [
  { method: "Easypaisa", number: "0306-4869689", title: "Mirza Sajawal Baig" },
  { method: "Jazzcash", number: "0306-4869689", title: "Mirza Sajawal Baig" },
  { method: "Askari Bank", number: "00633230001074", title: "Mirza Sajawal Baig" },
];

const WHATSAPP = "https://wa.me/923064869689?text=" + encodeURIComponent("Assalam o Alaikum, I want to register my institute on PakTestPro.");

const RegistrationProcedure = ({ onClose, inline = false }: { onClose?: () => void; inline?: boolean }) => {
  const card = (
    <div className="bg-white w-full max-w-4xl mx-auto rounded-xl shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 bg-[#2f855a]">
        <h2 className="text-white text-lg font-semibold">Registration Procedure</h2>
        {!inline && (
          <button onClick={onClose} aria-label="Close" className="text-white hover:opacity-80">
            <X size={22} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 px-6 py-6">
        <div>
          <h3 className="text-lg font-semibold text-[#2f855a] mb-4">Registration Requirements</h3>
          <ul className="space-y-3 text-gray-700 text-sm">
            {REQUIREMENTS.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="text-[#2f855a] font-bold">→</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 text-sm text-gray-600 leading-relaxed">
            <p>
              WhatsApp the above info on{" "}
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#2f855a] hover:underline">
                0306-4869689
              </a>
            </p>
            <p className="mt-1">Account registration process will start after transaction.</p>
            <p className="mt-1"><strong>2 hours</strong> will be required for account proceeding.</p>
          </div>
          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-5 bg-[#25D366] hover:bg-[#1ebe5b] text-white text-sm font-semibold px-5 py-2.5 rounded-lg"
          >
            Register via WhatsApp
          </a>
        </div>

        <div className="border-t md:border-t-0 md:border-l border-gray-200 md:pl-6">
          <h3 className="text-lg font-semibold text-[#2f855a] mb-4">Payment Methods</h3>
          {PAYMENTS.map((p, i) => (
            <div key={p.method}>
              {i > 0 && <hr className="my-4" />}
              <p className="font-semibold text-gray-800">{p.method}</p>
              <p className="text-sm text-gray-600 mt-1">Account Number: {p.number}</p>
              <p className="text-sm text-gray-600">Account Title: {p.title}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (inline) return card;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4" onClick={onClose}>
      <div className="w-full" onClick={(e) => e.stopPropagation()}>{card}</div>
    </div>
  );
};

export default RegistrationProcedure;
