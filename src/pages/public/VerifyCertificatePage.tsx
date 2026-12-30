import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  ShieldCheck,
  Search,
  AlertTriangle,
  ArrowLeft,
  Printer,
  FileCheck,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Lock,
} from "lucide-react";
import {
  CaregiverCertificateRecord,
  mapMintedAcademyCertToRecord,
  verifyCertificateReference,
} from "../../lib/certificateEngine";
import { verifyMintedCertificateWithFallback } from "../../lib/academyClientStore";
import { RichVacsCertificate } from "../../components/admin/RichVacsCertificate";
import SiteFooter from "../../components/layout/SiteFooter";
import { SEOHead } from "../../components/SEOHead";
import { Button } from "../../components/ui/Button";

export default function VerifyCertificatePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("ref") || searchParams.get("id") || "";
  const [inputVal, setInputVal] = useState<string>(initialQuery);
  const [result, setResult] = useState<CaregiverCertificateRecord | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(Boolean(initialQuery));
  const [searching, setSearching] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  const performVerification = useCallback(async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) return;
    setSearching(true);
    try {
      // Always check the live registry first before local fallback
      const mintedMatch = await verifyMintedCertificateWithFallback(query);
      if (mintedMatch) {
        setResult(mapMintedAcademyCertToRecord(mintedMatch));
        setHasSearched(true);
        return;
      }

      const localMatch = verifyCertificateReference(query);
      setResult(localMatch || null);
      setHasSearched(true);
    } catch {
      setResult(verifyCertificateReference(query));
      setHasSearched(true);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery) {
      performVerification(initialQuery);
    }
  }, [initialQuery, performVerification]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputVal.trim();
    if (!query) return;
    setSearchParams({ ref: query });
    performVerification(query);
  };

  const isValidatedAndApproved = Boolean(
    result &&
      result.status !== "REVOKED" &&
      result.rnApproved &&
      result.coordinatorOrAdminApproved &&
      (result.superAdminApproved || result.hmApproved) &&
      result.canDownload
  );

  const handlePrintPdf = () => {
    if (!isValidatedAndApproved) return;
    window.print();
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#212E61]">
      <SEOHead
        title="Verify VACS E-Academy Certificate | Official Lookup"
        description="Verify a Visiting Angels Caregivers Solutions E-Academy training certificate using its official reference number."
        canonicalPath="/verify-certificate"
      />
      {/* Public Header Navigation */}
      <header className="bg-[#212E61] text-white border-b border-[#CEA663]/30 sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/assets/vacs-emblem.png"
              alt="Visiting Angels Caregivers Solutions"
              className="w-12 h-12 object-contain"
            />
            <div>
              <div className="text-lg font-black tracking-tight text-white group-hover:text-[#CEA663] transition-colors">
                Visiting Angels
              </div>
              <div className="text-[10px] font-bold text-[#CEA663] uppercase tracking-wider">
                Caregivers Solutions · Certificate Check
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/verify-id"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#CEA663] text-[#212E61] hover:bg-[#b89355] transition"
            >
              Check ID Card
            </Link>
            <Link
              to="/"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Home
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#CEA663]/15 text-[#86602B] text-xs font-bold border border-[#CEA663]/30">
            <Award className="w-4 h-4" /> Official Certificate Check
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#212E61] tracking-tight">
            Verify a VACS Certificate
          </h1>
          <p className="text-sm text-[#475569] max-w-2xl mx-auto leading-relaxed">
            Enter a certificate number or permanent Staff / Student ID to confirm it is genuine, signed by both the Coordinator and RN Supervisor, and approved for download.
          </p>
        </div>

        {/* Search Input Box */}
        <div className="bg-white p-6 sm:p-7 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <form onSubmit={handleSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Certificate Number or Staff / Student ID
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. VACS-CERT-2026-HCA-1001"
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-[#F7F8FA] border border-slate-300 rounded-xl text-sm font-mono font-bold text-[#212E61] focus:outline-none focus:ring-2 focus:ring-[#212E61]"
                  />
                </div>
                <Button
                  type="submit"
                  variant="gold"
                  className="px-8 py-3 h-12 text-xs font-extrabold rounded-xl shadow transition flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-[#212E61]" />{" "}
                  {searching ? "Checking..." : "Check Certificate"}
                </Button>
              </div>
            </div>
          </form>
        </div>

        {/* Result Area */}
        {hasSearched && (
          <div className="space-y-6">
            {result ? (
              <div className="bg-[#18234C] rounded-2xl border-2 border-[#CEA663] shadow-xl overflow-hidden flex flex-col">
                <div className="bg-[#121A38] px-4 py-3 border-b border-[#CEA663]/30 flex flex-wrap items-center justify-between gap-3 text-white">
                  <div className="flex items-center gap-2.5">
                    <FileCheck className="w-5 h-5 text-[#CEA663]" />
                    <div>
                      <div className="text-xs font-bold text-amber-200 flex items-center gap-2 flex-wrap">
                        <span>{result.staffName} · {result.rankFullName}</span>
                        {result.status === "REVOKED" ? (
                          <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-bold">
                            REVOKED
                          </span>
                        ) : isValidatedAndApproved ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            Validated &amp; Ready for Download
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold">
                            Pending Approval
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-300 font-mono">
                        {result.idLabel || "Staff ID"}: {result.staffId} · Cert ID: {result.id}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center bg-black/30 rounded-lg p-1 border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.max(75, z - 15))}
                        className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomLevel(100)}
                        className="px-2 font-mono text-xs font-bold text-amber-200 hover:text-white cursor-pointer flex items-center gap-1"
                        title="Reset Zoom"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>{zoomLevel === 100 ? "Fit" : `${zoomLevel}%`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.min(160, z + 15))}
                        className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </div>

                    {isValidatedAndApproved ? (
                      <Button
                        type="button"
                        variant="gold"
                        onClick={handlePrintPdf}
                        className="h-9 px-4 rounded-xl text-xs font-extrabold gap-1.5 shadow"
                      >
                        <Printer className="w-4 h-4" /> Download PDF / Print
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold">
                        <Lock className="w-3.5 h-3.5" />
                        {result.status === "REVOKED"
                          ? "Revoked — Download Disabled"
                          : "Locked (Needs both signatures & HM/Super Admin approval)"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 sm:p-6 bg-[#0D1636] w-full">
                  <RichVacsCertificate
                    certificate={result}
                    showWorkflowStamps={false}
                    allowTemplateToggle={true}
                    zoomMultiplier={zoomLevel / 100}
                    compactToolbar={true}
                  />
                </div>

                <div className="bg-[#121A38] px-5 py-3 border-t border-[#CEA663]/30 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Matched against the official VACS certificate record</span>
                  </div>
                  <div className="font-mono text-[11px] text-amber-200">
                    ID: {result.id}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-10 text-center space-y-3">
                <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Certificate Not Found</h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  We could not find a VACS certificate for <span className="font-mono font-bold text-slate-900">"{inputVal}"</span>. Please check the number and try again.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
