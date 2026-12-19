import React, { useState } from "react";
import { Button } from "../ui/Button";
import { Calculator, Copy, Check } from "lucide-react";
import { formatNaira } from "../../lib/vacsTypes";

export default function CarePlanBillCalculator() {
  const [tier, setTier] = useState<"TIER_1" | "TIER_2" | "TIER_3" | "TIER_4" | "TIER_5">("TIER_2");
  const [clientName, setClientName] = useState("");
  const [monthsCount, setMonthsCount] = useState<number>(1);
  const [activeDays, setActiveDays] = useState<number>(7);
  const [tier5Option, setTier5Option] = useState<
    "STANDBY_ONLY" | "SURGE_3_DAY" | "SURGE_7_DAY" | "SURGE_14_DAY" | "CUSTOM_DAYS"
  >("SURGE_7_DAY");
  const [provideMeals, setProvideMeals] = useState(true);
  const [transportFee, setTransportFee] = useState<number>(5000);
  const [copied, setCopied] = useState(false);

  const TIER_RATES = {
    TIER_1: {
      name: "Tier 1: Companionship & Errands",
      baseMonthly: 100000,
      desc: "Light daily check-ins, companionship, and errands",
    },
    TIER_2: {
      name: "Tier 2: Assisted Daily Living & Mobility",
      baseMonthly: 140000,
      desc: "Bathing, hygiene, mobility, and medication reminders",
    },
    TIER_3: {
      name: "Tier 3: Intensive Non-Medical Care",
      baseMonthly: 185000,
      desc: "Extended daily support and close routine assistance",
    },
    TIER_4: {
      name: "Tier 4: Continuous 24/7 Live-In Support",
      baseMonthly: 240000,
      desc: "Round-the-clock live-in care with 7-day caregiver rotation",
    },
    TIER_5: {
      name: "Tier 5: Call-In Standby & Urgent Home Respite",
      baseMonthly: 25000,
      desc: "Monthly standby retainer plus 24-hr live-in call-out care",
    },
  };

  let retainerFee = 0;
  let activeCareFee = 0;
  let effectiveMealDays = 0;

  if (tier === "TIER_5") {
    retainerFee = 25000;
    if (tier5Option === "STANDBY_ONLY") {
      activeCareFee = 0;
      effectiveMealDays = 0;
    } else if (tier5Option === "SURGE_3_DAY") {
      activeCareFee = 31500;
      effectiveMealDays = 3;
    } else if (tier5Option === "SURGE_7_DAY") {
      activeCareFee = 70000;
      effectiveMealDays = 7;
    } else if (tier5Option === "SURGE_14_DAY") {
      activeCareFee = 140000;
      effectiveMealDays = 14;
    } else {
      effectiveMealDays = Math.max(1, activeDays);
      activeCareFee = effectiveMealDays * 10500;
    }
  } else {
    const safeMonths = Math.max(1, monthsCount);
    retainerFee = 0;
    activeCareFee = TIER_RATES[tier].baseMonthly * safeMonths;
    effectiveMealDays = tier === "TIER_4" ? safeMonths * 30 : 0;
  }

  const baseCareTotal = retainerFee + activeCareFee;
  const mealAllowanceDaily = 2500;
  const totalMealAllowance =
    !provideMeals && effectiveMealDays > 0 ? effectiveMealDays * mealAllowanceDaily : 0;
  const safeTransport = Math.max(0, Number(transportFee) || 0);
  const totalDueNow = baseCareTotal + totalMealAllowance + safeTransport;
  const estimatedMonthlyRunRate =
    tier === "TIER_5"
      ? 25000
      : TIER_RATES[tier].baseMonthly +
        (!provideMeals && tier === "TIER_4" ? 30 * mealAllowanceDaily : 0);

  const handleCopySummary = () => {
    const lines = [
      `VACS Care Plan Estimate for ${clientName.trim() || "Valued Client"}`,
      `Care Plan: ${TIER_RATES[tier].name}`,
      tier === "TIER_5"
        ? `Monthly Standby Retainer: ${formatNaira(retainerFee)}`
        : `Monthly Base Care (${monthsCount} month${monthsCount > 1 ? "s" : ""}): ${formatNaira(activeCareFee)}`,
    ];

    if (tier === "TIER_5" && activeCareFee > 0) {
      lines.push(`Active 24-Hr Care Block (${effectiveMealDays} days): ${formatNaira(activeCareFee)}`);
    }

    if (effectiveMealDays > 0) {
      lines.push(
        `Daily Meals (${
          provideMeals
            ? "Client provides meals"
            : `${effectiveMealDays} days at ₦2,500/day`
        }): ${formatNaira(totalMealAllowance)}`
      );
    }

    lines.push(`Transport / Zone Fee: ${formatNaira(safeTransport)}`);
    lines.push(`Total Due Now: ${formatNaira(totalDueNow)}`);
    lines.push(`Estimated Monthly Run Rate: ${formatNaira(estimatedMonthlyRunRate)}`);
    lines.push("Nurse Supervised Care: VACS Nigeria");

    navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E6EAF0] p-5 sm:p-8 shadow-sm space-y-6 font-sans text-[#263044]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#212E61] text-[#CEA663] flex items-center justify-center shrink-0">
            <Calculator size={22} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#212E61]">Care Plan Bill Calculator</h2>
            <p className="text-xs sm:text-sm text-[#667085] font-medium mt-0.5">
              Prepare clear itemized client quotes for RN and Super Admin billing reviews.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 bg-[#F7F0E4] text-[#86602B] rounded-lg text-xs font-bold border border-[#CEA663]/30 w-fit">
          Internal Staff Calculator
        </span>
      </div>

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
              Select Care Plan Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(Object.keys(TIER_RATES) as Array<keyof typeof TIER_RATES>).map((tKey) => {
                const item = TIER_RATES[tKey];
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
                        {tKey.replace("_", " ")}
                      </span>
                      <h4 className="font-bold text-[#212E61] text-sm mt-0.5">
                        {item.name.split(":")[1]?.trim() || item.name}
                      </h4>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-xs font-bold text-[#667085] tabular-nums">
                        {tKey === "TIER_5"
                          ? "₦25,000 / mo retainer"
                          : `${formatNaira(item.baseMonthly)} / mo`}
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
                    setMonthsCount(Math.min(12, Math.max(1, parseInt(e.target.value) || 1)))
                  }
                  aria-label="Custom months"
                  className="w-24 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-bold text-[#212E61] tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="p-5 bg-[#F7F0E4]/60 rounded-xl border border-[#CEA663]/40 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Tier 5 Standby &amp; Active 24-Hr Care Options
              </h4>
              <div className="space-y-2">
                {[
                  { id: "STANDBY_ONLY", label: "Monthly Standby Retainer Only (₦25,000)" },
                  { id: "SURGE_3_DAY", label: "3-Day Minimum Call-Out Block (₦31,500 + ₦25,000 retainer)" },
                  { id: "SURGE_7_DAY", label: "7-Day Weekly Block (₦70,000 + ₦25,000 retainer)" },
                  { id: "SURGE_14_DAY", label: "14-Day Episode Rate (₦140,000 + ₦25,000 retainer)" },
                  { id: "CUSTOM_DAYS", label: "Custom Active Days (₦10,500 / day + ₦25,000 retainer)" },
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
                    Number of Active 24-Hr Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={activeDays}
                    onChange={(e) => setActiveDays(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] bg-white text-sm font-semibold tabular-nums"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2.5">
              <label className="block text-xs font-bold text-[#212E61] uppercase tracking-wider">
                Live-In Meal Allowance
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
              {effectiveMealDays === 0 ? (
                <p className="text-xs text-[#667085]">
                  Applies when Tier 4 or Tier 5 active overnight days are selected.
                </p>
              ) : !provideMeals ? (
                <p className="text-xs text-[#86602B] font-semibold tabular-nums">
                  Adding ₦2,500/day ({effectiveMealDays} days = {formatNaira(totalMealAllowance)})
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
                onChange={(e) => setTransportFee(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full h-11 px-4 rounded-xl border border-[#E6EAF0] text-sm font-semibold bg-white tabular-nums"
              />
              <p className="text-xs text-[#667085]">Hub dispatch and caregiver transit fee</p>
            </div>
          </div>
        </div>

        {/* Itemized Output Summary Column */}
        <div className="lg:col-span-5 bg-[#212E61] text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between shadow-md">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-white/15 pb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
                Client Bill Breakdown
              </span>
              <span className="text-xs text-[#A3C7CF]">Nigeria Naira (₦)</span>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#E6EAF0]/80">Care Plan</span>
                <span className="font-bold text-right">
                  {TIER_RATES[tier].name.split(":")[1]?.trim() || TIER_RATES[tier].name}
                </span>
              </div>

              {tier === "TIER_5" ? (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#E6EAF0]/80">Monthly Standby Retainer</span>
                    <span className="font-bold text-[#CEA663] tabular-nums">
                      {formatNaira(retainerFee)}
                    </span>
                  </div>
                  {activeCareFee > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#E6EAF0]/80">
                        Active 24-Hr Care ({effectiveMealDays} days)
                      </span>
                      <span className="font-bold text-white tabular-nums">
                        {formatNaira(activeCareFee)}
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
                    {formatNaira(activeCareFee)}
                  </span>
                </div>
              )}

              {effectiveMealDays > 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#E6EAF0]/80">
                    Meal Allowance ({provideMeals ? "Client meals" : `${effectiveMealDays}d`})
                  </span>
                  <span className="font-bold tabular-nums">{formatNaira(totalMealAllowance)}</span>
                </div>
              )}

              <div className="flex justify-between gap-3">
                <span className="text-[#E6EAF0]/80">Transport &amp; Zone Fee</span>
                <span className="font-bold tabular-nums">{formatNaira(safeTransport)}</span>
              </div>

              <div className="border-t border-white/15 pt-4 space-y-2">
                <div className="flex justify-between items-baseline gap-3">
                  <span className="text-xs uppercase tracking-wider text-[#E6EAF0]/80 font-bold">
                    Total Due Now
                  </span>
                  <span className="text-2xl font-bold text-white tabular-nums">
                    {formatNaira(totalDueNow)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline gap-3">
                  <span className="text-xs text-[#A3C7CF]">Estimated Monthly Run Rate</span>
                  <span className="text-sm font-bold text-[#CEA663] tabular-nums">
                    {formatNaira(estimatedMonthlyRunRate)} / mo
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
              Nurse Supervised Home Care · VACS Nigeria
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
