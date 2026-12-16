"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { FiMail } from "react-icons/fi";
import { HiX } from "react-icons/hi";

interface ForgotProps {
  onClose: () => void;
}

const WA = "https://wa.me/923064869689?text=";

const Forgot: React.FC<ForgotProps> = ({ onClose }) => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-24 px-4" onClick={onClose}>
      <motion.form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative bg-white w-full max-w-[340px] rounded-2xl px-6 py-7"
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 text-gray-400 hover:text-gray-600">
          <HiX size={20} />
        </button>

        <div className="flex justify-center mb-4">
          <div className="w-12 h-12 rounded-full bg-[#E0F1E9] flex items-center justify-center">
            <FiMail className="text-2xl text-[#2f855a]" />
          </div>
        </div>

        <h2 className="text-xl font-bold text-center text-gray-900">Forgot Password</h2>

        {sent ? (
          <div className="text-sm text-gray-600 text-center mt-3 space-y-3">
            <p>
              Password resets are handled by the PakTestPro team. Send your registered email
              <strong className="text-gray-800"> {email}</strong> to us on WhatsApp and we will reset it within 2 hours.
            </p>
            <a
              href={WA + encodeURIComponent(`Please reset the password for my PakTestPro account: ${email}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full bg-[#25D366] hover:bg-[#1ebe5b] text-white py-2.5 rounded-xl font-semibold text-sm transition"
            >
              Open WhatsApp (0306-4869689)
            </a>
            <button type="button" onClick={onClose} className="text-xs text-gray-400 hover:text-gray-600">Close</button>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-500 text-center mt-1 mb-5">Enter your registered email</p>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="forgot-email">Email Address</label>
              <div className="flex items-center border rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-[#2f855a]">
                <FiMail className="text-gray-400 mr-2" />
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full outline-none text-sm"
                />
              </div>
            </div>
            <button type="submit" className="w-full bg-[#2f855a] hover:bg-[#276749] text-white py-2.5 rounded-xl font-semibold text-sm transition">
              CONTINUE
            </button>
          </>
        )}
      </motion.form>
    </div>
  );
};

export default Forgot;
