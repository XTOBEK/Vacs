import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Stethoscope, Heart, UserPlus, Users, ArrowRight, ShieldCheck } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import { db } from "../../lib/firebase";
import {
  DEFAULT_RATE_CARD,
  RateCardConfig,
  STANDARD_MONTHLY_WORK_HOURS,
  StaffCompensationRoleCode,
  formatNaira,
  getStaffCompensationSchedule,
  normalizeRateCardConfig,
} from "../../lib/vacsTypes";
import careersCaregiverTeamImg from "../../assets/images/careers_caregiver_team_1797170691737.jpg";

const ROLE_ICON_MAP: Record<StaffCompensationRoleCode, typeof UserPlus> = {
  PCA: UserPlus,
  HCA: UserPlus,
  SCA_I: Heart,
  SCA_II: Heart,
  RN: Stethoscope,
  COORDINATOR: Users,
  HM: Stethoscope,
};

export default function CareersPage() {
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

  const roles = useMemo(() => {
    const schedule = getStaffCompensationSchedule(rateCard);
    const displayOrder: StaffCompensationRoleCode[] = [
      "PCA",
      "HCA",
      "SCA_I",
      "SCA_II",
      "RN",
      "COORDINATOR",
      "HM",
    ];
    return displayOrder
      .map((code) => schedule.find((item) => item.roleCode === code))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [rateCard]);

  return (
    <MainLayout>
      <SEOHead
        title="Caregiver Jobs Near Me in Nigeria | VACS Careers"
        description="Apply for caregiver jobs near me in Owerri, Lagos, Abuja & more. Fair Naira pay for day, night, and live-in home caregiver roles."
        keywords="caregiver jobs, caregiver jobs near me, live-in home caregiver jobs, home caregiver vacancies Nigeria, PCA HCA SCA caregiver jobs Owerri Lagos Abuja"
        canonicalPath="/careers"
        schema={{
          "@type": "WebPage",
          name: "Caregiver Jobs Near Me in Nigeria | VACS Careers",
          description:
            "Apply for non-medical home caregiver jobs, live-in home caregiver shifts, quality supervision, and care coordination roles across New Owerri, Lagos, Abuja, and Nigeria.",
          mainEntity: {
            "@type": "JobPosting",
            title: "Home Caregiver & Live-In Home Caregiver (PCA, HCA, SCA)",
            description:
              "Non-medical home caregiver positions delivering companionship, personal care, meal preparation, and daily living support across Nigeria with structured quality supervision and certified VACS E-Academy training growth.",
            employmentType: ["FULL_TIME", "PART_TIME"],
            hiringOrganization: {
              "@type": "Organization",
              name: "Visiting Angels Caregivers Solutions (VACS Nigeria)",
              sameAs: "https://visitingangels.com.ng",
            },
            jobLocation: [
              {
                "@type": "Place",
                address: {
                  "@type": "PostalAddress",
                  streetAddress: "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor",
                  addressLocality: "New Owerri",
                  addressRegion: "Imo State",
                  postalCode: "460281",
                  addressCountry: "NG",
                },
              },
              {
                "@type": "Place",
                address: {
                  "@type": "PostalAddress",
                  addressLocality: "Lagos",
                  addressRegion: "Lagos State",
                  addressCountry: "NG",
                },
              },
              {
                "@type": "Place",
                address: {
                  "@type": "PostalAddress",
                  addressLocality: "Abuja",
                  addressRegion: "FCT",
                  addressCountry: "NG",
                },
              },
            ],
            baseSalary: {
              "@type": "MonetaryAmount",
              currency: "NGN",
              value: {
                "@type": "QuantitativeValue",
                minValue: Math.round(rateCard.tiers.TIER_1.caregiverMonthlyPayNgn ?? 65000),
                maxValue: Math.round(rateCard.tiers.TIER_4.caregiverMonthlyPayNgn ?? 155000),
                unitText: "MONTH",
              },
            },
          },
        }}
      />
      <div className="min-h-dvh bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 lg:px-8 font-sans text-[#263044]">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Switch notice for families seeking care */}
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#667085] font-medium">
              <span className="font-bold text-[#212E61]">Job Applications:</span> Apply here to work with VACS. Need care for a family member?
            </p>
            <Link to="/enroll" className="shrink-0">
              <Button variant="outline" size="sm" className="rounded-xl">
                Client Signup &rarr;
              </Button>
            </Link>
          </div>

          <div className="text-center space-y-3 max-w-3xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
              Caregiver Jobs Near Me &amp; 2026 Nigeria Pay Schedule
            </p>
            <h1 className="text-[clamp(1.85rem,4vw,3.1rem)] font-extrabold tracking-tight text-[#212E61] break-words text-balance">
              Caregiver Jobs in Owerri, Lagos, Abuja &amp; Across Nigeria
            </h1>
            <p className="text-[15px] sm:text-base text-[#667085] leading-relaxed">
              Good care takes patience, steady hands, and honesty. VACS offers day, night, and live-in home caregiver roles with clear shift rules, fair Naira pay tied to your rank ({STANDARD_MONTHLY_WORK_HOURS} hrs/mo basis), and free internal Academy training so you grow safely.
            </p>
          </div>

          <div className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 aspect-[4/3] w-full overflow-hidden">
              <img
                src={careersCaregiverTeamImg}
                alt="Smiling uniformed VACS caregivers inside the caregiver training center"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 p-6 sm:p-8 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C]">
                Respect, Free Staff Academy &amp; Clear Growth
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                Grow From Starter Caregiver to Senior Care Leader
              </h2>
              <p className="text-sm text-[#667085] leading-relaxed">
                Start as a Personal Care Assistant (PCA / HCA I) and advance through the VACS Training Academy (₦0 tuition waiver for internal staff) to HCA II, SCA I, and SCA II with verified certificates and higher pay bands.
              </p>
              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs text-[#263044] space-y-1 tabular-nums">
                <p className="font-bold text-[#212E61] flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#065F46]" />
                  <span>Tier 5 Urgent Live-In Bonus &amp; Meal Policy</span>
                </p>
                <p className="text-[#667085]">
                  Qualified HCA II+ caregivers on Tier 5 24-Hr call-in respite earn{" "}
                  <strong className="text-[#212E61]">
                    {formatNaira(rateCard.tier5.surgeDailyCaregiverPayoutNgn)}/day
                  </strong>{" "}
                  ({formatNaira(rateCard.tier5.minCallOutCaregiverPayoutNgn)} 3-day min,{" "}
                  {formatNaira(rateCard.tier5.weeklyBlockCaregiverPayoutNgn)}/wk) plus household meals or{" "}
                  <strong className="text-[#212E61]">
                    +{formatNaira(rateCard.subsistence.dailyFeedingAllowanceNgn)}/day
                  </strong>{" "}
                  feeding allowance, with Day-7 rotation.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap gap-2.5">
                <Link to="/dashboard/academy">
                  <Button variant="outline" size="sm" className="rounded-xl">
                    Explore Training Academy
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Role Cards (1 col mobile, 2 cols tablet, 3 cols laptop) */}
          <div className="grid grid-cols-1 md:grid-cols-2 min-[1025px]:grid-cols-3 gap-6">
            {roles.map((r) => {
              const Icon = ROLE_ICON_MAP[r.roleCode] || UserPlus;
              return (
                <div
                  key={r.roleCode}
                  className="bg-white border border-[#E6EAF0] p-6 sm:p-7 rounded-2xl hover:border-[#212E61]/40 hover:shadow-md transition-colors duration-150 flex flex-col justify-between gap-6 min-w-0"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-11 h-11 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center shrink-0">
                        <Icon size={22} />
                      </div>
                      <span className="text-xs font-semibold text-[#86602B]">
                        {r.badge}
                      </span>
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#212E61]">{r.title}</h2>
                      <div className="flex flex-wrap items-baseline gap-2 mt-2 tabular-nums">
                        <span className="text-base font-extrabold text-[#065F46]">
                          {r.monthlyPayLabel}
                        </span>
                        <span
                          className="text-xs font-semibold text-[#667085]"
                          title={`Exact: ₦${r.hourlyExactNgn.toLocaleString("en-NG", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} / hr (${STANDARD_MONTHLY_WORK_HOURS} hrs/mo basis)`}
                        >
                          ({r.hourlyPayLabel})
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#64748B] mt-0.5 tabular-nums">
                        Exact basis: ₦
                        {r.hourlyExactNgn.toLocaleString("en-NG", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                        /hr · {STANDARD_MONTHLY_WORK_HOURS} hrs/mo
                      </p>
                      <p className="text-[15px] sm:text-sm text-[#667085] leading-relaxed mt-2.5">{r.desc}</p>
                    </div>
                  </div>

                  <Link to={`/careers/apply?role=${r.careerApplyParam}`}>
                    <Button className="w-full min-h-[44px] rounded-xl gap-2">
                      Apply for {r.roleCode.replace("_", " ")} <ArrowRight size={16} />
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Integrity Callout */}
          <div className="p-6 sm:p-10 bg-[#212E61] rounded-2xl text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                Fair Review &amp; Safe Onboarding
              </h3>
              <p className="text-sm text-[#E6EAF0]/90 leading-relaxed">
                Our team reviews every new application carefully. We verify your background, ID, and guarantors before your first shift.
              </p>
            </div>
            <Link to="/careers/apply?role=PCA" className="shrink-0">
              <Button variant="gold" size="lg" className="rounded-xl">
                Start Staff Application
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
