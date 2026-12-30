import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  GraduationCap,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  OFFICIAL_VACS_BRAND,
  type PublicIdVerificationResult,
  formatIdDateLabel,
  verifyPublicIdentityCard,
} from "../../lib/identityCardEngine";
import SiteFooter from "../../components/layout/SiteFooter";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";

export default function VerifyIdentityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("t") || searchParams.get("id") || "";
  const [inputVal, setInputVal] = useState(initialQuery);
  const [loading, setLoading] = useState(Boolean(initialQuery));
  const [result, setResult] = useState<PublicIdVerificationResult | null>(null);

  const runCheck = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setLoading(true);
    const res = await verifyPublicIdentityCard(clean);
    setResult(res);
    setLoading(false);
  };

  useEffect(() => {
    if (initialQuery) {
      runCheck(initialQuery);
    }
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputVal.trim();
    if (!clean) return;
    setSearchParams({ id: clean });
    runCheck(clean);
  };

  const renderStatusBanner = (res: PublicIdVerificationResult) => {
    const st = res.verificationStatus;
    if (st.startsWith("Verified")) {
      return (
        <div className="p-4 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] flex items-center gap-3">
          <CheckCircle2 size={24} className="shrink-0" />
          <div>
            <p className="text-base font-extrabold">{st}</p>
            <p className="text-xs font-medium">{res.message}</p>
          </div>
        </div>
      );
    }
    if (st === "Pending Verification") {
      return (
        <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] flex items-center gap-3">
          <Clock size={24} className="shrink-0" />
          <div>
            <p className="text-base font-extrabold">{st}</p>
            <p className="text-xs font-medium">{res.message}</p>
          </div>
        </div>
      );
    }
    if (st === "Suspended" || st === "Revoked") {
      return (
        <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] flex items-center gap-3">
          <Ban size={24} className="shrink-0" />
          <div>
            <p className="text-base font-extrabold">{st}</p>
            <p className="text-xs font-medium">{res.message}</p>
          </div>
        </div>
      );
    }
    return (
      <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] flex items-center gap-3">
        <AlertTriangle size={24} className="shrink-0" />
        <div>
          <p className="text-base font-extrabold">Invalid ID</p>
          <p className="text-xs font-medium">{res.message}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#212E61]">
      <SEOHead
        title="Verify VACS Staff or Student ID | Official Lookup"
        description="Confirm the active status of a Visiting Angels Caregivers Solutions caregiver, staff member, or Academy student ID card."
        canonicalPath="/verify-id"
      />
      <header className="bg-[#212E61] text-white border-b border-[#CEA663]/40 sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src={OFFICIAL_VACS_BRAND.logoPath}
              alt="Visiting Angels Caregivers Solutions emblem"
              className="w-11 h-11 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-base font-bold text-white leading-tight truncate">
                Visiting Angels
              </div>
              <div className="text-[11px] font-semibold text-[#CEA663] truncate">
                Live ID Check
              </div>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white shrink-0"
          >
            <ArrowLeft size={14} /> Home
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#CEA663]/15 border border-[#CEA663]/40 text-[#86602B] text-xs font-bold">
            <ShieldCheck size={14} /> Official VACS ID Check
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#212E61]">
            Verify Staff or Student ID
          </h1>
          <p className="text-sm text-[#475569]">
            Scan the QR code on a VACS ID card or type the ID number below to confirm live status.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E6EAF0] rounded-2xl p-5 shadow-xs space-y-3"
        >
          <label className="block text-xs font-bold text-[#212E61]">
            Enter Staff ID or Student ID
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-3.5 text-[#64748B]" />
              <input
                type="text"
                required
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="VACS-EMP-2026-000001"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-sm font-mono font-bold text-[#212E61] focus:outline-none focus:ring-2 focus:ring-[#212E61]"
              />
            </div>
            <Button type="submit" variant="gold" className="h-11 px-6 font-bold text-xs">
              {loading ? "Checking..." : "Check ID"}
            </Button>
          </div>
        </form>

        {loading && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 text-center text-sm text-[#667085]">
            Checking live VACS record...
          </div>
        )}

        {!loading && result && (
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
            {renderStatusBanner(result)}

            {result.card && (
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 pt-2">
                <div className="w-28 h-32 rounded-xl border-2 border-[#CEA663] bg-[#F7F8FA] overflow-hidden shrink-0 flex items-center justify-center">
                  {result.card.photoUrl ? (
                    <img
                      src={result.card.photoUrl}
                      alt={result.card.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-3xl font-extrabold text-[#212E61]">
                      {result.card.fullName[0]}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86602B]">
                    {result.card.cardType === "STAFF" ? (
                      <>
                        <UserCheck size={14} /> Official Staff ID Card
                      </>
                    ) : (
                      <>
                        <GraduationCap size={14} /> VACS Academy Student ID
                      </>
                    )}
                  </div>
                  <h2 className="text-2xl font-extrabold text-[#212E61]">
                    {result.card.fullName}
                  </h2>
                  <p className="text-sm font-semibold text-[#475569]">
                    {result.card.designation}
                  </p>
                  <div className="inline-block px-3 py-1 rounded-lg bg-[#FAF3E3] border border-[#CEA663] font-mono text-sm font-bold text-[#212E61]">
                    {result.card.uniqueId}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 text-xs text-left">
                    {result.card.cardType === "STAFF" ? (
                      <>
                        <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                          <p className="text-[#667085]">Department</p>
                          <p className="font-bold text-[#212E61]">
                            {result.card.department || "Care Services"}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                          <p className="text-[#667085]">State of Assignment</p>
                          <p className="font-bold text-[#212E61]">
                            {result.card.stateOfAssignment || "Imo State"}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                          <p className="text-[#667085]">Programme</p>
                          <p className="font-bold text-[#212E61]">
                            {result.card.programme || "HCA"}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                          <p className="text-[#667085]">Training Start</p>
                          <p className="font-bold text-[#212E61]">
                            {formatIdDateLabel(result.card.trainingStartDate)}
                          </p>
                        </div>
                      </>
                    )}
                    <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                      <p className="text-[#667085]">Joining Date</p>
                      <p className="font-bold text-[#212E61]">
                        {formatIdDateLabel(result.card.joiningDate)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0]">
                      <p className="text-[#667085]">Last Checked</p>
                      <p className="font-bold text-[#212E61] tabular-nums">
                        {result.card.updatedAtWat || "Live"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#667085] border-t border-[#E6EAF0] pt-3">
              For privacy protection, only public confirmation details are shown here. Private phone numbers, home addresses, payroll, and school marks are never displayed.
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
