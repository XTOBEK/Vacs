import React, { useEffect, useMemo, useState } from "react";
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
  ServiceTierId,
  formatNaira,
  getRankDefinition,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpNarrowWide,
  Check,
  Clock,
  FileCheck2,
  HeartHandshake,
  Home,
  PhoneCall,
  Shield,
  ShieldCheck,
  Stethoscope,
  Utensils,
} from "lucide-react";

type TierSortOrder = "asc" | "desc";
type ServiceFilterKey =
  | "all"
  | "companionship"
  | "hygiene"
  | "wellness"
  | "outings"
  | "livein";

const SERVICE_FILTERS: Array<{
  key: ServiceFilterKey;
  label: string;
  tiers: ServiceTierId[];
}> = [
  { key: "all", label: "All Care Plans", tiers: ["TIER_1", "TIER_2", "TIER_3", "TIER_4"] },
  {
    key: "companionship",
    label: "Companionship & Meals",
    tiers: ["TIER_1", "TIER_2", "TIER_3", "TIER_4"],
  },
  {
    key: "hygiene",
    label: "Bathing & Transfers",
    tiers: ["TIER_2", "TIER_3", "TIER_4"],
  },
  {
    key: "wellness",
    label: "Wellness Checks",
    tiers: ["TIER_2", "TIER_3", "TIER_4"],
  },
  {
    key: "outings",
    label: "Outings & Escort",
    tiers: ["TIER_3", "TIER_4"],
  },
  {
    key: "livein",
    label: "24/7 Live-In Rotation",
    tiers: ["TIER_4"],
  },
];

// Progressive vertical step-up height per tier (matches the clean short -> medium -> tall -> tallest visual cadence)
const TIER_CARD_HEIGHT_CLASSES: Record<"TIER_1" | "TIER_2" | "TIER_3" | "TIER_4", string> = {
  TIER_1: "min-[1025px]:min-h-[430px]",
  TIER_2: "min-[1025px]:min-h-[505px]",
  TIER_3: "min-[1025px]:min-h-[580px]",
  TIER_4: "min-[1025px]:min-h-[655px]",
};

export default function PricingPage() {
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);
  const [sortOrder, setSortOrder] = useState<TierSortOrder>("asc");
  const [serviceFilter, setServiceFilter] = useState<ServiceFilterKey>("all");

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

  const activeFilter =
    SERVICE_FILTERS.find((f) => f.key === serviceFilter) || SERVICE_FILTERS[0];

  const visibleMonthlyTiers = useMemo(() => {
    const filtered = SERVICE_TIERS.filter(
      (t) => t.id !== "TIER_5" && activeFilter.tiers.includes(t.id)
    );
    return sortOrder === "asc" ? filtered : [...filtered].reverse();
  }, [activeFilter, sortOrder]);

  return (
    <MainLayout>
      <SEOHead
        title="Live-In Home Caregiver Plans & Rates | VACS"
        description="Compare Naira plans for a home caregiver or 24/7 live-in home caregiver service in Nigeria—companionship, assisted living, and respite."
        keywords="live-in home caregiver, home caregiver plans, caregiver service pricing Nigeria, 24/7 live-in care Owerri Lagos Abuja, Naira home care rates"
        canonicalPath="/plans"
        schema={{
          "@type": "Service",
          name: "VACS Home Caregiver & Live-In Home Caregiver Plans",
          serviceType: "Non-Medical Home Caregiver Service",
          provider: {
            "@type": "LocalBusiness",
            name: "Visiting Angels Caregivers Solutions (VACS Nigeria)",
            url: "https://visitingangels.com.ng",
          },
          areaServed: { "@type": "Country", name: "Nigeria" },
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: "VACS Caregiver Service Tiers (NGN)",
            itemListElement: SERVICE_TIERS.map((tier) => ({
              "@type": "Offer",
              name: tier.name,
              description: tier.tagline,
              priceCurrency: "NGN",
              url: "https://visitingangels.com.ng/plans",
            })),
          },
        }}
      />

      {/* Unified Navy Care Plans Banner */}
      <section className="pt-[64px] sm:pt-[80px] lg:pt-[116px] bg-[#212E61] text-white border-b border-[#18234C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-3xl space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
              2026 Nigeria Non-Medical Home Care Plans &amp; Naira Rates
            </p>
            <h1 className="text-[clamp(1.85rem,3.6vw,2.85rem)] font-extrabold tracking-tight leading-tight text-balance">
              Clear Care Plans for Families in Owerri &amp; Across Nigeria
            </h1>
            <p className="text-sm sm:text-base text-[#E6EAF0]/90 max-w-2xl leading-relaxed">
              Choose the home caregiver level that fits your household. Each higher plan includes everything from the plan before it and adds more hours, mobility help, or a 24-hour live-in home caregiver.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to="/enroll">
              <Button variant="gold" size="lg" className="min-h-[46px] rounded-xl gap-2 whitespace-nowrap">
                <span>Client Signup</span>
                <ArrowRight size={16} />
              </Button>
            </Link>
            <Link to="/services">
              <Button
                variant="outline"
                size="lg"
                className="min-h-[46px] rounded-xl border-white/35 bg-transparent text-white hover:bg-white/10 hover:text-white whitespace-nowrap"
              >
                Explore Care Services
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Single-Page Care Plans Body */}
      <div className="bg-[#F7F8FA] py-10 sm:py-14 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-7xl mx-auto space-y-12">
          {/* Monthly Plans Section */}
          <section className="space-y-6">
            {/* Heading + Compact Sort Control */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#212E61] tracking-tight">
                  Monthly Home Care Plans
                </h2>
                <p className="text-sm text-[#667085] mt-1">
                  Compare Tiers 1 to 4 side by side — each step adds deeper daily care and hours.
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-white border border-[#E6EAF0] p-1 self-start lg:self-auto shadow-2xs">
                <button
                  type="button"
                  onClick={() => setSortOrder("asc")}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    sortOrder === "asc"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  <ArrowUpNarrowWide size={14} />
                  <span>Tier 1 → 4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder("desc")}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    sortOrder === "desc"
                      ? "bg-[#212E61] text-white"
                      : "text-[#667085] hover:text-[#212E61]"
                  }`}
                >
                  <ArrowDownWideNarrow size={14} />
                  <span>Tier 4 → 1</span>
                </button>
              </div>
            </div>

            {/* Slim Service Filter Bar */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#212E61] mr-1">
                  Filter by Service:
                </span>
                {SERVICE_FILTERS.map((opt) => {
                  const active = serviceFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setServiceFilter(opt.key)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-[#212E61] text-white"
                          : "bg-[#F7F8FA] text-[#263044] hover:bg-[#EEF6F6]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-medium text-[#667085] tabular-nums">
                {visibleMonthlyTiers.length} {visibleMonthlyTiers.length === 1 ? "plan" : "plans"} shown
              </span>
            </div>

            {/* 4-Column Bottom-Aligned Progressive Height Tiers */}
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                visibleMonthlyTiers.length === 1
                  ? "min-[1025px]:grid-cols-1 max-w-md mx-auto"
                  : visibleMonthlyTiers.length === 2
                    ? "min-[1025px]:grid-cols-2"
                    : visibleMonthlyTiers.length === 3
                      ? "min-[1025px]:grid-cols-3"
                      : "min-[1025px]:grid-cols-4"
              } min-[1025px]:items-end gap-5`}
            >
              {visibleMonthlyTiers.map((tier) => {
                const tierKey = tier.id as "TIER_1" | "TIER_2" | "TIER_3" | "TIER_4";
                const tierNum =
                  tierKey === "TIER_1" ? 1 : tierKey === "TIER_2" ? 2 : tierKey === "TIER_3" ? 3 : 4;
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

                const headerStyle =
                  tierNum === 2
                    ? "bg-[#CEA663] text-[#212E61]"
                    : tierNum === 3
                      ? "bg-[#0F4C5C] text-white"
                      : "bg-[#212E61] text-white";

                const heightClass =
                  serviceFilter === "all" ? TIER_CARD_HEIGHT_CLASSES[tierKey] : "";

                return (
                  <div
                    key={tier.id}
                    className={`bg-white rounded-2xl overflow-hidden border flex flex-col justify-between min-w-0 ${heightClass} ${
                      isPopular
                        ? "border-[#CEA663] ring-2 ring-[#CEA663]/35 shadow-md"
                        : "border-[#E6EAF0] shadow-xs"
                    }`}
                  >
                    <div>
                      {isPopular && (
                        <div className="bg-[#86602B] text-white text-[11px] font-bold text-center py-1 tracking-wide">
                          Most Popular Plan
                        </div>
                      )}

                      {/* Tier Band Header */}
                      <div className={`px-5 py-3.5 text-center ${headerStyle}`}>
                        <p className="text-sm font-extrabold leading-tight">
                          Tier {tierNum}: {displayTitle}
                        </p>
                        <p className="text-xs opacity-90 mt-0.5 tabular-nums">
                          {tier.dailyHoursLabel} · {tier.monthlyHoursLabel}
                        </p>
                      </div>

                      <div className="p-5 space-y-4">
                        <div className="text-center pb-3.5 border-b border-[#E6EAF0]">
                          <p className="text-2xl sm:text-[26px] font-extrabold text-[#212E61] tabular-nums">
                            {formatNaira(monthlyBase)}
                            <span className="text-xs font-semibold text-[#667085]">
                              {" "}
                              / month
                            </span>
                          </p>
                          <p className="text-xs font-semibold text-[#0F4C5C] mt-1">
                            Caregiver Rank: {minRankDef.shortLabel}
                          </p>
                        </div>

                        <p className="text-xs text-[#667085] leading-relaxed">
                          {tier.cardSummary || tier.tagline || displaySchedule}
                        </p>

                        <ul className="space-y-2.5 pt-3 border-t border-[#E6EAF0]">
                          {stack.map((item) => (
                            <li
                              key={item.text}
                              className="flex items-start gap-2 text-xs leading-snug text-[#263044] font-medium"
                            >
                              <Check
                                size={14}
                                className="text-[#065F46] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span>{item.text}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="p-5 pt-2">
                      <Link to={`/enroll?tier=${tier.id}`}>
                        <Button
                          variant={isPopular ? "gold" : "primary"}
                          className="w-full min-h-[44px] rounded-xl gap-1.5 text-xs sm:text-sm"
                        >
                          <span>Choose Tier {tierNum}</span>
                          <ArrowRight size={14} />
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tier 5: On-Call Home Standby & Rapid Live-In Respite (For Solo Adults) */}
          <section className="bg-white border-2 border-[#212E61] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#86602B] flex items-center gap-1.5">
                  <PhoneCall size={14} />
                  <span>Tier 5 · On-Call Home Standby &amp; Rapid Live-In Respite</span>
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                  {rateCard.tiers.TIER_5.shortName || "On-Call Home Standby & Respite"} (For Solo Adults)
                </h2>
                <p className="text-sm text-[#667085] max-w-3xl leading-relaxed">
                  Stay independent with a monthly standby retainer. Call in whenever you need a{" "}
                  <span className="font-semibold text-[#212E61]">
                    {rateCard.tier5.emergencyDeploymentWindow}
                  </span>{" "}
                  live-in non-medical caregiver arrival. Pre-activation requires lodging a spare key or gate/door passcode with VACS or emergency next of kin before solo living begins.
                </p>
              </div>
              <Link to="/enroll?tier=TIER_5" className="shrink-0">
                <Button className="min-h-[44px] rounded-xl gap-2 whitespace-nowrap">
                  <span>Choose Tier 5 Standby</span>
                  <ArrowRight size={16} />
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
                  Billed upfront on the 1st. Keeps your file and home access ready.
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
                  <strong className="text-[#212E61]">4 Vetted Ranks (PCA to SCA II):</strong> Trained through VACS Academy with Registered Nurse quality review.
                </span>
              </div>
            </div>
          </section>

          {/* 4-Column Trust & Boundaries Strip */}
          <section className="bg-white border border-[#E6EAF0] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-0 lg:divide-x lg:divide-[#E6EAF0] shadow-xs">
            <div className="flex items-start gap-3 lg:px-5">
              <div className="w-10 h-10 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
                <Stethoscope size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#212E61]">RN Quality Review</h3>
                <p className="text-xs text-[#667085] leading-relaxed mt-0.5">
                  Registered Nurses review care needs, caregiver fit, and safety escalations.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 lg:px-5">
              <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                <FileCheck2 size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#212E61]">Clear Advance Billing</h3>
                <p className="text-xs text-[#667085] leading-relaxed mt-0.5">
                  Upfront Naira rates with transparent receipts and zero hidden charges.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 lg:px-5">
              <div className="w-10 h-10 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center shrink-0">
                <HeartHandshake size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#212E61]">Safe &amp; Trusted Care</h3>
                <p className="text-xs text-[#667085] leading-relaxed mt-0.5">
                  Caregivers pass NIN, BVN, guarantor checks, and VACS Academy training.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 lg:px-5">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#86602B] flex items-center justify-center shrink-0">
                <Shield size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#212E61]">Non-Medical Care Notice</h3>
                <p className="text-xs text-[#667085] leading-relaxed mt-0.5">
                  VACS does not provide hospital, clinic, emergency medical, or clinical diagnostic services.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </MainLayout>
  );
}
