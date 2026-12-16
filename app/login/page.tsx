"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FiMail, FiLock } from "react-icons/fi";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import Forgot from "@/components/Forgot";
import { DEMO_ACCOUNT, login } from "@/lib/store";

const LoginPage: React.FC = () => {
  const router = useRouter();
  const [showForgot, setShowForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    router.replace("/login/dashboard");
  };

  const fillDemo = () => {
    setEmail(DEMO_ACCOUNT.email);
    setPassword(DEMO_ACCOUNT.password);
    setError(null);
  };

  return (
    <>
      <section className="relative min-h-screen bg-[#E8F3EA] flex items-start justify-center px-4 pt-24 overflow-hidden">
        <div className="absolute -left-32 top-1/4 w-[260px] h-[260px] bg-[#cceedd] rounded-full opacity-30" />
        <div className="absolute -right-32 bottom-20 w-[240px] h-[240px] bg-[#cceedd] rounded-full opacity-30" />

        <motion.form
          onSubmit={submit}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="relative z-10 bg-white w-full max-w-[340px] rounded-2xl px-6 py-6 shadow-xl"
        >
          <Link href="/" className="absolute top-3 left-4 text-xs text-gray-400 hover:text-[#2f855a]">← Home</Link>

          <div className="flex justify-center mb-3 mt-2">
            <div className="w-12 h-12 rounded-full bg-[#E0F1E9] flex items-center justify-center">
              <FiLock className="text-2xl text-[#2f855a]" />
            </div>
          </div>

          <h2 className="text-xl font-bold text-center text-gray-900">Welcome Back!</h2>
          <p className="text-sm text-gray-500 text-center mt-1 mb-4">Login to your account</p>

          <div className="mb-3">
            <label className="text-sm font-medium text-gray-700 mb-1 block" htmlFor="email">Email Address</label>
            <div className="flex items-center border rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-[#2f855a]">
              <FiMail className="text-gray-400 mr-2" />
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full outline-none text-sm"
              />
            </div>
          </div>

          <div className="mb-2">
            <label className="text-sm font-medium text-gray-700 mb-1 block" htmlFor="password">Password</label>
            <div className="flex items-center border rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-[#2f855a]">
              <FiLock className="text-gray-400 mr-2" />
              <input
                id="password"
                type={showPw ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full outline-none text-sm"
              />
              <button type="button" onClick={() => setShowPw((v) => !v)} aria-label="Toggle password" className="text-gray-400">
                {showPw ? <AiOutlineEyeInvisible /> : <AiOutlineEye />}
              </button>
            </div>
          </div>

          <div className="text-right mb-3">
            <button type="button" onClick={() => setShowForgot(true)} className="text-sm text-red-500 hover:underline">
              Forgot Password?
            </button>
          </div>

          {error && <p className="mb-3 rounded-md bg-red-50 text-red-600 text-xs px-3 py-2">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-[#2f855a] hover:bg-[#276749] disabled:opacity-60 text-white py-2.5 rounded-xl font-semibold text-sm transition"
          >
            {busy ? "Signing in…" : "LOGIN →"}
          </button>

          <div className="mt-4 rounded-lg bg-[#E8F3EA] px-3 py-2 text-[11px] text-gray-600">
            <p className="font-semibold text-gray-700">Trial account</p>
            <p>
              {DEMO_ACCOUNT.email} / {DEMO_ACCOUNT.password}{" "}
              <button type="button" onClick={fillDemo} className="text-[#2f855a] font-semibold hover:underline">fill in</button>
            </p>
          </div>
        </motion.form>
      </section>

      {showForgot && <Forgot onClose={() => setShowForgot(false)} />}
    </>
  );
};

export default LoginPage;
