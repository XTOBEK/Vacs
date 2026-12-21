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
  getRankDefinition,
  normalizeRateCardConfig,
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
} from "lucide-react";
import plansFamilyCareImg from "../../assets/images/plans_family_care_1797170693772.jpg";

const STAIRCASE_HEIGHT_CLASSES = [
  "min-[1025px]:min-h-[460px]",
  "min-[1025px]:min-h-[530px]",
  "min-[1025px]:min-h-[600px]",
  "min-[1025px]:min-h-[670px]",
];

export default function PricingPage() {
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);

  useEffect(() => {
    fetch("/api/rate-card")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) {
          setRateCard(normalizeRateCardConfig(data.rateCard));
        }
      })
      .catch(() => {});

    const unsub = onSnapshot(
      doc(db, "cms", "rate_card"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<RateCardConfig>;
          if (data?.tiers) {
            setRateCard(normalizeRateCardConfig(data));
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
        title="Care Plans & Naira Pricing | VACS Non-Medical Home Care"
        description="Transparent Naira (₦) pricing for Gentle Companionship, Assisted Daily Living, Intensive Care & Support, Complete Live-In Care, and On-Call Home Standby across Nigeria."
        schema={{
          "@type": "WebPage",
          "name": "VACS Care Plans & Naira Pricing",
          "description": "Non-medical home care plans in Nigeria priced transparently in Naira."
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
              Pick the daily care level that fits your family. Choose Gentle Companionship, Live-In Care, or On-Call Standby &amp; Respite.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link to="/enroll" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto min-h-[46px] rounded-xl gap-2">
                  Client Signup <ArrowRight size={16} />
                </Button>
              </Link>
              <Link to="/services" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto min-h-[46px] rounded-xl">
                  Explore Care Services
                </Button>
              </Link>
            </div>
          </div>

          {/* Visual Family Care Planning Showcase */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 aspect-[16/10] w-full overflow-hidden">
              <img
                src={plansFamilyCareImg}
                alt="Nigerian family seated with a VACS nurse coordinator reviewing a monthly home care schedule"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 p-6 sm:p-8 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Family Planning &amp; Clear Rates
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                Every Plan Starts With a Home Conversation
              </h2>
              <p className="text-sm text-[#667085] leading-relaxed">
                Our coordinators walk your family through daily hours, meal preferences, and caregiver rank before billing starts. Everyone knows what to expect.
              </p>
            </div>
          </div>

          {/* Monthly Plans 1-Row 4-Column Ascending Staircase (Tall -> Taller -> Even Taller -> Tallest) */}
          <section className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-[#212E61]">
                Monthly Home Care Plans
              </h2>
              <p className="text-[15px] sm:text-sm text-[#667085] mt-1">
                Every next care plan keeps everything from the plan before it and adds deeper daily support, mobility help, or 24-hour presence.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-4 min-[1025px]:items-end gap-5">
              {monthlyTiers.map((tier, idx) => {
                const cfg = rateCard.tiers[tier.id];
                const monthlyBase = cfg?.baseMonthlyNgn ?? tier.baseMonthlyNgn;
                const displayTitle = cfg?.shortName || tier.shortName;
                const displaySchedule = cfg?.scheduleLabel || tier.scheduleLabel;
                const minRankDef = getRankDefinition(cfg?.minRank || tier.minRank);
                const isPopular = cfg?.popular ?? tier.popular;
                const stack = (
                  tier.featureStack && tier.featureStack.length > 0
                    ? tier.featureStack
                    : tier.highlights.map((text) => ({ text, included: true }))
                ).filter((item) => item.included);
                const staircaseHeight = STAIRCASE_HEIGHT_CLASSES[idx] || STAIRCASE_HEIGHT_CLASSES[3];

                return (
                  <div
                    key={tier.id}
                    className={`bg-white rounded-2xl p-6 border flex flex-col justify-between gap-5 min-w-0 ${staircaseHeight} ${
                      isPopular
                        ? "border-[#212E61] ring-2 ring-[#212E61]/15 shadow-md"
                        : "border-[#E6EAF0] shadow-sm"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-[#86602B] uppercase tracking-wider">
                          {tier.badgeHeader || tier.code}
                        </span>
                        {isPopular && (
                          <span className="text-[#212E61] shrink-0">
                            Most Popular
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-[#212E61]">
                          {displayTitle}
                        </h3>
                        <p className="text-xs font-medium text-[#667085] mt-1 tabular-nums">
                          {tier.dailyHoursLabel
                            ? `${tier.dailyHoursLabel} · ${tier.monthlyHoursLabel || displaySchedule}`
                            : displaySchedule}
                        </p>
                        <p className="text-[11px] font-semibold text-[#0F4C5C] mt-1">
                          Caregiver Rank: {minRankDef.shortLabel}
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

                      <ul className="space-y-2.5 pt-3 border-t border-[#E6EAF0]">
                        {stack.map((item) => (
                          <li
                            key={item.text}
                            className="flex items-start gap-2 text-xs leading-snug text-[#263044] font-medium"
                          >
                            <Check size={14} className="text-[#065F46] shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{item.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link to="/enroll" className="pt-2">
                      <Button
                        variant={isPopular ? "primary" : "outline"}
                        className="w-full min-h-[44px] rounded-xl"
                      >
                        Choose {displayTitle}
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Featured On-Call Home Standby & Respite Card */}
          <section className="bg-white border-2 border-[#212E61] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B] flex items-center gap-1.5">
                  <PhoneCall size={14} /> On-Call Home Standby &amp; Rapid Live-In Respite
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                  {rateCard.tiers.TIER_5.shortName || "On-Call Home Standby & Respite"} (For Solo Adults)
                </h2>
                <p className="text-sm text-[#667085] max-w-3xl">
                  Stay independent with a monthly standby retainer. Call in whenever you need a{" "}
                  <span className="font-semibold text-[#212E61]">
                    {rateCard.tier5.emergencyDeploymentWindow}
                  </span>{" "}
                  live-in non-medical caregiver arrival. Pre-activation requires lodging spare key or gate/door passcode with VACS or emergency NOK before solo living begins.
                </p>
              </div>
              <Link to="/enroll" className="shrink-0">
                <Button className="min-h-[44px] rounded-xl gap-2">
                  Client Signup <ArrowRight size={16} />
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
                  Billed upfront on the 1st. Keeps your home file and key access ready.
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
                  Includes a fresh caregiver rotation on Day {rateCard.tier5.rotationCycleDays}.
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
                  <strong className="text-[#212E61]">Resting Space &amp; Access:</strong> Live-in caregivers need a safe private rest space, with spare key or passcode logged ahead of solo activation.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Utensils size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#212E61]">Daily Meal Allowance:</strong> Provide 3 daily meals OR add{" "}
                  <strong className="tabular-nums text-[#212E61]">
                    {formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/day
                  </strong>{" "}
                  ({formatNaira(3 * rateCard.subsistence.dailyFeedingAllowanceNgn)} / 3 days;{" "}
                  {formatNaira(7 * rateCard.subsistence.dailyFeedingAllowanceNgn)} / 7 days).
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
