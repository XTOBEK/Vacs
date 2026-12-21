import React, { useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { Button } from "../ui/Button";
import { AlertTriangle, Calculator, Check, Copy, Users } from "lucide-react";
import { db } from "../../lib/firebase";
import {
  DEFAULT_RATE_CARD,
  RateCardConfig,
  SERVICE_TIERS,
  STANDARD_MONTHLY_WORK_HOURS,
  ServiceTierId,
  StaffCompensationRoleCode,
  Tier5BlockOption,
  calcCareQuote,
  calcStaffShiftEarnings,
  calcTier5EpisodeQuote,
  formatNaira,
  getRankDefinition,
  getStaffCompensationSchedule,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";

export default function CarePlanBillCalculator() {
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_RATE_CARD);
  const [calcTab, setCalcTab] = useState<"CLIENT_BILL" | "STAFF_EARNINGS">("CLIENT_BILL");

  // Client Bill Calculator State
  const [tier, setTier] = useState<ServiceTierId>("TIER_2");
  const [clientName, setClientName] = useState("");
  const [monthsCount, setMonthsCount] = useState<number>(1);
  const [activeDays, setActiveDays] = useState<number>(7);
  const [tier5Option, setTier5Option] = useState<
    Tier5BlockOption | "CUSTOM_DAYS"
  >("SURGE_7_DAY");
  const [provideMeals, setProvideMeals] = useState(true);
  const [transportFee, setTransportFee] = useState<number>(5000);
  const [liveInSplitPct, setLiveInSplitPct] = useState<number>(50);
  const [copied, setCopied] = useState(false);

  // Staff Earnings Calculator State
  const [staffRole, setStaffRole] = useState<StaffCompensationRoleCode>("PCA");
  const [payMode, setPayMode] = useState<"MONTHLY_STANDARD" | "HOURLY_SHIFT" | "TIER_5_SURGE">("MONTHLY_STANDARD");
  const [hoursWorked, setHoursWorked] = useState<number>(STANDARD_MONTHLY_WORK_HOURS);
  const [surgeDays, setSurgeDays] = useState<number>(7);
  const [staffLiveInMealsProvided, setStaffLiveInMealsProvided] = useState<boolean>(true);
  const [staffPrimaryPct, setStaffPrimaryPct] = useState<number>(50);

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

  const minCallOutDays = rateCard.tier5?.minCallOutDays || 3;
  const rotationCycleDays = rateCard.tier5?.rotationCycleDays || 7;
  const mealAllowanceDaily = rateCard.subsistence?.dailyFeedingAllowanceNgn || 2500;
  const staffSchedule = useMemo(() => getStaffCompensationSchedule(rateCard), [rateCard]);

  // Compute canonical client bill + caregiver pool + RN allocation + VACS margin
  const billSummary = useMemo(() => {
    const tierDef = SERVICE_TIERS.find((t) => t.id === tier) || SERVICE_TIERS[1];
    const tierCfg = rateCard.tiers[tier] || DEFAULT_RATE_CARD.tiers[tier];
    const subsistence = provideMeals ? "HOUSEHOLD_MEALS" : "FEEDING_ALLOWANCE";
    const safeMonths = Math.max(1, monthsCount);

    let retainerFee = 0;
    let activeCareFee = 0;
    let effectiveMealDays = 0;
    let caregiverCarePayout = 0;
    let rnAllocation = 0;
    let vacsGrossProfit = 0;

    if (tier === "TIER_5") {
      retainerFee = rateCard.tier5.standbyRetainerMonthlyNgn;
      if (tier5Option === "CUSTOM_DAYS") {
        const clampedDays = Math.max(minCallOutDays, Math.round(activeDays || minCallOutDays));
        effectiveMealDays = clampedDays;
        activeCareFee = clampedDays * rateCard.tier5.surgeDailyClientNgn;
        caregiverCarePayout = clampedDays * rateCard.tier5.surgeDailyCaregiverPayoutNgn;
        rnAllocation = 0;
        vacsGrossProfit = retainerFee + Math.max(0, activeCareFee - caregiverCarePayout);
      } else {
        const q = calcTier5EpisodeQuote(tier5Option, subsistence, rateCard);
        effectiveMealDays = q.days;
        activeCareFee = q.days > 0 ? q.careClientNgn : 0;
        caregiverCarePayout = q.caregiverPayoutNgn;
        rnAllocation = 0;
        vacsGrossProfit =
          q.days > 0
            ? retainerFee + q.vacsMarginNgn
            : retainerFee;
      }
    } else {
      const q = calcCareQuote({
        tierId: tier,
        rankCode: tierCfg.minRank,
        subsistenceOption: subsistence,
        rateCard,
      });
      retainerFee = 0;
      activeCareFee = q.baseClientNgn * safeMonths;
      caregiverCarePayout = q.caregiverPayoutNgn * safeMonths;
      rnAllocation = q.rnOversightAllocationNgn * safeMonths;
      vacsGrossProfit = q.vacsMarginNgn * safeMonths;
      effectiveMealDays = tier === "TIER_4" ? safeMonths * 30 : 0;
    }

    const baseCareTotal = retainerFee + activeCareFee;
    const totalMealAllowance =
      !provideMeals && effectiveMealDays > 0 ? effectiveMealDays * mealAllowanceDaily : 0;
    const safeTransport = Math.max(0, Number(transportFee) || 0);
    const totalDueNow = baseCareTotal + totalMealAllowance + safeTransport;
    const marginPct =
      baseCareTotal > 0 ? Number(((vacsGrossProfit / baseCareTotal) * 100).toFixed(1)) : 0;

    const estimatedMonthlyRunRate =
      tier === "TIER_5"
        ? rateCard.tier5.standbyRetainerMonthlyNgn
        : tierCfg.baseMonthlyNgn +
          (!provideMeals && tier === "TIER_4" ? 30 * mealAllowanceDaily : 0);

    const requiresRotationSplit =
      (tier === "TIER_4" || (tier === "TIER_5" && effectiveMealDays > rotationCycleDays)) &&
      effectiveMealDays > rotationCycleDays;
    const primaryShareNgn = requiresRotationSplit
      ? Math.round((caregiverCarePayout * liveInSplitPct) / 100)
      : caregiverCarePayout;
    const reliefShareNgn = requiresRotationSplit
      ? Math.max(0, caregiverCarePayout - primaryShareNgn)
      : 0;

    const caregiverHourlyEquiv =
      tier !== "TIER_5"
        ? Number(((tierCfg.caregiverMonthlyPayNgn || 0) / STANDARD_MONTHLY_WORK_HOURS).toFixed(2))
        : 0;

    return {
      tierName: tierCfg.name || tierDef.name,
      tierShortName: tierCfg.shortName || tierDef.shortName,
      minRankLabel: getRankDefinition(tierCfg.minRank).shortLabel,
      retainerFee,
      activeCareFee,
      effectiveMealDays,
      baseCareTotal,
      totalMealAllowance,
      safeTransport,
      totalDueNow,
      estimatedMonthlyRunRate,
      caregiverCarePayout,
      caregiverHourlyEquiv,
      rnAllocation,
      vacsGrossProfit,
      marginPct,
      requiresRotationSplit,
      primaryShareNgn,
      reliefShareNgn,
    };
  }, [
    tier,
    rateCard,
    provideMeals,
    monthsCount,
    tier5Option,
    activeDays,
    minCallOutDays,
    mealAllowanceDaily,
    transportFee,
    rotationCycleDays,
    liveInSplitPct,
  ]);

  const staffEarningsResult = useMemo(
    () =>
      calcStaffShiftEarnings({
        roleCode: staffRole,
        mode: payMode,
        hoursWorked,
        activeDays: surgeDays,
        liveInStay: payMode === "TIER_5_SURGE",
        subsistenceOption: staffLiveInMealsProvided ? "HOUSEHOLD_MEALS" : "FEEDING_ALLOWANCE",
        primarySharePct: staffPrimaryPct,
        rateCard,
      }),
    [staffRole, payMode, hoursWorked, surgeDays, staffLiveInMealsProvided, staffPrimaryPct, rateCard]
  );

  const handleCopySummary = () => {
    const lines = [
      `VACS Care Plan Estimate for ${clientName.trim() || "Valued Client"}`,
      `Care Plan: ${billSummary.tierName} (Min Rank: ${billSummary.minRankLabel})`,
      tier === "TIER_5"
        ? `Monthly Standby Retainer: ${formatNaira(billSummary.retainerFee)}`
        : `Monthly Base Care (${monthsCount} month${monthsCount > 1 ? "s" : ""}): ${formatNaira(
            billSummary.activeCareFee
          )}`,
    ];

    if (tier === "TIER_5" && billSummary.activeCareFee > 0) {
      lines.push(
        `Active 24-Hr Live-In Block (${billSummary.effectiveMealDays} days): ${formatNaira(
          billSummary.activeCareFee
        )}`
      );
    }

    if (billSummary.effectiveMealDays > 0) {
      lines.push(
        `Daily Meals (${
          provideMeals
            ? "Client provides meals"
            : `${billSummary.effectiveMealDays} days at ${formatNaira(mealAllowanceDaily)}/day`
        }): ${formatNaira(billSummary.totalMealAllowance)}`
      );
    }

    lines.push(`Transport / Zone Fee: ${formatNaira(billSummary.safeTransport)}`);
    lines.push(`Total Due Now: ${formatNaira(billSummary.totalDueNow)}`);
    lines.push(`Estimated Monthly Run Rate: ${formatNaira(billSummary.estimatedMonthlyRunRate)}`);
    lines.push("Nurse Supervised Non-Medical Care: VACS Nigeria");

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(lines.join("\n"))
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 3000);
        })
        .catch(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 3000);
        });
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-8 shadow-sm space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
            <Calculator size={22} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#212E61]">
              2026 Rate Card, Client Quote &amp; Staff Earnings Calculator
            </h2>
            <p className="text-xs sm:text-sm text-[#667085] font-medium mt-0.5">
              Synced live to VACS Nigeria Rate Card ({STANDARD_MONTHLY_WORK_HOURS} hrs/mo basis · Tier 5 min {minCallOutDays} days · Day-{rotationCycleDays} rotation guard).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl w-fit shrink-0">
          <button
            type="button"
            onClick={() => setCalcTab("CLIENT_BILL")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              calcTab === "CLIENT_BILL"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            }`}
          >
            Client Bill &amp; Margin
          </button>
          <button
            type="button"
            onClick={() => setCalcTab("STAFF_EARNINGS")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              calcTab === "STAFF_EARNINGS"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            }`}
          >
            Staff Earnings ({STANDARD_MONTHLY_WORK_HOURS}h / Surge)
          </button>
        </div>
      </div>

      {calcTab === "CLIENT_BILL" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* Configuration Column */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#667085] mb-2">
                Client Name / Family Reference
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g., Mrs. Chioma Okoro"
                className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] text-sm font-semibold text-[#212E61] focus:outline-none focus:border-[#212E61] bg-[#F7F8FA]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#667085] mb-2">
                Select Care Plan Mode (Live Rate Card)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(["TIER_1", "TIER_2", "TIER_3", "TIER_4", "TIER_5"] as ServiceTierId[]).map((tKey) => {
                  const cfg = rateCard.tiers[tKey];
                  const isSelected = tier === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => setTier(tKey)}
                      className={`p-4 rounded-xl text-left border transition-colors flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? "bg-[#EEF6F6] border-[#212E61] ring-2 ring-[#212E61]/15"
                          : "bg-white border-[#E6EAF0] hover:border-[#212E61]/40"
                      }`}
                    >
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#86602B]">
                          {tKey.replace("_", " ")} · {getRankDefinition(cfg.minRank).shortLabel}
                        </span>
                        <h4 className="font-bold text-[#212E61] text-sm mt-0.5">
                          {cfg.shortName || cfg.name}
                        </h4>
                      </div>
                      <div className="mt-3 flex items-baseline justify-between">
                        <span className="text-xs font-bold text-[#667085] tabular-nums">
                          {tKey === "TIER_5"
                            ? `${formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)} / mo retainer`
                            : `${formatNaira(cfg.baseMonthlyNgn)} / mo`}
                        </span>
                        {isSelected && <Check size={16} className="text-[#212E61]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {tier !== "TIER_5" ? (
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]">
                <label className="block text-xs font-bold text-[#212E61] uppercase tracking-wider mb-2">
                  Billing Months
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {[1, 2, 3, 6].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonthsCount(m)}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        monthsCount === m
                          ? "bg-[#212E61] text-white border-[#212E61]"
                          : "bg-white text-[#263044] border-[#E6EAF0] hover:border-[#212E61]"
                      }`}
                    >
                      {m} {m === 1 ? "Month" : "Months"}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={monthsCount}
                    onChange={(e) =>
                      setMonthsCount(Math.min(12, Math.max(1, parseInt(e.target.value, 10) || 1)))
                    }
                    aria-label="Custom months"
                    className="w-24 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-bold text-[#212E61] tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <div className="p-5 bg-[#F7F0E4]/60 rounded-xl border border-[#CEA663]/40 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                  Tier 5 Standby &amp; Active 24-Hr Care Options ({minCallOutDays}-Day Min Call-Out)
                </h4>
                <div className="space-y-2">
                  {[
                    {
                      id: "STANDBY_ONLY",
                      label: `Monthly Standby Retainer Only (${formatNaira(
                        rateCard.tier5.standbyRetainerMonthlyNgn
                      )})`,
                    },
                    {
                      id: "SURGE_3_DAY",
                      label: `3-Day Minimum Call-Out Block (${formatNaira(
                        rateCard.tier5.minCallOutClientNgn
                      )} + ${formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)} retainer)`,
                    },
                    {
                      id: "SURGE_7_DAY",
                      label: `7-Day Weekly Block (${formatNaira(
                        rateCard.tier5.weeklyBlockClientNgn
                      )} + ${formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)} retainer)`,
                    },
                    {
                      id: "SURGE_14_DAY",
                      label: `14-Day Episode Rate (${formatNaira(
                        rateCard.tier5.fullEpisodeClientNgn
                      )} + ${formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)} retainer)`,
                    },
                    {
                      id: "CUSTOM_DAYS",
                      label: `Custom Active Days (${minCallOutDays}-day minimum · ${formatNaira(
                        rateCard.tier5.surgeDailyClientNgn
                      )}/day + ${formatNaira(rateCard.tier5.standbyRetainerMonthlyNgn)} retainer)`,
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-3 p-3 bg-white rounded-xl border border-[#E6EAF0] cursor-pointer hover:border-[#212E61]/40"
                    >
                      <input
                        type="radio"
                        name="tier5Option"
                        checked={tier5Option === opt.id}
                        onChange={() => setTier5Option(opt.id as any)}
                        className="accent-[#212E61]"
                      />
                      <span className="text-xs font-semibold text-[#212E61]">{opt.label}</span>
                    </label>
                  ))}
                </div>

                {tier5Option === "CUSTOM_DAYS" && (
                  <div>
                    <label className="block text-xs font-bold text-[#212E61] mb-1">
                      Number of Active 24-Hr Days (Minimum {minCallOutDays} Days)
                    </label>
                    <input
                      type="number"
                      min={minCallOutDays}
                      max={30}
                      value={Math.max(minCallOutDays, activeDays)}
                      onChange={(e) =>
                        setActiveDays(
                          Math.min(30, Math.max(minCallOutDays, parseInt(e.target.value, 10) || minCallOutDays))
                        )
                      }
                      className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] bg-white text-sm font-semibold tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2.5">
                <label className="block text-xs font-bold text-[#212E61] uppercase tracking-wider">
                  Live-In Meal Allowance (Pass-Through)
                </label>
                <label className="flex items-start gap-2.5 text-xs font-medium text-[#263044] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provideMeals}
                    onChange={(e) => setProvideMeals(e.target.checked)}
                    className="mt-0.5 accent-[#212E61]"
                  />
                  <span>Client household supplies 3 daily meals</span>
                </label>
                {billSummary.effectiveMealDays === 0 ? (
                  <p className="text-xs text-[#667085]">
                    Applies when Tier 4 or Tier 5 active overnight days are selected.
                  </p>
                ) : !provideMeals ? (
                  <p className="text-xs text-[#86602B] font-semibold tabular-nums">
                    +{formatNaira(mealAllowanceDaily)}/day ({billSummary.effectiveMealDays} days ={" "}
                    {formatNaira(billSummary.totalMealAllowance)}, separate from margin)
                  </p>
                ) : (
                  <p className="text-xs text-[#667085]">₦0 meal allowance added.</p>
                )}
              </div>

              <div className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2">
                <label className="block text-xs font-bold text-[#212E61] uppercase tracking-wider">
                  Transport / Zone Fee (₦)
                </label>
                <input
                  type="number"
                  step={1000}
                  min={0}
                  value={transportFee}
                  onChange={(e) => setTransportFee(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] text-sm font-semibold bg-white tabular-nums"
                />
                <p className="text-xs text-[#667085]">Hub dispatch and caregiver transit fee</p>
              </div>
            </div>

            {billSummary.requiresRotationSplit && (
              <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] space-y-2.5">
                <p className="text-xs font-bold text-[#92400E] flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>
                    Day-{rotationCycleDays} Rotation Guardrail Active ({billSummary.effectiveMealDays}-Day Stay)
                  </span>
                </p>
                <p className="text-xs text-[#92400E]">
                  Live-in stays exceeding {rotationCycleDays} days rotate between Primary and Relief caregivers. Adjust the payout split below:
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#212E61] tabular-nums">
                  <label>
                    Primary Share: {liveInSplitPct}% ({formatNaira(billSummary.primaryShareNgn)})
                  </label>
                  <input
                    type="range"
                    min={25}
                    max={75}
                    step={5}
                    value={liveInSplitPct}
                    onChange={(e) => setLiveInSplitPct(Number(e.target.value))}
                    className="accent-[#212E61]"
                  />
                  <span>
                    Relief Share: {100 - liveInSplitPct}% ({formatNaira(billSummary.reliefShareNgn)})
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Itemized Output Summary Column */}
          <div className="lg:col-span-5 bg-[#212E61] text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between shadow-md">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/15 pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                  Client Bill &amp; Margin Breakdown
                </span>
                <span className="text-xs text-[#A3C7CF]">Nigeria Naira (₦)</span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-[#E6EAF0]/80">Care Plan</span>
                  <span className="font-bold text-right">
                    {billSummary.tierShortName} ({billSummary.minRankLabel})
                  </span>
                </div>

                {tier === "TIER_5" ? (
                  <>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#E6EAF0]/80">Monthly Standby Retainer</span>
                      <span className="font-bold text-[#CEA663] tabular-nums">
                        {formatNaira(billSummary.retainerFee)}
                      </span>
                    </div>
                    {billSummary.activeCareFee > 0 && (
                      <div className="flex justify-between gap-3">
                        <span className="text-[#E6EAF0]/80">
                          Active 24-Hr Care ({billSummary.effectiveMealDays} days)
                        </span>
                        <span className="font-bold text-white tabular-nums">
                          {formatNaira(billSummary.activeCareFee)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#E6EAF0]/80">
                      Monthly Base ({monthsCount} mo)
                    </span>
                    <span className="font-bold text-[#CEA663] tabular-nums">
                      {formatNaira(billSummary.activeCareFee)}
                    </span>
                  </div>
                )}

                {billSummary.effectiveMealDays > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#E6EAF0]/80">
                      Feeding Allowance ({provideMeals ? "Client meals" : `${billSummary.effectiveMealDays}d`})
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatNaira(billSummary.totalMealAllowance)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-3">
                  <span className="text-[#E6EAF0]/80">Transport &amp; Zone Fee</span>
                  <span className="font-bold tabular-nums">
                    {formatNaira(billSummary.safeTransport)}
                  </span>
                </div>

                <div className="border-t border-white/15 pt-4 space-y-2">
                  <div className="flex justify-between items-baseline gap-3">
                    <span className="text-xs uppercase tracking-wider text-[#E6EAF0]/80 font-bold">
                      Total Due Now
                    </span>
                    <span className="text-2xl font-bold text-white tabular-nums">
                      {formatNaira(billSummary.totalDueNow)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3">
                    <span className="text-xs text-[#A3C7CF]">Estimated Monthly Run Rate</span>
                    <span className="text-sm font-bold text-[#CEA663] tabular-nums">
                      {formatNaira(billSummary.estimatedMonthlyRunRate)} / mo
                    </span>
                  </div>
                </div>

                {/* Internal Staff Payout & VACS Margin Box */}
                <div className="mt-3 p-4 rounded-xl bg-white/10 border border-white/15 space-y-2 text-xs tabular-nums">
                  <p className="font-bold uppercase tracking-wider text-[#CEA663]">
                    Internal Payout &amp; Margin Split
                  </p>
                  <div className="flex justify-between">
                    <span className="text-[#E6EAF0]/80">Caregiver Base Payout</span>
                    <span className="font-bold">
                      {formatNaira(billSummary.caregiverCarePayout)}
                      {billSummary.caregiverHourlyEquiv > 0
                        ? ` (≈ ${formatNaira(Math.round(billSummary.caregiverHourlyEquiv))}/hr)`
                        : ""}
                    </span>
                  </div>
                  {billSummary.rnAllocation > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#E6EAF0]/80">RN Quality Supervision</span>
                      <span className="font-bold">{formatNaira(billSummary.rnAllocation)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#E6EAF0]/80">VACS Gross Profit</span>
                    <span className="font-bold text-[#A7F3D0]">
                      {formatNaira(billSummary.vacsGrossProfit)} ({billSummary.marginPct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 space-y-2">
              <Button
                type="button"
                variant="gold"
                onClick={handleCopySummary}
                className="w-full h-12 rounded-xl text-xs font-bold uppercase tracking-wider gap-2"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Bill Summary Copied" : "Copy Client Bill Summary"}
              </Button>
              <p className="text-[11px] text-center text-[#A3C7CF]">
                Nurse Supervised Non-Medical Home Care · VACS Nigeria
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* Staff Earnings Configuration */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#667085] mb-2">
                Select Staff Role / Rank ({STANDARD_MONTHLY_WORK_HOURS} Hrs/Mo Standard)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {staffSchedule.map((role) => {
                  const selected = staffRole === role.roleCode;
                  return (
                    <button
                      key={role.roleCode}
                      type="button"
                      onClick={() => {
                        setStaffRole(role.roleCode);
                        if (!role.isCaregiverRank && payMode === "TIER_5_SURGE") {
                          setPayMode("MONTHLY_STANDARD");
                        }
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? "bg-[#EEF6F6] border-[#212E61] ring-2 ring-[#212E61]/15"
                          : "bg-white border-[#E6EAF0] hover:border-[#212E61]/40"
                      }`}
                    >
                      <p className="text-xs font-bold text-[#86602B]">{role.tierReference}</p>
                      <p className="text-sm font-bold text-[#212E61] mt-0.5">{role.shortTitle}</p>
                      <p className="text-xs font-semibold text-[#065F46] mt-1 tabular-nums">
                        {role.monthlyPayLabel} · {role.hourlyPayLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#212E61]">
                Shift / Deployment Pay Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: "MONTHLY_STANDARD", label: `Monthly (${STANDARD_MONTHLY_WORK_HOURS}h)` },
                  { id: "HOURLY_SHIFT", label: "Hourly Pro-Rata" },
                  {
                    id: "TIER_5_SURGE",
                    label: `Tier 5 Surge (${formatNaira(rateCard.tier5.surgeDailyCaregiverPayoutNgn)}/d)`,
                    disabled: !staffSchedule.find((r) => r.roleCode === staffRole)?.isCaregiverRank,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => setPayMode(opt.id as any)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      payMode === opt.id
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-white text-[#263044] border-[#E6EAF0]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {payMode === "HOURLY_SHIFT" && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Scheduled Hours Worked (Exact Hourly Basis: ₦
                    {staffEarningsResult.hourlyExactNgn.toFixed(2)}/hr)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={320}
                    value={hoursWorked}
                    onChange={(e) => setHoursWorked(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-bold tabular-nums"
                  />
                </div>
              )}

              {payMode === "TIER_5_SURGE" && (
                <div className="pt-2 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1">
                      Active Tier 5 Live-In Days (Min {minCallOutDays} Days)
                    </label>
                    <input
                      type="number"
                      min={minCallOutDays}
                      max={30}
                      value={Math.max(minCallOutDays, surgeDays)}
                      onChange={(e) =>
                        setSurgeDays(
                          Math.min(30, Math.max(minCallOutDays, Number(e.target.value) || minCallOutDays))
                        )
                      }
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-bold tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#263044] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={staffLiveInMealsProvided}
                      onChange={(e) => setStaffLiveInMealsProvided(e.target.checked)}
                      className="accent-[#212E61]"
                    />
                    <span>
                      Client household supplies meals (uncheck to add +{formatNaira(mealAllowanceDaily)}
                      /day feeding pass-through)
                    </span>
                  </label>
                </div>
              )}

              {staffEarningsResult.requiresDay7Rotation && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] space-y-2 text-xs text-[#92400E]">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle size={14} />
                    <span>{staffEarningsResult.rotationNotice}</span>
                  </p>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">Primary Split: {staffPrimaryPct}%</span>
                    <input
                      type="range"
                      min={25}
                      max={75}
                      step={5}
                      value={staffPrimaryPct}
                      onChange={(e) => setStaffPrimaryPct(Number(e.target.value))}
                      className="accent-[#212E61]"
                    />
                    <span className="font-semibold">Relief Split: {100 - staffPrimaryPct}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Staff Earnings Output */}
          <div className="lg:col-span-5 bg-[#212E61] text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between shadow-md">
            <div className="space-y-4 tabular-nums">
              <div className="flex items-center justify-between border-b border-white/15 pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663] flex items-center gap-1.5">
                  <Users size={14} /> Staff Earnings Breakdown
                </span>
                <span className="text-xs text-[#A3C7CF]">{STANDARD_MONTHLY_WORK_HOURS} hrs/mo basis</span>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#E6EAF0]/80">Role / Rank</span>
                  <span className="font-bold">{staffEarningsResult.roleLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#E6EAF0]/80">Standard Hourly Basis</span>
                  <span className="font-bold">
                    ₦
                    {staffEarningsResult.hourlyExactNgn.toLocaleString("en-NG", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    /hr (≈ {formatNaira(staffEarningsResult.hourlyDisplayNgn)}/hr)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#E6EAF0]/80">
                    {staffEarningsResult.isCrisisSurge
                      ? `Tier 5 Surge (${staffEarningsResult.effectiveDays} days)`
                      : payMode === "HOURLY_SHIFT"
                      ? `Scheduled Hours (${staffEarningsResult.hoursWorked} hrs)`
                      : "Monthly Base Pay"}
                  </span>
                  <span className="font-bold text-[#CEA663]">
                    {formatNaira(staffEarningsResult.baseEarningsNgn)}
                  </span>
                </div>
                {staffEarningsResult.feedingAllowanceNgn > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#E6EAF0]/80">
                      Feeding Allowance ({staffEarningsResult.effectiveDays}d)
                    </span>
                    <span className="font-bold text-[#A7F3D0]">
                      +{formatNaira(staffEarningsResult.feedingAllowanceNgn)}
                    </span>
                  </div>
                )}

                {staffEarningsResult.requiresDay7Rotation && (
                  <div className="p-3 rounded-xl bg-white/10 border border-white/15 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>Primary Caregiver ({staffPrimaryPct}%)</span>
                      <span className="font-bold">{formatNaira(staffEarningsResult.primaryShareNgn)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Relief Caregiver ({100 - staffPrimaryPct}%)</span>
                      <span className="font-bold">{formatNaira(staffEarningsResult.reliefShareNgn)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-white/15 pt-4 flex justify-between items-baseline">
                <span className="text-xs font-bold uppercase tracking-wider text-[#E6EAF0]/80">
                  Total Caregiver Payout
                </span>
                <span className="text-2xl font-bold text-white">
                  {formatNaira(staffEarningsResult.totalCaregiverPayoutNgn)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#A3C7CF] pt-4">
              Feeding allowance passes 100% directly to the caregiver when household meals are not supplied.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
