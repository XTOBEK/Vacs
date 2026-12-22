import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Home, ArrowLeft } from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import warmHomeImg from "../../assets/images/vacs_warm_home_404_1797950106032.jpg";

export default function NotFound() {
  const navigate = useNavigate();

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  return (
    <MainLayout>
      <SEOHead
        title="Page Not Found | Visiting Angels Caregivers Solutions"
        description="We could not find that page. Return safely to Visiting Angels Caregivers Solutions home page."
      />

      <section className="min-h-[calc(100dvh-64px)] bg-[#FAF7F2] pt-20 sm:pt-24 lg:pt-32 pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 flex items-center justify-center font-sans">
        <div className="max-w-5xl w-full mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
          >
            {/* Warm doorway illustration */}
            <div className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-md lg:max-w-none rounded-3xl overflow-hidden bg-[#FDFBF7] border border-[#EAE0CF] shadow-[0_18px_45px_-28px_rgba(33,46,97,0.35)]">
                <img
                  src={warmHomeImg}
                  alt="Warm sunlit doorway welcoming you back home"
                  className="w-full h-auto object-cover aspect-[4/3] block"
                />
              </div>
            </div>

            {/* Friendly message and actions */}
            <div className="lg:col-span-6 text-center lg:text-left space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#86602B]">
                  <span>Error 404</span>
                  <span className="mx-2 text-[#CEA663]" aria-hidden="true">·</span>
                  <span>Page Not Found</span>
                </p>

                <h1 className="text-[clamp(2rem,4vw,3rem)] font-bold text-[#212E61] leading-[1.12] tracking-tight text-balance">
                  Looks like you took a wrong turn
                </h1>

                <p className="text-base sm:text-lg text-[#4B5565] leading-relaxed max-w-md mx-auto lg:mx-0">
                  We could not find this page. It may have moved, or the link might be old. Let’s get you back home.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  to="/"
                  className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-semibold shadow-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#212E61]"
                >
                  <Home size={18} className="text-[#CEA663] shrink-0" />
                  <span>Return to Home</span>
                </Link>

                <button
                  type="button"
                  onClick={handleGoBack}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-white hover:bg-[#F5EFE4] text-[#212E61] border border-[#DED2BE] text-sm font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#212E61]"
                >
                  <ArrowLeft size={16} className="shrink-0" />
                  <span>Go Back</span>
                </button>
              </div>

              <div className="pt-6 border-t border-[#E8DFCE]">
                <p className="text-xs font-medium text-[#667085] mb-2">
                  Looking for something else?
                </p>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-1 text-sm font-semibold text-[#212E61]">
                  <Link
                    to="/services"
                    className="inline-flex items-center min-h-[44px] hover:text-[#86602B] hover:underline underline-offset-4 transition-colors"
                  >
                    Our Services
                  </Link>
                  <span className="text-[#D4C5AA]" aria-hidden="true">·</span>
                  <Link
                    to="/plans"
                    className="inline-flex items-center min-h-[44px] hover:text-[#86602B] hover:underline underline-offset-4 transition-colors"
                  >
                    Care Plans
                  </Link>
                  <span className="text-[#D4C5AA]" aria-hidden="true">·</span>
                  <Link
                    to="/contact"
                    className="inline-flex items-center min-h-[44px] hover:text-[#86602B] hover:underline underline-offset-4 transition-colors"
                  >
                    Contact Us
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </MainLayout>
  );
}
