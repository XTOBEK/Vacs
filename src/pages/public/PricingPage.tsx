import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { Button } from "../../components/ui/Button";
import { db } from "../../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import {
  CAREGIVER_RANKS,
  CaregiverRankCode,
  DEFAULT_RATE_CARD,
  RateCardConfig,
  SERVICE_TIERS,
  ServiceTierId,
  SubsistenceOption,
  Tier5BlockOption,
  calcCareQuote,
  formatNaira,
  isRankEligibleForTier5Surge,
} from "../../lib/vacsTypes";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  Home,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Utensils,
} from "lucide-react";

const TIER5_BLOCKS: { id: Tier5BlockOption; label: string; sub: string }[] = [
  {
    id: "STANDBY_ONLY",
    label: "Standby Retainer Only",
    sub: "Monthly readiness file + 2–4 hr call-in guarantee",
  },
  {
    id: "SURGE_3_DAY",
    label: "3-Day Minimum Call-Out",
    sub: "Minimum 24-hr live-in crisis coverage",
  },
  {
    id: "SURGE_7_DAY",
    label: "7-Day Weekly Block",
    sub: "Discounted 7-day continuous live-in care",
  },
  {
    id: "SURGE_14_DAY",
    label: "14-Day Full Episode",
    sub: "Two 7-day caregiver rotations (no burnout)",
  },
];

export default function PricingPage() {
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);

  // Interactive Quote Estimator State
  const [selectedTier, setSelectedTier] = useState<ServiceTierId>("TIER_5");
  const [selectedRank, setSelectedRank] = useState<CaregiverRankCode>("SCA_I");
  const [tier5Block, setTier5Block] = useState<Tier5BlockOption>("SURGE_7_DAY");
  const [subsistence, setSubsistence] = useState<SubsistenceOption>("HOUSEHOLD_MEALS");

  useEffect(() => {
    fetch("/api/rate-card")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rateCard?.tiers) {
          setRateCard((prev) => ({ ...prev, ...data.rateCard }));
        }
      })
      .catch(() => {
        // Fallback to default rate card
      });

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
      () => {
        // Ignore silent listener warning when offline
      }
    );
    return unsub;
  }, []);

  const handleSelectTier = (tierId: ServiceTierId) => {
    setSelectedTier(tierId);
    if (tierId === "TIER_5" && !isRankEligibleForTier5Surge(selectedRank)) {
      setSelectedRank("HCA_II");
    }
  };

  const quote = calcCareQuote({
    tierId: selectedTier,
    rankCode: selectedRank,
    tier5Block,
    subsistenceOption: subsistence,
    rateCard,
  });

  const activeTierDef =
    SERVICE_TIERS.find((t) => t.id === selectedTier) || SERVICE_TIERS[0];
  const monthlyTiers = SERVICE_TIERS.filter((t) => t.id !== "TIER_5");

  return (
    <MainLayout>
      <div className="min-h-screen bg-[#F8FAFC] pt-28 pb-20 px-4 sm:px-6 font-sans text-[#1E293B]">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0F4C5C] border border-[#BAE6FD] text-xs font-semibold">
              <ShieldCheck size={14} /> 2026 Nigeria Home Care Plans &amp; Transparent Naira Rates
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#1E293B]">
              Clear Care Plans Built for Nigerian Homes
            </h1>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              Choose regular monthly support (Tiers 1–4) or our on-demand{" "}
              <span className="font-semibold text-[#1E293B]">Tier 5 Call-In Standby &amp; 24-Hour Live-In Surge</span>{" "}
              plan. All care is non-medical and overseen by a Registered Nurse Supervisor.
            </p>
          </div>

          {/* Interactive Quote Estimator */}
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0F4C5C] text-white flex items-center justify-center shrink-0">
                  <Calculator size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-[#1E293B]">
                    Estimate Your Home Care Cost
                  </h2>
                  <p className="text-xs sm:text-sm text-[#475569]">
                    Pick a service tier, caregiver rank, and meal option to see your exact Naira cost.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                Nigeria NGN (₦) Rate Card
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Controls */}
              <div className="lg:col-span-2 space-y-5 min-w-0">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-2">
                    1. Select Service Tier
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SERVICE_TIERS.map((tier) => {
                      const active = selectedTier === tier.id;
                      const tierBase =
                        rateCard.tiers[tier.id]?.baseMonthlyNgn ?? tier.baseMonthlyNgn;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => handleSelectTier(tier.id)}
                          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer min-w-0 ${
                            active
                              ? "bg-[#0F4C5C] text-white border-[#0F4C5C]"
                              : "bg-[#F8FAFC] text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{tier.code}</span>
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                active ? "text-teal-100" : "text-[#0F4C5C]"
                              }`}
                            >
                              {formatNaira(tierBase)}
                              {tier.id === "TIER_5" ? "/mo standby" : "/mo base"}
                            </span>
                          </div>
                          <p className="text-sm font-semibold mt-1 break-words">
                            {tier.shortName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-2">
                    2. Select Caregiver Rank{" "}
                    {selectedTier === "TIER_5" && (
                      <span className="text-[#92400E]">
                        (Tier 5 Live-In Surge uses HCA II, SCA I, or SCA II only)
                      </span>
                    )}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {CAREGIVER_RANKS.map((rank) => {
                      const disabled =
                        selectedTier === "TIER_5" && !rank.tier5SurgeEligible;
                      const active = quote.rankCode === rank.code;
                      const mult =
                        rateCard.rankMultipliers[rank.code] ?? rank.multiplier;
                      return (
                        <button
                          key={rank.code}
                          type="button"
                          disabled={disabled}
                          onClick={() => setSelectedRank(rank.code)}
                          className={`p-3 rounded-xl border text-left transition-colors min-w-0 ${
                            disabled
                              ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-70"
                              : active
                                ? "bg-[#0F4C5C] text-white border-[#0F4C5C] cursor-pointer"
                                : "bg-[#F8FAFC] text-[#1E293B] border-[#E2E8F0] hover:border-[#0F4C5C] cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-sm font-bold">{rank.shortLabel}</span>
                            <span className="text-xs font-semibold tabular-nums">
                              {mult.toFixed(2)}x
                            </span>
                          </div>
                          <p
                            className={`text-xs mt-1 leading-snug ${
                              active ? "text-teal-100" : "text-[#475569]"
                            }`}
                          >
                            {disabled ? "Not for Tier 5 Surge" : rank.code.startsWith("SCA") ? "Senior Rank" : "Assistant Rank"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedTier === "TIER_5" && (
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-2">
                      3. Choose Standby or Active Surge Duration
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {TIER5_BLOCKS.map((blk) => {
                        const active = tier5Block === blk.id;
                        return (
                          <button
                            key={blk.id}
                            type="button"
                            onClick={() => setTier5Block(blk.id)}
                            className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                              active
                                ? "bg-[#E0F2FE] border-[#0F4C5C] text-[#0F4C5C]"
                                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B] hover:border-[#0F4C5C]"
                            }`}
                          >
                            <p className="text-sm font-bold">{blk.label}</p>
                            <p className="text-xs text-[#475569] mt-0.5">{blk.sub}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(selectedTier === "TIER_4" || selectedTier === "TIER_5") && (
                  <div>
                    <label className="block text-xs font-semibold text-[#475569] mb-2">
                      Live-In Caregiver Meal Option (Private Resting Space Required)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSubsistence("HOUSEHOLD_MEALS")}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          subsistence === "HOUSEHOLD_MEALS"
                            ? "bg-[#E0F2FE] border-[#0F4C5C] text-[#0F4C5C]"
                            : "bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]"
                        }`}
                      >
                        <p className="text-sm font-bold">Household Provides 3 Daily Meals</p>
                        <p className="text-xs text-[#475569] mt-0.5">₦0 extra feeding charge</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubsistence("FEEDING_ALLOWANCE")}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          subsistence === "FEEDING_ALLOWANCE"
                            ? "bg-[#E0F2FE] border-[#0F4C5C] text-[#0F4C5C]"
                            : "bg-[#F8FAFC] border-[#E2E8F0] text-[#1E293B]"
                        }`}
                      >
                        <p className="text-sm font-bold">
                          Add {formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/Day Feeding Allowance
                        </p>
                        <p className="text-xs text-[#475569] mt-0.5">
                          100% goes to the caregiver on duty
                        </p>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Quote Summary Box */}
              <div className="bg-[#0F4C5C] text-white rounded-2xl p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
                      Estimated Client Cost
                    </p>
                    <h3 className="text-base font-bold mt-1">{activeTierDef.name}</h3>
                    <p className="text-xs text-teal-100 mt-0.5">
                      Rank: {quote.rankCode.replace("_", " ")} ({quote.rankMultiplier.toFixed(2)}x)
                    </p>
                  </div>

                  <div className="bg-white/10 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-teal-100">
                      <span>Care Plan Amount</span>
                      <span className="font-semibold text-white tabular-nums">
                        {formatNaira(quote.baseClientNgn)}
                      </span>
                    </div>
                    {quote.feedingAllowanceNgn > 0 && (
                      <div className="flex items-center justify-between text-xs text-teal-100">
                        <span>Caregiver Feeding ({quote.days} days)</span>
                        <span className="font-semibold text-white tabular-nums">
                          +{formatNaira(quote.feedingAllowanceNgn)}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-white/20 pt-2 flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-100">
                        Total Due Before Start
                      </span>
                      <span className="text-2xl sm:text-3xl font-bold tabular-nums">
                        {formatNaira(quote.totalClientNgn)}
                      </span>
                    </div>
                    <p className="text-xs text-teal-100">{quote.periodLabel}</p>
                  </div>

                  <ul className="space-y-2 text-xs text-teal-50">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-300" />
                      <span>100% advance settlement required before caregiver dispatch.</span>
                    </li>
                    {(selectedTier === "TIER_4" || selectedTier === "TIER_5") && (
                      <li className="flex items-start gap-2">
                        <RefreshCw size={15} className="shrink-0 mt-0.5 text-emerald-300" />
                        <span>Mandatory 7-day caregiver rotation on multi-day live-in visits.</span>
                      </li>
                    )}
                  </ul>
                </div>

                <Link
                  to={`/enroll?tier=${selectedTier}&rank=${quote.rankCode}&block=${tier5Block}&subsistence=${subsistence}`}
                >
                  <Button className="w-full h-11 rounded-xl bg-white text-[#0F4C5C] hover:bg-slate-100 text-sm font-semibold gap-2">
                    Enroll With This Plan <ArrowRight size={16} />
                  </Button>
                </Link>
              </div>
            </div>
          </section>

          {/* Featured Tier 5 Card */}
          <section className="bg-white border-2 border-[#0F4C5C] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
              <div className="space-y-1.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-semibold">
                  <PhoneCall size={14} /> Episodic Standby &amp; 24-Hour Live-In Surge
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1E293B]">
                  Tier 5 — Call In ? (For Solo-Living Clients With Sudden Flare-Ups)
                </h2>
                <p className="text-sm text-[#475569] max-w-3xl">
                  Stay independent on normal days with a low monthly retainer. When a sudden mobility or standing flare-up happens, call VACS for a{" "}
                  <span className="font-semibold text-[#1E293B]">
                    {rateCard.tier5.emergencyDeploymentWindow}
                  </span>{" "}
                  24-hour live-in caregiver dispatch.
                </p>
              </div>
              <Link to="/enroll?tier=TIER_5&rank=SCA_I" className="shrink-0">
                <Button className="h-11 px-6 rounded-xl bg-[#0F4C5C] hover:bg-[#0B3945] text-white text-sm font-semibold gap-2">
                  Apply for Tier 5 Standby <ArrowRight size={16} />
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#475569]">Standby Retainer</p>
                <p className="text-2xl font-bold text-[#0F4C5C] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)}
                  <span className="text-xs font-semibold text-[#475569]"> / month</span>
                </p>
                <p className="text-xs text-[#475569] mt-1.5">
                  Keeps client file, key protocol, and 2–4 hr dispatch readiness active.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#475569]">Active Surge Day Rate</p>
                <p className="text-2xl font-bold text-[#1E293B] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.surgeDailyClientNgn)}
                  <span className="text-xs font-semibold text-[#475569]"> / day</span>
                </p>
                <p className="text-xs text-[#475569] mt-1.5">
                  Minimum call-out: {rateCard.tier5.minCallOutDays} days (
                  {formatNaira(rateCard.tier5.minCallOutClientNgn)}).
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#475569]">7-Day Weekly Block</p>
                <p className="text-2xl font-bold text-[#1E293B] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.weeklyBlockClientNgn)}
                  <span className="text-xs font-semibold text-[#475569]"> / 7 days</span>
                </p>
                <p className="text-xs text-[#475569] mt-1.5">
                  Effective {formatNaira(Math.round(rateCard.tier5.weeklyBlockClientNgn / 7))}/day with Day-7 rotation.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#475569]">14-Day Full Episode</p>
                <p className="text-2xl font-bold text-[#1E293B] mt-1 tabular-nums">
                  {formatNaira(rateCard.tier5.fullEpisodeClientNgn)}
                  <span className="text-xs font-semibold text-[#475569]"> / 14 days</span>
                </p>
                <p className="text-xs text-[#475569] mt-1.5">
                  Includes scheduled Day-7 relief swap to keep care alert and safe.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
              <div className="flex items-start gap-2.5">
                <Home size={18} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#1E293B]">Resting Space:</strong> Live-in shifts require a safe, private resting room or space inside the residence.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Utensils size={18} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#1E293B]">Daily Meals:</strong> Household provides 3 daily meals OR adds{" "}
                  <strong className="tabular-nums">
                    {formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/day
                  </strong>{" "}
                  feeding allowance.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock size={18} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#1E293B]">Qualified Staff Only:</strong> Staffed by HCA II, SCA I, or SCA II caregivers—never entry HCA I.
                </span>
              </div>
            </div>
          </section>

          {/* Tiers 1-4 Grid */}
          <section className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-[#1E293B]">
                Monthly Home Care Packages (Tiers 1–4)
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Base monthly Naira rates shown for HCA I (1.00x). Higher caregiver ranks apply standard multipliers below.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {monthlyTiers.map((tier) => {
                const cfg = rateCard.tiers[tier.id];
                const monthlyBase = cfg?.baseMonthlyNgn ?? tier.baseMonthlyNgn;
                return (
                  <div
                    key={tier.id}
                    className={`bg-white rounded-2xl p-6 border flex flex-col justify-between gap-5 min-w-0 ${
                      tier.popular
                        ? "border-[#0F4C5C] ring-2 ring-[#0F4C5C]/15 shadow-md"
                        : "border-[#E2E8F0] shadow-sm"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-[#E0F2FE] text-[#0F4C5C] text-xs font-semibold">
                          {tier.code}
                        </span>
                        {tier.popular && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold">
                            Most Chosen
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-[#1E293B]">{tier.shortName}</h3>
                        <p className="text-xs text-[#475569] mt-1">{tier.scheduleLabel}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E2E8F0]">
                        <p className="text-2xl font-bold text-[#1E293B] tabular-nums">
                          {formatNaira(monthlyBase)}
                          <span className="text-xs font-semibold text-[#475569]"> / month</span>
                        </p>
                      </div>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                        {tier.tagline}
                      </p>
                      <ul className="space-y-2">
                        {tier.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-xs text-[#1E293B]">
                            <CheckCircle2 size={15} className="text-[#0F4C5C] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link to={`/enroll?tier=${tier.id}&rank=${tier.minRank}`}>
                      <Button
                        variant={tier.popular ? "primary" : "outline"}
                        className="w-full h-11 rounded-xl text-sm font-semibold"
                      >
                        Choose {tier.code}
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4 Caregiver Ranks & Billing Policy */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#1E293B]">
                4 Caregiver Ranks &amp; Rate Multipliers
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Monthly Tiers 1–4 scale by your preferred caregiver experience grade:
              </p>
              <div className="space-y-3">
                {CAREGIVER_RANKS.map((rank) => {
                  const mult = rateCard.rankMultipliers[rank.code] ?? rank.multiplier;
                  return (
                    <div
                      key={rank.code}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1E293B]">{rank.label}</p>
                        <p className="text-xs text-[#475569] mt-0.5">{rank.summary}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#E0F2FE] text-[#0F4C5C] text-xs font-bold tabular-nums shrink-0">
                        {mult.toFixed(2)}x
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#1E293B]">
                Payment, Safety &amp; Non-Medical Care Rules
              </h2>
              <div className="space-y-3 text-xs sm:text-sm text-[#475569] leading-relaxed">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <p className="font-bold text-[#1E293B]">Zero-Debt Prepaid Policy &amp; 4 Billing Categories</p>
                  <p className="mt-1">
                    Standby retainer (1st of month), active care (3-day min upfront), and active deployment balances (due within <strong>24 hours</strong>) operate on 100% advance settlement. Written credit exceptions require Super Admin approval.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FEF3C7]/40 border border-[#FDE68A]">
                  <p className="font-bold text-[#92400E]">3-Day Grace Max, Suspension &amp; Safe Handover</p>
                  <p className="mt-1 text-[#1E293B]">
                    Max <strong>3-calendar-day</strong> Super Admin written grace period. Unpaid balances trigger automatic suspension, errand/feeding pauses, safe handover notices to Client, NOK &amp; Guarantor, and a <strong>5% monthly late surcharge</strong> with joint Guarantor liability.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <p className="font-bold text-[#1E293B]">Dispute Resolution &amp; Client Indemnity</p>
                  <p className="mt-1">
                    7-day informal resolution leading to the <strong>Courts of Imo State, Nigeria</strong>. VACS is strictly non-medical under RN supervision and fully indemnified against entry delays or unapproved instructions.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </MainLayout>
  );
}
