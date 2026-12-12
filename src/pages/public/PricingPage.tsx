import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import {
  DEFAULT_RATE_CARD,
  RateCardConfig,
  SERVICE_TIERS,
  formatNaira,
} from "../../lib/vacsTypes";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Home,
  PhoneCall,
  ShieldCheck,
  Utensils,
  X,
} from "lucide-react";

export default function PricingPage() {
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);

  useEffect(() => {
    fetch("/api/rate-card")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) {
          setRateCard((prev) => ({ ...prev, ...data.rateCard }));
        }
      })
      .catch(() => {});

    const unsub = onSnapshot(
      doc(db, "cms", "rate_card"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<RateCardConfig>;
          if (data?.tiers) {
            setRateCard((prev) => ({ ...prev, ...data } as RateCardConfig));
          }
        }
      },
      () => {}
    );
    return unsub;
  }, []);

  const monthlyTiers = SERVICE_TIERS.filter((t) => t.id !== "TIER_5");

  return (
    <MainLayout>
      <SEOHead
        title="Care Plans & Naira Pricing (Tiers 1 to 5) | VACS Non-Medical Home Care"
        description="Transparent Naira (₦) pricing for VACS 5 non-medical home care plans and 4 caregiver ranks across Nigeria, from Companionship to 24/7 Live-In and Call-In Respite."
        schema={{
          "@type": "WebPage",
          "name": "VACS Care Plans & Naira Pricing",
          "description": "5 non-medical home care service tiers in Nigeria priced transparently in Naira."
        }}
      />
      <div className="min-h-screen bg-[#F7F8FA] pt-24 sm:pt-28 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-7xl mx-auto space-y-12">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              2026 Nigeria Non-Medical Home Care Plans &amp; Naira Rates
            </p>
            <h1 className="text-[clamp(1.85rem,4vw,3.1rem)] font-extrabold tracking-tight text-[#212E61] break-words text-balance">
              Clear Care Plans for Families in Owerri &amp; Across Nigeria
            </h1>
            <p className="text-[15px] sm:text-base text-[#667085] leading-relaxed">
              Pick monthly daily living support (Tiers 1 to 4) or Call-In Home Respite (Tier 5). Our RN Supervisor reviews your home support needs first—never hospital treatment or prescriptions.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link to="/enroll" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto min-h-[46px] rounded-xl gap-2">
                  Request Care Assessment <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/plan" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto min-h-[46px] rounded-xl">
                  Read Care Overview
                </Button>
              </Link>
            </div>
          </div>

          {/* Tiers 1-4 Grid (1 col mobile, 2 cols tablet 641-1024px, 4 cols laptop 1025px+) */}
          <section className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-[#212E61]">
                Monthly Home Care Plans (Tiers 1 to 4)
              </h2>
              <p className="text-[15px] sm:text-sm text-[#667085] mt-1">
                Non-overlapping monthly rates and daily hours. Each higher tier keeps prior benefits and adds mobility, outside support, or 24-hour continuity.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-4 gap-5">
              {monthlyTiers.map((tier) => {
                const cfg = rateCard.tiers[tier.id];
                const monthlyBase = cfg?.baseMonthlyNgn ?? tier.baseMonthlyNgn;
                const stack =
                  tier.featureStack && tier.featureStack.length > 0
                    ? tier.featureStack
                    : tier.highlights.map((text) => ({ text, included: true }));

                return (
                  <div
                    key={tier.id}
                    className={`bg-white rounded-2xl p-6 border flex flex-col justify-between gap-5 min-w-0 ${
                      tier.popular
                        ? "border-[#212E61] ring-2 ring-[#212E61]/15 shadow-md"
                        : "border-[#E6EAF0] shadow-sm"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-[#86602B] uppercase tracking-wider">
                          {tier.badgeHeader || tier.code}
                        </span>
                        {tier.popular && (
                          <span className="text-[#212E61] shrink-0">
                            Most Popular
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-[#212E61]">
                          {tier.shortName}
                        </h3>
                        <p className="text-xs font-medium text-[#667085] mt-1 tabular-nums">
                          {tier.dailyHoursLabel || ""}
                          {tier.monthlyHoursLabel ? ` · ${tier.monthlyHoursLabel}` : tier.scheduleLabel}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#E6EAF0]">
                        <p className="text-2xl font-bold text-[#212E61] tabular-nums">
                          {formatNaira(monthlyBase)}
                          <span className="text-xs font-semibold text-[#667085]"> / month</span>
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-[#667085] leading-relaxed">
                        {tier.cardSummary || tier.tagline}
                      </p>

                      <ul className="space-y-2 pt-2 border-t border-[#E6EAF0]">
                        {stack.map((item) => (
                          <li
                            key={item.text}
                            className={`flex items-start gap-2 text-xs leading-snug ${
                              item.included ? "text-[#263044] font-medium" : "text-[#94A3B8]"
                            }`}
                          >
                            {item.included ? (
                              <Check size={14} className="text-[#065F46] shrink-0 mt-0.5" aria-label="Included" />
                            ) : (
                              <X size={14} className="text-[#94A3B8] shrink-0 mt-0.5" aria-label="Not included" />
                            )}
                            <span>{item.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link to="/enroll">
                      <Button
                        variant={tier.popular ? "primary" : "outline"}
                        className="w-full min-h-[44px] rounded-xl"
                      >
                        Request Assessment
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Featured Tier 5 Card */}
          <section className="bg-white border-2 border-[#212E61] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B] flex items-center gap-1.5">
                  <PhoneCall size={14} /> Call-In Standby &amp; Rapid Live-In Home Respite
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                  Tier 5: Call-In Standby &amp; Urgent Home Respite (For Solo Adults)
                </h2>
                <p className="text-sm text-[#667085] max-w-3xl">
                  Stay independent with a monthly standby retainer. Call in whenever you need a{" "}
                  <span className="font-semibold text-[#212E61]">
                    {rateCard.tier5.emergencyDeploymentWindow}
                  </span>{" "}
                  live-in non-medical caregiver arrival.
                </p>
              </div>
              <Link to="/enroll" className="shrink-0">
                <Button className="min-h-[44px] rounded-xl gap-2">
                  Request Standby Assessment <ArrowRight size={16} />
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-xs font-semibold text-[#667085]">Standby Retainer</p>
                <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)}
                  <span className="text-xs font-semibold text-[#667085]"> / month</span>
                </p>
                <p className="text-xs text-[#667085] mt-1.5">
                  Keeps your home file and fast dispatch ready.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-xs font-semibold text-[#667085]">Call-In Active 24-Hr Rate</p>
                <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.surgeDailyClientNgn)}
                  <span className="text-xs font-semibold text-[#667085]"> / day</span>
                </p>
                <p className="text-xs text-[#667085] mt-1.5">
                  Minimum call-out is {rateCard.tier5.minCallOutDays} days (
                  {formatNaira(rateCard.tier5.minCallOutClientNgn)}).
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-xs font-semibold text-[#667085]">7-Day Weekly Block</p>
                <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.weeklyBlockClientNgn)}
                  <span className="text-xs font-semibold text-[#667085]"> / 7 days</span>
                </p>
                <p className="text-xs text-[#667085] mt-1.5">
                  Includes a fresh caregiver rotation on Day 7.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <p className="text-xs font-semibold text-[#667085]">14-Day Episode Rate</p>
                <p className="text-2xl font-bold text-[#212E61] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.fullEpisodeClientNgn)}
                  <span className="text-xs font-semibold text-[#667085]"> / 14 days</span>
                </p>
                <p className="text-xs text-[#667085] mt-1.5">
                  Two 7-day shifts keep care safe and steady.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-[#667085] bg-[#EEF6F6] border border-[#E6EAF0] rounded-xl p-4">
              <div className="flex items-start gap-2.5">
                <Home size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#212E61]">Resting Space:</strong> Live-in caregivers need a safe private room to rest.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Utensils size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#212E61]">Daily Meal Allowance:</strong> Provide 3 daily meals OR add{" "}
                  <strong className="tabular-nums text-[#212E61]">
                    {formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/day
                  </strong>
                  . Caregivers only reheat and serve approved or dietician meals.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#212E61]">4 Vetted Caregiver Ranks (PCA to SCA II):</strong> Trained through VACS Academy with RN quality oversight.
                </span>
              </div>
            </div>
          </section>

          {/* Payment & Safety Rules */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
              <ShieldCheck size={20} className="text-[#212E61]" />
              <h3 className="text-base font-bold text-[#212E61]">RN Quality Review</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                An RN Supervisor checks your assessment, matches a trained caregiver rank, and sets non-medical safety standards before care starts.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
              <CheckCircle2 size={20} className="text-[#86602B]" />
              <h3 className="text-base font-bold text-[#212E61]">Clear Advance Billing</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                Retainers and care days are billed upfront in Naira with clear receipts and no hidden fees.
              </p>
            </div>
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 space-y-2">
              <Home size={20} className="text-[#212E61]" />
              <h3 className="text-base font-bold text-[#212E61]">Non-Medical Home Care Notice</h3>
              <p className="text-sm text-[#667085] leading-relaxed">
                VACS does not provide hospital, clinic, emergency medical, or clinical diagnostic services. Medical needs escalate immediately to your Personal Nurse or Preferred Hospital.
              </p>
            </div>
          </section>
        </div>
      </div>
    </MainLayout>
  );
}
