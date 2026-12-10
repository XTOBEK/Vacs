import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  ShieldCheck,
  Search,
  AlertTriangle,
  ArrowLeft,
} from "lucide-react";
import {
  CaregiverCertificateRecord,
  mapMintedAcademyCertToRecord,
  verifyCertificateReference,
} from "../../lib/certificateEngine";
import { RichVacsCertificate } from "../../components/admin/RichVacsCertificate";
import SiteFooter from "../../components/layout/SiteFooter";

export default function VerifyCertificatePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("ref") || searchParams.get("id") || "";
  const [inputVal, setInputVal] = useState<string>(initialQuery);
  const [result, setResult] = useState<CaregiverCertificateRecord | null>(
    initialQuery ? verifyCertificateReference(initialQuery) : null
  );
  const [hasSearched, setHasSearched] = useState<boolean>(Boolean(initialQuery));
  const [searching, setSearching] = useState<boolean>(false);

  const performVerification = useCallback(async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) return;
    setSearching(true);
    try {
      const localMatch = verifyCertificateReference(query);
      if (localMatch) {
        setResult(localMatch);
        setHasSearched(true);
        return;
      }

      const resp = await fetch(
        `/api/academy/certificates/verify/${encodeURIComponent(query)}`,
        { cache: "no-store" }
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data?.found && data?.certificate) {
          setResult(mapMintedAcademyCertToRecord(data.certificate));
          setHasSearched(true);
          return;
        }
      }
      setResult(null);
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

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#212E61]">
      {/* Public Header Navigation */}
      <header className="bg-[#212E61] text-white border-b border-[#CEA663]/30 sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#CEA663] to-[#86602B] flex items-center justify-center text-[#212E61] shadow-md font-extrabold text-xl">
              V
            </div>
            <div>
              <div className="text-lg font-black tracking-tight text-white group-hover:text-[#CEA663] transition-colors">
                Visiting Angels
              </div>
              <div className="text-[10px] font-bold text-[#CEA663] uppercase tracking-wider">
                Caregivers Solutions · Nigeria
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Return to Home
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#CEA663]/15 text-[#86602B] text-xs font-bold border border-[#CEA663]/30">
            <Award className="w-4 h-4" /> Official VACS Credential Registry
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#212E61] tracking-tight">
            Public Certificate Verification Portal
          </h1>
          <p className="text-sm text-[#475569] max-w-xl mx-auto leading-relaxed">
            External clients, preferred hospitals, and regulatory authorities can instantly verify official Visiting Angels Caregivers Solutions (VACS) staff rank certificates and awards.
          </p>
        </div>

        {/* Search Input Box */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200">
          <form onSubmit={handleSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Enter Certificate Reference Number or SHA-256 Hash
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
                <button
                  type="submit"
                  className="px-8 py-3 bg-[#212E61] hover:bg-[#19234b] text-white font-bold rounded-xl shadow transition text-sm flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-[#CEA663]" />{" "}
                  {searching ? "Checking..." : "Verify Credential"}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
              <span>
                Sample IDs:{" "}
                <code className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800">
                  VACS-PCA-2026-A104F1
                </code>{" "}
                or{" "}
                <code className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800">
                  VACS-CERT-2026-HCA-1001
                </code>
              </span>
              <span className="text-emerald-700 font-medium">Secure SSL Verified Registry</span>
            </div>
          </form>
        </div>

        {/* Verification Result Section */}
        {hasSearched && (
          <div className="space-y-6 animate-in fade-in zoom-in duration-200">
            {result ? (
              <RichVacsCertificate
                certificate={result}
                showWorkflowStamps={true}
                allowTemplateToggle={true}
              />
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-red-200 p-8 text-center space-y-3">
                <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Certificate Not Found</h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  No matching VACS credential was found in the official registry for <span className="font-mono font-bold text-slate-900">"{inputVal}"</span>. Please verify the reference number or contact VACS Owerri Branch HQ.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}
