import React, { useState } from "react";
import {
  Award,
  ShieldCheck,
  Search,
  PlusCircle,
  Printer,
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  RefreshCw,
  Building2,
  UserCheck,
  Lock,
} from "lucide-react";
import {
  VacsCertificateRecord,
  CertificateRank,
  VACS_CERTIFICATE_RANKS,
  getStoredCertificates,
  issueNewCertificate,
  revokeCertificate,
  verifyCertificateReference,
} from "../../lib/certificateEngine";

export const CertificateGeneratorModule: React.FC = () => {
  const [certificates, setCertificates] = useState<VacsCertificateRecord[]>(getStoredCertificates());
  const [selectedRankFilter, setSelectedRankFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewCert, setPreviewCert] = useState<VacsCertificateRecord | null>(null);
  const [isIssuingOpen, setIsIssuingOpen] = useState<boolean>(false);

  // New certificate form state
  const [newStaffId, setNewStaffId] = useState<string>("STF-NEW-99");
  const [newStaffName, setNewStaffName] = useState<string>("Amina Bello");
  const [newRank, setNewRank] = useState<CertificateRank>("HCA");
  const [newBranch, setNewBranch] = useState<string>("Owerri Branch HQ, Imo State");
  const [newRnName, setNewRnName] = useState<string>("RN Chinyere Okoro, B.NSc");
  const [newMgmtName, setNewMgmtName] = useState<string>("State Coordinator VACS");

  // Public verification test state in admin view
  const [verifyInput, setVerifyInput] = useState<string>("");
  const [verificationResult, setVerificationResult] = useState<VacsCertificateRecord | null>(null);
  const [verifySearched, setVerifySearched] = useState<boolean>(false);

  const filteredCerts = certificates.filter((c) => {
    const matchesRank = selectedRankFilter === "ALL" || c.rank === selectedRankFilter;
    const matchesQuery =
      c.staffName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.staffId.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesRank && matchesQuery;
  });

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    const issued = issueNewCertificate({
      staffId: newStaffId,
      staffName: newStaffName,
      rank: newRank,
      issuingBranch: newBranch,
      supervisingRnName: newRnName,
      managementRepName: newMgmtName,
    });
    setCertificates(getStoredCertificates());
    setPreviewCert(issued);
    setIsIssuingOpen(false);
  };

  const handleRevoke = (certId: string) => {
    if (window.confirm("Are you sure you want to revoke this VACS certificate? This action will record revocation.")) {
      const updated = revokeCertificate(certId);
      setCertificates(updated);
      if (previewCert?.id === certId) {
        setPreviewCert(null);
      }
    }
  };

  const handlePublicVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyCertificateReference(verifyInput);
    setVerificationResult(res);
    setVerifySearched(true);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-[#212E61] text-white p-6 rounded-2xl shadow-sm border border-[#CEA663]/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#CEA663]/20 text-[#CEA663] text-xs font-semibold mb-2">
            <Award className="w-4 h-4" /> VACS Master Certificate Specification
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Staff Certification & Awards CMS</h1>
          <p className="text-slate-300 text-sm max-w-2xl mt-1">
            Manage official Visiting Angels Caregivers Solutions credentials across HCA, PCA, SCA I, and SCA II ranks with strict supervision rules and dual institutional signatures.
          </p>
        </div>
        <button
          onClick={() => setIsIssuingOpen(true)}
          className="bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold px-5 py-2.5 rounded-xl shadow transition flex items-center gap-2 text-sm shrink-0"
        >
          <PlusCircle className="w-4 h-4" /> Issue New Certificate
        </button>
      </div>

      {/* Quick Stats & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Total Issued Ranks</div>
          <div className="text-2xl font-bold text-[#212E61] mt-1">{certificates.length}</div>
          <div className="text-xs text-emerald-600 mt-1 flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> Active in VACS Registry
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">HCA & PCA Ranks</div>
          <div className="text-2xl font-bold text-blue-900 mt-1">
            {certificates.filter((c) => c.rank === "HCA" || c.rank === "PCA").length}
          </div>
          <div className="text-xs text-slate-500 mt-1">VACS supervision only</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">SCA I & II Ranks</div>
          <div className="text-2xl font-bold text-amber-800 mt-1">
            {certificates.filter((c) => c.rank === "SCA_I" || c.rank === "SCA_II").length}
          </div>
          <div className="text-xs text-slate-500 mt-1">External practice & State awards</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Public Verification Portal</div>
          <div className="text-xs font-bold text-[#0F4C5C] mt-1">Active Hash Check</div>
          <div className="text-xs text-slate-500 mt-1">Instant QR & ID lookup</div>
        </div>
      </div>

      {/* Search and Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between gap-4 items-center">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by staff name or certificate ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]"
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          {["ALL", "HCA", "PCA", "SCA_I", "SCA_II"].map((rankKey) => (
            <button
              key={rankKey}
              onClick={() => setSelectedRankFilter(rankKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                selectedRankFilter === rankKey
                  ? "bg-[#212E61] text-white shadow"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {rankKey === "ALL" ? "All Ranks" : VACS_CERTIFICATE_RANKS[rankKey as CertificateRank]?.fullName || rankKey}
            </button>
          ))}
        </div>
      </div>

      {/* Certificate Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="p-4">Certificate ID & Rank</th>
                <th className="p-4">Staff Member</th>
                <th className="p-4">Attestation & Status</th>
                <th className="p-4">Signatures (RN + Management)</th>
                <th className="p-4">Validity</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredCerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No certificates found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredCerts.map((cert) => {
                  const rankInfo = VACS_CERTIFICATE_RANKS[cert.rank];
                  return (
                    <tr key={cert.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-4">
                        <div className="font-bold text-[#212E61] font-mono text-xs">{cert.id}</div>
                        <span
                          className={`inline-block mt-1 px-2.5 py-0.5 rounded text-[11px] font-semibold ${
                            rankInfo?.badgeColor || "bg-slate-800 text-white"
                          }`}
                        >
                          {cert.rankFullName}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-900">{cert.staffName}</div>
                        <div className="text-xs text-slate-500 font-mono">ID: {cert.staffId}</div>
                      </td>
                      <td className="p-4 max-w-xs">
                        <p className="text-xs text-slate-600 line-clamp-2">{cert.attestationText}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              cert.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800"
                                : cert.status === "REVOKED"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {cert.status}
                          </span>
                          <span className="text-[11px] text-slate-500">{cert.certificationStatus}</span>
                        </div>
                      </td>
                      <td className="p-4 text-xs text-slate-700">
                        <div className="font-medium text-[#0F4C5C]">{cert.supervisingRnName}</div>
                        <div className="text-slate-500 mt-0.5">{cert.managementRepName}</div>
                      </td>
                      <td className="p-4 text-xs">
                        <div className="text-slate-800 font-medium">Issued: {cert.issueDate}</div>
                        <div className="text-slate-500">Expires: {cert.expiryDate}</div>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setPreviewCert(cert)}
                            title="Preview Certificate"
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {cert.status === "ACTIVE" && (
                            <button
                              onClick={() => handleRevoke(cert.id)}
                              title="Revoke Certificate"
                              className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Public Verification Simulator Section */}
      <div className="bg-gradient-to-br from-slate-900 to-[#0F4C5C] text-white p-6 rounded-2xl shadow-sm border border-slate-700">
        <div className="max-w-xl">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#CEA663]" /> VACS Public Certificate Verification Portal
          </h2>
          <p className="text-slate-300 text-xs mt-1">
            Test certificate validation as external clients, hospitals, or regulatory bodies. Enter any Certificate Reference Number or SHA-256 Hash.
          </p>
          <form onSubmit={handlePublicVerify} className="mt-4 flex gap-2">
            <input
              type="text"
              placeholder="e.g. VACS-CERT-2026-HCA-1001"
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              className="flex-1 px-4 py-2 bg-white/10 border border-white/20 rounded-xl text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#CEA663]"
            />
            <button
              type="submit"
              className="bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold px-5 py-2 rounded-xl text-sm transition"
            >
              Verify
            </button>
          </form>

          {verifySearched && (
            <div className="mt-4 p-4 rounded-xl bg-white/10 border border-white/20 text-sm">
              {verificationResult ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-5 h-5" /> Valid VACS Official Credential
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-200 mt-2">
                    <div>
                      <span className="text-slate-400">Staff Holder:</span> {verificationResult.staffName}
                    </div>
                    <div>
                      <span className="text-slate-400">Official Rank:</span> {verificationResult.rankFullName}
                    </div>
                    <div>
                      <span className="text-slate-400">Issuing Branch:</span> {verificationResult.issuingBranch}
                    </div>
                    <div>
                      <span className="text-slate-400">Validity Status:</span>{" "}
                      <span className="text-emerald-300 font-bold">{verificationResult.status}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 italic mt-2 border-t border-white/10 pt-2">
                    {verificationResult.restrictionText}
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-red-400 font-medium">
                  <AlertTriangle className="w-5 h-5" /> No matching certificate found for "{verifyInput}". Please check the reference number.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Issue Certificate Modal */}
      {isIssuingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-slate-200 animate-in fade-in zoom-in duration-200">
            <h2 className="text-xl font-bold text-[#212E61] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#CEA663]" /> Issue New VACS Certificate
            </h2>
            <p className="text-slate-500 text-xs mt-1">
              Select staff member and approved rank according to the VACS Master Certificate Specification.
            </p>

            <form onSubmit={handleIssue} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Staff Full Name</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Staff ID</label>
                  <input
                    type="text"
                    required
                    value={newStaffId}
                    onChange={(e) => setNewStaffId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Certification Rank</label>
                  <select
                    value={newRank}
                    onChange={(e) => setNewRank(e.target.value as CertificateRank)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none font-semibold text-[#212E61]"
                  >
                    <option value="HCA">HCA - Home Care Assistant</option>
                    <option value="PCA">PCA - Personal Care Assistant</option>
                    <option value="SCA_I">SCA I - Senior Care Assistant I</option>
                    <option value="SCA_II">SCA II - Senior Care Assistant II (State Award)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issuing Branch</label>
                <input
                  type="text"
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Supervising RN Signee</label>
                  <input
                    type="text"
                    value={newRnName}
                    onChange={(e) => setNewRnName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Management Rep Signee</label>
                  <input
                    type="text"
                    value={newMgmtName}
                    onChange={(e) => setNewMgmtName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600">
                <span className="font-semibold text-[#212E61]">Notice:</span> Issuing this certificate generates a secure SHA-256 verification hash and applies official dual sign-off blocks.
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsIssuingOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#212E61] hover:bg-[#19234b] text-white rounded-lg text-sm font-bold shadow transition"
                >
                  Issue Official Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Certificate Preview Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 overflow-y-auto">
          <div className="relative bg-[#F7F8FA] rounded-2xl shadow-2xl max-w-4xl w-full p-8 border-4 border-[#CEA663] text-[#212E61] my-8">
            {/* Top Close / Print bar */}
            <div className="flex justify-between items-center pb-4 mb-6 border-b border-slate-300 print:hidden">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#CEA663]" />
                <span className="font-bold text-sm">VACS Official Certificate Preview</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handlePrint}
                  className="px-4 py-2 bg-[#212E61] text-white rounded-lg font-semibold text-xs flex items-center gap-2 hover:bg-[#19234b] transition shadow"
                >
                  <Printer className="w-4 h-4" /> Print / Save PDF
                </button>
                <button
                  onClick={() => setPreviewCert(null)}
                  className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Certificate Content */}
            <div className="bg-white p-8 md:p-12 rounded-xl border-2 border-slate-300 shadow-inner relative overflow-hidden">
              {/* Decorative background watermark seal */}
              <div className="absolute right-10 bottom-10 opacity-5 pointer-events-none">
                <Award className="w-96 h-96 text-[#212E61]" />
              </div>

              {/* Header */}
              <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#212E61] text-[#CEA663] mb-2 shadow">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <div className="text-xs uppercase tracking-widest text-slate-500 font-bold">
                  Visiting Angels Caregivers Solutions (visitingangels.com.ng)
                </div>
                <h2 className="text-3xl md:text-4xl font-extrabold text-[#212E61] tracking-wide">
                  CERTIFICATE OF PROFESSIONAL RANK
                </h2>
                <div className="text-sm font-bold text-[#86602B] uppercase tracking-wider">
                  {previewCert.rankFullName} ({previewCert.rank})
                </div>
              </div>

              {/* Body */}
              <div className="my-10 text-center space-y-6">
                <p className="text-sm text-slate-600">This is to officially certify that</p>
                <div className="text-3xl md:text-4xl font-serif font-bold text-[#212E61] border-b-2 border-[#CEA663] inline-block pb-1 px-8">
                  {previewCert.staffName}
                </div>
                <div className="text-xs font-mono text-slate-500">Staff ID: {previewCert.staffId}</div>

                <div className="max-w-2xl mx-auto bg-[#F7F8FA] p-6 rounded-xl border border-slate-200 text-slate-700 text-sm leading-relaxed shadow-sm">
                  <p className="font-medium">{previewCert.attestationText}</p>
                </div>

                <div className="max-w-xl mx-auto p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  {previewCert.restrictionText}
                </div>
              </div>

              {/* Details & Metadata */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 border-t border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block">Certificate ID</span>
                  <span className="font-mono font-bold text-[#212E61]">{previewCert.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Issuing Branch</span>
                  <span className="font-medium text-slate-800">{previewCert.issuingBranch}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Issue Date</span>
                  <span className="font-medium text-slate-800">{previewCert.issueDate}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Expiry Date</span>
                  <span className="font-medium text-slate-800">{previewCert.expiryDate}</span>
                </div>
              </div>

              {/* Dual Signatures */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-12 mt-12 pt-8 border-t-2 border-slate-200 items-end">
                <div className="text-center md:text-left">
                  <div className="font-serif italic font-bold text-lg text-[#212E61] pb-1 border-b border-slate-400 inline-block min-w-[200px]">
                    {previewCert.supervisingRnName}
                  </div>
                  <div className="text-xs font-bold text-slate-700 mt-1">Supervising Registered Nurse (RN)</div>
                  <div className="text-[11px] text-slate-500">Clinical Oversight & Training Signee</div>
                </div>

                <div className="text-center md:text-right">
                  <div className="font-serif italic font-bold text-lg text-[#212E61] pb-1 border-b border-slate-400 inline-block min-w-[200px]">
                    {previewCert.managementRepName}
                  </div>
                  <div className="text-xs font-bold text-slate-700 mt-1">Authorized VACS Management Representative</div>
                  <div className="text-[11px] text-slate-500">Executive Credential Authority</div>
                </div>
              </div>

              {/* Footer Hash & Verification Seal */}
              <div className="mt-8 pt-4 border-t border-slate-200 flex flex-col md:flex-row justify-between items-center text-[10px] text-slate-500 font-mono">
                <div>Hash Verification: {previewCert.certificateHash}</div>
                <div>Official VACS Secure Registry (visitingangels.com.ng)</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
