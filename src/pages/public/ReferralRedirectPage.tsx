import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Gift,
  GraduationCap,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";
import {
  normalizeReferralHandle,
  setStoredReferralAttribution,
} from "../../lib/referralEngine";

interface ResolvedHandlePayload {
  valid: boolean;
  referralCode?: string;
  username?: string;
  handle: string;
  matchedHandle?: string;
  isAlias?: boolean;
  referrerUid?: string;
  referrerFirstName?: string;
  referrerRole?: string;
  discountPct?: number;
  error?: string;
}

export default function ReferralRedirectPage() {
  const { handle: rawHandle } = useParams<{ handle: string }>();
  const cleanHandle = normalizeReferralHandle(rawHandle || "");

  const [loading, setLoading] = useState(true);
  const [resolved, setResolved] = useState<ResolvedHandlePayload | null>(null);

  useEffect(() => {
    let active = true;
    if (!cleanHandle) {
      setResolved({ valid: false, handle: "", error: "No referral code or username provided." });
      setLoading(false);
      return;
    }

    (async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/referrals/resolve/${encodeURIComponent(cleanHandle)}?track=1`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (!active) return;

        if (res.ok && data?.valid && (data?.referralCode || data?.handle)) {
          const canonicalRef = data.referralCode || data.handle;
          setStoredReferralAttribution(canonicalRef);
          setResolved(data);
        } else {
          setResolved({
            valid: false,
            handle: cleanHandle,
            error: data?.error || "We could not find an active referral partner with that code or username.",
          });
        }
      } catch {
        if (!active) return;
        setResolved({
          valid: false,
          handle: cleanHandle,
          error: "Could not verify that referral link right now. Please try again.",
        });
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [cleanHandle]);

  const activeCode = resolved?.referralCode || resolved?.handle || cleanHandle;
  const activeUsername = resolved?.username || resolved?.handle || "";
  const signupUrl = `/signup?ref=${encodeURIComponent(activeCode)}`;
  const bookUrl = `/book?ref=${encodeURIComponent(activeCode)}`;
  const academyUrl = `/academy?ref=${encodeURIComponent(activeCode)}`;

  return (
    <MainLayout>
      <SEOHead
        title={
          resolved?.valid
            ? `Referral Invite ${activeCode} · 5% Welcome Discount | VACS Nigeria`
            : "Referral Invitation | Visiting Angels Caregivers Solutions"
        }
        description="Join VACS Home Care or Training Academy across Nigeria with your 5% referral welcome discount."
      />

      <div className="min-h-[calc(100dvh-64px)] bg-[#F7F8FA] pt-20 sm:pt-24 lg:pt-32 pb-20 px-4 sm:px-6 font-sans text-[#263044]">
        <div className="max-w-4xl mx-auto space-y-6">
          {loading ? (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-4">
              <div className="w-10 h-10 border-4 border-[#212E61] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-semibold text-[#667085]">
                Checking referral invitation {cleanHandle}...
              </p>
            </div>
          ) : resolved?.valid ? (
            <>
              <div className="bg-[#212E61] text-white rounded-2xl p-6 sm:p-10 space-y-6">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#CEA663]">
                  <Gift size={16} />
                  <span>VACS Referral Welcome Offer</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>Code Active for 30 Days</span>
                </div>

                <div className="space-y-3 max-w-2xl">
                  <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance">
                    Referral Code {activeCode}
                    {activeUsername ? ` (@${activeUsername})` : ""} · 5% Welcome Discount Active
                  </h1>
                  <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                    {resolved.referrerFirstName
                      ? `${resolved.referrerFirstName} invited you to Visiting Angels Caregivers Solutions (VACS). `
                      : "You were invited to Visiting Angels Caregivers Solutions (VACS). "}
                    Your 5% welcome discount is saved on this browser and applies automatically when you sign up, book home care, or enroll in the Academy.
                  </p>
                </div>

                {resolved.isAlias && resolved.matchedHandle && (
                  <p className="text-xs text-[#A3C7CF]">
                    Linked safely to member referral code <strong className="font-mono">{activeCode}</strong>.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link to={signupUrl}>
                    <Button
                      variant="gold"
                      size="lg"
                      className="rounded-xl px-6 gap-2 whitespace-nowrap shrink-0"
                    >
                      <UserPlus size={18} />
                      <span>Create Account</span>
                      <ArrowRight size={16} />
                    </Button>
                  </Link>
                  <Link to={bookUrl}>
                    <Button
                      variant="outline"
                      size="lg"
                      className="rounded-xl px-6 gap-2 border-white/30 bg-white/10 text-white hover:bg-white hover:text-[#212E61] whitespace-nowrap shrink-0"
                    >
                      <HeartHandshake size={18} />
                      <span>Book Home Care</span>
                    </Button>
                  </Link>
                  <Link to={academyUrl}>
                    <Button
                      variant="outline"
                      size="lg"
                      className="rounded-xl px-6 gap-2 border-white/30 bg-white/10 text-white hover:bg-white hover:text-[#212E61] whitespace-nowrap shrink-0"
                    >
                      <GraduationCap size={18} />
                      <span>Enroll in Academy</span>
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
                        <HeartHandshake size={22} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#86602B]">For Families &amp; Seniors</p>
                        <h2 className="text-lg font-bold text-[#212E61]">Book Home Care</h2>
                      </div>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Trusted non-medical daily care, mobility support, companionship, and RN nurse quality checks at home across Nigeria.
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#263044]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                        <span>5% off your Month 1 care invoice with code {activeCode}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                        <span>Caregivers verified with guarantors and supervised by an RN</span>
                      </li>
                    </ul>
                  </div>

                  <Link to={bookUrl}>
                    <Button className="w-full h-11 rounded-xl gap-2 text-sm font-bold">
                      <span>Start Care Request (5% Off)</span>
                      <ArrowRight size={15} />
                    </Button>
                  </Link>
                </div>

                <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#F7F0E4] text-[#86602B] flex items-center justify-center shrink-0">
                        <GraduationCap size={22} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#86602B]">For Caregiver Students</p>
                        <h2 className="text-lg font-bold text-[#212E61]">Enroll in VACS Academy</h2>
                      </div>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Train step by step across 4 progressive certification levels (PCA, HCA, SCA I, SCA II) with Nurse Eunice guidance.
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#263044]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                        <span>5% off your first paid public course tuition at checkout</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[#065F46] shrink-0" />
                        <span>Verifiable VACS certificate ID upon passing each level exam</span>
                      </li>
                    </ul>
                  </div>

                  <Link to={academyUrl}>
                    <Button
                      variant="gold"
                      className="w-full h-11 rounded-xl gap-2 text-sm font-bold"
                    >
                      <span>Join VACS Academy (5% Off)</span>
                      <ArrowRight size={15} />
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-xs text-[#475569]">
                <ShieldCheck size={18} className="text-[#212E61] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Referral code <strong className="font-mono text-[#212E61]">{activeCode}</strong> is saved safely in this browser for 30 days and will attach to your member profile automatically when you sign up.
                </p>
              </div>
            </>
          ) : (
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 sm:p-10 text-center space-y-5 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center mx-auto">
                <ShieldAlert size={22} />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-bold text-[#212E61]">
                  Referral Code Not Found
                </h1>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {resolved?.error ||
                    `The referral code "${cleanHandle}" is not active. You can still sign up, book home care, or join VACS Academy directly.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link to="/signup">
                  <Button className="h-11 px-5 rounded-xl text-sm font-bold">
                    Create Account
                  </Button>
                </Link>
                <Link to="/book">
                  <Button variant="outline" className="h-11 px-5 rounded-xl text-sm font-bold">
                    Book Home Care
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
