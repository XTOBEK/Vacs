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
  Lock,
  Unlock,
  UserCheck,
  Building2,
  GraduationCap,
} from "lucide-react";
import {
  CaregiverCertificateRecord,
  CertificateRank,
  VACS_CERTIFICATE_RANKS,
  getStoredCertificates,
  issueNewCertificate,
  revokeCertificate,
  signRnApproval,
  signCoordinatorOrAdminApproval,
  grantSuperAdminDownloadApproval,
  verifyCertificateReference,
} from "../../lib/certificateEngine";
import { RichVacsCertificate } from "./RichVacsCertificate";

interface CertificateGeneratorModuleProps {
  viewerRole?: "SUPERADMIN" | "COORDINATOR" | "RN";
  currentUserName?: string;
}

export const CertificateGeneratorModule: React.FC<CertificateGeneratorModuleProps> = ({
  viewerRole = "SUPERADMIN",
  currentUserName = "Authorized Administrator",
}) => {
  const [certificates, setCertificates] = useState<CaregiverCertificateRecord[]>(getStoredCertificates());
  const [selectedRankFilter, setSelectedRankFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [previewCert, setPreviewCert] = useState<CaregiverCertificateRecord | null>(null);
  const [isIssuingOpen, setIsIssuingOpen] = useState<boolean>(false);

  // New certificate form state
  const [newStaffId, setNewStaffId] = useState<string>("STF-NEW-99");
  const [newStaffName, setNewStaffName] = useState<string>("Amina Bello");
  const [newRank, setNewRank] = useState<CertificateRank>("HCA");
  const [newBranch, setNewBranch] = useState<string>("Owerri Branch HQ, Imo State");
  const [newAcademyDone, setNewAcademyDone] = useState<boolean>(true);

  // Sign modal state
  const [signingCert, setSigningCert] = useState<CaregiverCertificateRecord | null>(null);
  const [signNote, setSignNote] = useState<string>("");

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
      academyCompleted: newAcademyDone,
    });
    setCertificates(getStoredCertificates());
    setPreviewCert(issued);
    setIsIssuingOpen(false);
  };

  const handleRnSign = (certId: string) => {
    const updated = signRnApproval(certId, currentUserName, signNote);
    setCertificates(updated);
    setSigningCert(null);
    setSignNote("");
    if (previewCert?.id === certId) {
      setPreviewCert(updated.find((c) => c.id === certId) || null);
    }
  };

  const handleCoordSign = (certId: string) => {
    const role = viewerRole === "SUPERADMIN" ? "SUPERADMIN" : "COORDINATOR";
    const updated = signCoordinatorOrAdminApproval(certId, role, currentUserName, signNote);
    setCertificates(updated);
    setSigningCert(null);
    setSignNote("");
    if (previewCert?.id === certId) {
      setPreviewCert(updated.find((c) => c.id === certId) || null);
    }
  };

  const handleSuperAdminRelease = (certId: string) => {
    if (window.confirm("Grant Final Super Admin Approval to release this certificate for caregiver download?")) {
      const updated = grantSuperAdminDownloadApproval(certId, currentUserName);
      setCertificates(updated);
      if (previewCert?.id === certId) {
        setPreviewCert(updated.find((c) => c.id === certId) || null);
      }
    }
  };

  const handleRevoke = (certId: string) => {
    if (window.confirm("Are you sure you want to revoke this VACS certificate?")) {
      const updated = revokeCertificate(certId);
      setCertificates(updated);
      if (previewCert?.id === certId) {
        setPreviewCert(null);
      }
    }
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
            <Award className="w-4 h-4" /> VACS Field Clearance & Certificate Workflow
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Staff Certificates & Field Clearance CMS</h1>
          <p className="text-slate-300 text-sm max-w-2xl mt-1">
            Manage Academy completion, RN quality sign-off, Coordinator / Admin approval, and Super Admin download release for caregiver field operations.
          </p>
        </div>
        {viewerRole === "SUPERADMIN" && (
          <button
            onClick={() => setIsIssuingOpen(true)}
            className="bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold px-5 py-2.5 rounded-xl shadow transition flex items-center gap-2 text-sm shrink-0"
          >
            <PlusCircle className="w-4 h-4" /> Issue New Certificate
          </button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Total Certificates</div>
          <div className="text-2xl font-bold text-[#212E61] mt-1">{certificates.length}</div>
          <div className="text-xs text-slate-500 mt-1">All Ranks (PCA, HCA, SCA I/II)</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Field Operations Cleared</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {certificates.filter((c) => c.fieldCleared).length}
          </div>
          <div className="text-xs text-emerald-600 mt-1 font-medium">RN & Coordinator Approved</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Pending Approvals</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            {certificates.filter((c) => !c.fieldCleared).length}
          </div>
          <div className="text-xs text-amber-600 mt-1 font-medium">Awaiting Sign-Off</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-slate-500 text-xs font-medium">Super Admin Download Unlocked</div>
          <div className="text-2xl font-bold text-[#0F4C5C] mt-1">
            {certificates.filter((c) => c.canDownload).length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Ready for Caregiver Download</div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between gap-4 items-center">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search staff name or certificate ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]"
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          {["ALL", "PCA", "HCA", "SCA_I", "SCA_II"].map((rankKey) => (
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

      {/* Certificate Workflow Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="p-4">Certificate ID & Rank</th>
                <th className="p-4">Caregiver Staff</th>
                <th className="p-4">Step 1: Academy</th>
                <th className="p-4">Step 2: Field Clearance (RN + Coord)</th>
                <th className="p-4">Step 3: Super Admin Download</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredCerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No certificate records found.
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
                      <td className="p-4">
                        {cert.academyCompleted ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Pending Modules
                          </div>
                        )}
                        {cert.academyCompletedAtWAT && (
                          <div className="text-[10px] text-slate-500 mt-1">{cert.academyCompletedAtWAT}</div>
                        )}
                      </td>
                      <td className="p-4 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`w-2 h-2 rounded-full ${cert.rnApproved ? "bg-emerald-500" : "bg-amber-400"}`} />
                          <span className="font-medium">RN Sign-Off:</span>
                          <span className={cert.rnApproved ? "text-emerald-700 font-bold" : "text-amber-700"}>
                            {cert.rnApproved ? cert.rnApprovedBy || "Approved" : "Awaiting RN"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`w-2 h-2 rounded-full ${cert.coordinatorOrAdminApproved ? "bg-emerald-500" : "bg-amber-400"}`} />
                          <span className="font-medium">Coord/Admin:</span>
                          <span className={cert.coordinatorOrAdminApproved ? "text-emerald-700 font-bold" : "text-amber-700"}>
                            {cert.coordinatorOrAdminApproved ? cert.approvedByName || "Approved" : "Awaiting Sign-Off"}
                          </span>
                        </div>
                        {cert.fieldCleared ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            FIELD CLEARED FOR DISPATCH
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            AWAITING DUAL FIELD APPROVAL
                          </span>
                        )}
                      </td>
                      <td className="p-4 space-y-1.5">
                        {cert.superAdminApproved ? (
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-bold">
                            <Unlock className="w-3.5 h-3.5" /> Download Unlocked
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 text-xs font-semibold">
                            <Lock className="w-3.5 h-3.5" /> Download Locked
                          </div>
                        )}
                        <div className="text-[10px] text-slate-500">
                          {cert.superAdminApproved ? "Approved by Super Admin" : "Awaiting Super Admin Release"}
                        </div>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            onClick={() => setPreviewCert(cert)}
                            title="Preview Certificate"
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Role Specific Approval Actions */}
                          {viewerRole === "RN" && !cert.rnApproved && (
                            <button
                              onClick={() => setSigningCert(cert)}
                              className="px-3 py-1.5 bg-[#0F4C5C] hover:bg-[#0c3c48] text-white text-xs font-bold rounded-lg transition shadow"
                            >
                              RN Sign-Off
                            </button>
                          )}

                          {(viewerRole === "COORDINATOR" || viewerRole === "SUPERADMIN") && !cert.coordinatorOrAdminApproved && (
                            <button
                              onClick={() => setSigningCert(cert)}
                              className="px-3 py-1.5 bg-[#212E61] hover:bg-[#19234b] text-white text-xs font-bold rounded-lg transition shadow"
                            >
                              Coord Sign-Off
                            </button>
                          )}

                          {viewerRole === "SUPERADMIN" && cert.fieldCleared && !cert.superAdminApproved && (
                            <button
                              onClick={() => handleSuperAdminRelease(cert.id)}
                              className="px-3 py-1.5 bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] text-xs font-extrabold rounded-lg transition shadow"
                            >
                              Release Download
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

      {/* Sign Modal */}
      {signingCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-[#212E61] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#CEA663]" /> Sign Field Clearance Approval
            </h2>
            <p className="text-xs text-slate-600">
              Granting approval for <span className="font-bold text-slate-900">{signingCert.staffName}</span> ({signingCert.rankFullName}).
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Approval Note / Quality &amp; Safety Comments</label>
              <textarea
                rows={3}
                placeholder="Enter verification details or care quality clearance notes..."
                value={signNote}
                onChange={(e) => setSignNote(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSigningCert(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              {viewerRole === "RN" ? (
                <button
                  onClick={() => handleRnSign(signingCert.id)}
                  className="px-4 py-2 bg-[#0F4C5C] text-white rounded-lg text-xs font-bold shadow"
                >
                  Confirm RN Approval
                </button>
              ) : (
                <button
                  onClick={() => handleCoordSign(signingCert.id)}
                  className="px-4 py-2 bg-[#212E61] text-white rounded-lg text-xs font-bold shadow"
                >
                  Confirm Coordinator Approval
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Issue Modal */}
      {isIssuingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-slate-200 space-y-4">
            <h2 className="text-xl font-bold text-[#212E61] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#CEA663]" /> Issue New Certificate 1 (Field Clearance)
            </h2>
            <form onSubmit={handleIssue} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Caregiver Full Name</label>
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
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rank</label>
                  <select
                    value={newRank}
                    onChange={(e) => setNewRank(e.target.value as CertificateRank)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-[#212E61]"
                  >
                    <option value="PCA">PCA - Personal Care Assistant</option>
                    <option value="HCA">HCA - Home Care Assistant</option>
                    <option value="SCA_I">SCA I - Senior Care Assistant I</option>
                    <option value="SCA_II">SCA II - Senior Care Assistant II</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="acadCheck"
                  checked={newAcademyDone}
                  onChange={(e) => setNewAcademyDone(e.target.checked)}
                  className="w-4 h-4 text-[#212E61] rounded"
                />
                <label htmlFor="acadCheck" className="text-xs font-medium text-slate-700">
                  Mark Academy Courses as Completed (Step 1)
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsIssuingOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#212E61] text-white rounded-lg text-xs font-bold shadow"
                >
                  Issue Certificate Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Certificate Preview Modal using RichVacsCertificate */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/80 backdrop-blur-md p-2.5 sm:p-4 overflow-y-auto">
          <div className="max-w-5xl w-full my-2 sm:my-8">
            <RichVacsCertificate
              certificate={previewCert}
              showWorkflowStamps={true}
              onClose={() => setPreviewCert(null)}
              allowTemplateToggle={true}
            />
          </div>
        </div>
      )}
    </div>
  );
};
