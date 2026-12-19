import React, { useEffect, useState } from "react";
import {
  Award,
  ShieldCheck,
  Search,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  Lock,
  Unlock,
  GraduationCap,
  ShieldOff,
  ClipboardCheck,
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
  mapMintedAcademyCertToRecord,
} from "../../lib/certificateEngine";
import {
  DEFAULT_PROGRAMME_POLICIES,
  type CertificateEligibilityEvaluation,
  type ProgrammeCode,
} from "../../lib/academyFramework";
import {
  fetchCertificateEligibility,
  revokeAcademyCertificate,
} from "../../lib/academyClientStore";
import { RichVacsCertificate } from "./RichVacsCertificate";
import { auth } from "../../lib/firebase";

interface CertificateGeneratorModuleProps {
  viewerRole?: "SUPERADMIN" | "COORDINATOR" | "RN" | "HM";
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

  const [newStaffId, setNewStaffId] = useState<string>("STF-NEW-99");
  const [newStaffName, setNewStaffName] = useState<string>("Amina Bello");
  const [newRank, setNewRank] = useState<CertificateRank>("HCA");
  const [newBranch, setNewBranch] = useState<string>("Owerri Branch HQ, Imo State");
  const [newAcademyDone, setNewAcademyDone] = useState<boolean>(true);

  const [signingCert, setSigningCert] = useState<CaregiverCertificateRecord | null>(null);
  const [signNote, setSignNote] = useState<string>("");

  const [academyCerts, setAcademyCerts] = useState<any[]>([]);
  const [academyLoading, setAcademyLoading] = useState<boolean>(false);
  const [academyStatusMsg, setAcademyStatusMsg] = useState<string | null>(null);

  // Eligibility checker modal
  const [eligibilityModal, setEligibilityModal] = useState<{
    learnerName: string;
    userId: string;
    rank: ProgrammeCode;
    evaluation: CertificateEligibilityEvaluation | null;
    loading: boolean;
  } | null>(null);

  // Revocation modal
  const [revokeTarget, setRevokeTarget] = useState<{
    source: "LOCAL" | "ACADEMY";
    certId: string;
    holderName: string;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState<string>("");
  const [revoking, setRevoking] = useState<boolean>(false);

  const loadAcademyCertificates = async () => {
    setAcademyLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/academy/certificates/all", {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "x-vacs-role": viewerRole,
        },
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setAcademyCerts(Array.isArray(data.certificates) ? data.certificates : []);
      }
    } catch {
      // non-blocking
    } finally {
      setAcademyLoading(false);
    }
  };

  useEffect(() => {
    loadAcademyCertificates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewerRole]);

  const handleOpenEligibilityCheck = async (
    userId: string,
    learnerName: string,
    rank: ProgrammeCode
  ) => {
    setEligibilityModal({
      learnerName,
      userId,
      rank,
      evaluation: null,
      loading: true,
    });
    const res = await fetchCertificateEligibility(userId);
    const evalItem = res.ok && res.data?.evaluations ? res.data.evaluations[rank] || null : null;
    setEligibilityModal({
      learnerName,
      userId,
      rank,
      evaluation: evalItem,
      loading: false,
    });
  };

  const handleApproveAcademyDownload = async (cert: any) => {
    setAcademyStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setAcademyStatusMsg("Please sign in as Super Admin to approve certificate download release.");
        return;
      }
      const res = await fetch("/api/academy/certificates/approve-download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          certId: cert.certId,
          approverName: currentUserName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAcademyStatusMsg(data?.error || "Could not unlock certificate download.");
        return;
      }
      setAcademyStatusMsg(`Download unlocked for ${cert.learnerName} (${cert.certId}).`);
      await loadAcademyCertificates();
    } catch {
      setAcademyStatusMsg("Network error while approving certificate download.");
    }
  };

  const handleRecommendAcademyDownload = async (cert: any) => {
    setAcademyStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/academy/certificates/recommend", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": viewerRole,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          certId: cert.certId,
          recommendedBy: currentUserName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAcademyStatusMsg(data?.error || "Could not recommend certificate for approval.");
        return;
      }
      setAcademyStatusMsg(`Recommended ${cert.learnerName} (${cert.certId}) to Super Admin for release.`);
      await loadAcademyCertificates();
    } catch {
      setAcademyStatusMsg("Network error while recommending certificate.");
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    const cleanReason = revokeReason.trim() || "Revoked pending compliance audit";
    setRevoking(true);
    try {
      if (revokeTarget.source === "ACADEMY") {
        const res = await revokeAcademyCertificate(revokeTarget.certId, cleanReason);
        if (!res.ok) {
          setAcademyStatusMsg((res.data as any)?.error || "Could not revoke certificate.");
        } else {
          setAcademyStatusMsg(`Revoked certificate ${revokeTarget.certId} (${revokeTarget.holderName}).`);
          await loadAcademyCertificates();
        }
      } else {
        const updated = revokeCertificate(revokeTarget.certId, currentUserName, cleanReason);
        setCertificates(updated);
        if (previewCert?.id === revokeTarget.certId) {
          setPreviewCert(updated.find((c) => c.id === revokeTarget.certId) || null);
        }
        setAcademyStatusMsg(`Revoked certificate ${revokeTarget.certId}.`);
      }
      setRevokeTarget(null);
      setRevokeReason("");
    } finally {
      setRevoking(false);
    }
  };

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

  const handleSuperAdminRelease = async (certId: string) => {
    const updated = grantSuperAdminDownloadApproval(certId, currentUserName);
    setCertificates(updated);
    const released = updated.find((c) => c.id === certId) || null;
    if (previewCert?.id === certId) {
      setPreviewCert(released);
    }
    if (released) {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        fetch("/api/academy/certificates/notify-approval", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            certId: released.id,
            staffId: released.staffId,
            staffName: released.staffName,
            rank: released.rank,
            issuingBranch: released.issuingBranch,
          }),
        }).catch(() => {});
      }
      setAcademyStatusMsg(`Certificate ${released.id} approved for download.`);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-[#212E61] text-white p-6 rounded-2xl border border-[#CEA663]/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-xs font-semibold text-[#CEA663] mb-1">
            VACS Certificate Control &amp; Eligibility Registry
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Certificate Management &amp; Field Clearance
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl mt-1">
            Certificates require training completion, passed assessment, attendance, verified VACS field service, RN sign-off, and authorized release before download unlocks.
          </p>
        </div>
        {viewerRole === "SUPERADMIN" && (
          <button
            type="button"
            onClick={() => setIsIssuingOpen(true)}
            className="bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold px-5 py-2.5 rounded-xl transition flex items-center gap-2 text-sm shrink-0 whitespace-nowrap cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" /> Create Certificate Record
          </button>
        )}
      </div>

      {/* Rank Rules Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 tabular-nums">
        {(["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).map((code) => {
          const rule = DEFAULT_PROGRAMME_POLICIES[code];
          const count = certificates.filter((c) => c.rank === code).length;
          return (
            <div key={code} className="bg-white p-4 rounded-xl border border-[#E6EAF0] space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#212E61]">{rule.shortName} · {rule.name}</span>
                <span className="font-mono font-bold text-[#86602B]">{count}</span>
              </div>
              <p className="text-xs text-[#475569]">{rule.scopeLabel}</p>
              <p className="text-[11px] text-[#667085]">
                {rule.minAssessmentScorePct}% exam · {rule.minAttendancePct}% attendance · {rule.minFieldHours} field hrs
              </p>
            </div>
          );
        })}
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-xl border border-[#E6EAF0] flex flex-col md:flex-row justify-between gap-4 items-center">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search name or certificate ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#212E61]"
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {["ALL", "PCA", "HCA", "SCA_I", "SCA_II"].map((rankKey) => (
            <button
              key={rankKey}
              type="button"
              onClick={() => setSelectedRankFilter(rankKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                selectedRankFilter === rankKey
                  ? "bg-[#212E61] text-white"
                  : "bg-[#F7F8FA] text-[#263044] border border-[#E6EAF0] hover:bg-slate-100"
              }`}
            >
              {rankKey === "ALL" ? "All Ranks" : VACS_CERTIFICATE_RANKS[rankKey as CertificateRank]?.shortLabel || rankKey}
            </button>
          ))}
        </div>
      </div>

      {/* Academy Graduate Certificates (HM Review + Super Admin Final Release) */}
      <div className="bg-white rounded-xl border border-[#E6EAF0] overflow-hidden">
        <div className="px-5 py-4 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-[#212E61]" />
            <div>
              <h2 className="text-sm font-bold text-[#212E61]">
                Academy Eligibility &amp; Certificate Release Queue
              </h2>
              <p className="text-xs text-[#667085]">
                Online lesson completion alone never unlocks a certificate. Verify field service, RN sign-off, and executive approval below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadAcademyCertificates}
            className="px-3 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-slate-50 text-xs font-bold text-[#212E61] cursor-pointer whitespace-nowrap"
          >
            {academyLoading ? "Refreshing..." : "Refresh List"}
          </button>
        </div>

        {academyStatusMsg && (
          <div className="px-5 py-2.5 bg-[#ECFDF5] border-b border-[#A7F3D0] text-xs font-semibold text-[#065F46]">
            {academyStatusMsg}
          </div>
        )}

        {academyCerts.length === 0 ? (
          <div className="p-6 text-xs text-[#667085] text-center">
            No Academy certificate records in the review queue yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                  <th className="p-3.5">Learner &amp; Certificate ID</th>
                  <th className="p-3.5">Programme Scope</th>
                  <th className="p-3.5">Exam Score</th>
                  <th className="p-3.5">Release Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {academyCerts.map((ac) => {
                  const approved = Boolean(ac.superAdminApproved);
                  const revoked = Boolean(ac.revoked);
                  const rankCode = (ac.tierCode || "PCA") as ProgrammeCode;
                  const rule = DEFAULT_PROGRAMME_POLICIES[rankCode];
                  return (
                    <tr key={ac.certId} className="hover:bg-[#F7F8FA]/60">
                      <td className="p-3.5">
                        <div className="font-bold text-[#212E61]">{ac.learnerName}</div>
                        <div className="font-mono text-[11px] text-[#667085]">{ac.certId}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-[#263044]">{ac.title || rule?.name || rankCode}</div>
                        <div className="text-[11px] text-[#667085]">
                          {rule?.scopeLabel || "VACS supervision"}
                          {" · "}
                          {ac.userType === "PUBLIC" ? "Student Track" : "Staff Track"}
                        </div>
                      </td>
                      <td className="p-3.5 font-mono font-bold text-[#065F46]">
                        {ac.scorePct}%
                      </td>
                      <td className="p-3.5">
                        {revoked ? (
                          <span className="inline-flex items-center gap-1 text-[#B42318] font-bold">
                            <XCircle className="w-3.5 h-3.5" /> Revoked
                          </span>
                        ) : approved ? (
                          <span className="inline-flex items-center gap-1 text-[#065F46] font-bold">
                            <Unlock className="w-3.5 h-3.5" /> Approved for Download
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#92400E] font-bold">
                            <Lock className="w-3.5 h-3.5" /> Locked (Pending Release)
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => handleOpenEligibilityCheck(ac.userId, ac.learnerName, rankCode)}
                            className="px-2.5 py-1.5 border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-[#212E61] font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" /> Check Eligibility
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewCert(mapMintedAcademyCertToRecord(ac))}
                            className="p-2 bg-[#F7F8FA] hover:bg-slate-200 text-[#212E61] rounded-lg cursor-pointer"
                            title="Preview Certificate"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {viewerRole === "HM" && !approved && !revoked && (
                            ac.hmRecommended ? (
                              <span className="text-[11px] font-bold text-[#065F46] px-2">
                                Recommended
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRecommendAcademyDownload(ac)}
                                className="px-3 py-1.5 bg-[#212E61] hover:bg-[#19234b] text-white font-bold rounded-lg whitespace-nowrap cursor-pointer"
                              >
                                Recommend Release
                              </button>
                            )
                          )}
                          {viewerRole === "SUPERADMIN" && !approved && !revoked && (
                            <button
                              type="button"
                              onClick={() => handleApproveAcademyDownload(ac)}
                              className="px-3 py-1.5 bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              {rankCode === "SCA_II" ? "Authorize Award" : "Approve Download"}
                            </button>
                          )}
                          {(viewerRole === "SUPERADMIN" || viewerRole === "HM") && !revoked && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevokeTarget({
                                  source: "ACADEMY",
                                  certId: ac.certId,
                                  holderName: ac.learnerName,
                                })
                              }
                              className="px-2.5 py-1.5 border border-[#FCA5A5] text-[#B42318] hover:bg-[#FEF2F2] font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Field Clearance Certificate Registry */}
      <div className="bg-white rounded-xl border border-[#E6EAF0] overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#212E61]">
            Issued &amp; Pending Field Clearance Certificates
          </h2>
          <span className="text-xs text-[#667085] tabular-nums">
            {filteredCerts.length} record{filteredCerts.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085]">
                <th className="p-4">Certificate &amp; Rank</th>
                <th className="p-4">Holder</th>
                <th className="p-4">Training &amp; Exam</th>
                <th className="p-4">RN &amp; Management Sign-Off</th>
                <th className="p-4">Download Access</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0] text-sm">
              {filteredCerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#667085] text-xs">
                    No certificate records match your filter.
                  </td>
                </tr>
              ) : (
                filteredCerts.map((cert) => {
                  const isRevoked = cert.status === "REVOKED";
                  return (
                    <tr key={cert.id} className="hover:bg-[#F7F8FA]/60 transition">
                      <td className="p-4">
                        <div className="font-bold text-[#212E61] font-mono text-xs">{cert.id}</div>
                        <div className="text-xs font-semibold text-[#263044] mt-0.5">
                          {cert.rankFullName}
                        </div>
                        <div className="text-[11px] text-[#667085] mt-0.5">
                          {cert.certificationStatus}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-[#212E61]">{cert.staffName}</div>
                        <div className="text-xs text-[#667085] font-mono">{cert.staffId}</div>
                      </td>
                      <td className="p-4 text-xs">
                        {cert.academyCompleted ? (
                          <div className="inline-flex items-center gap-1.5 text-[#065F46] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Training Completed
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-[#92400E] font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> In Progress
                          </div>
                        )}
                        {cert.academyCompletedAtWAT && (
                          <div className="text-[11px] text-[#667085] mt-1">{cert.academyCompletedAtWAT}</div>
                        )}
                      </td>
                      <td className="p-4 space-y-1 text-xs">
                        <div>
                          <span className="text-[#667085]">RN Sign-Off: </span>
                          <span className={cert.rnApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {cert.rnApproved ? cert.rnApprovedBy || "Approved" : "Pending RN"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#667085]">Management: </span>
                          <span className={cert.coordinatorOrAdminApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {cert.coordinatorOrAdminApproved ? cert.approvedByName || "Approved" : "Pending"}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-[#212E61]">
                          {cert.fieldCleared ? "Field Service Verified" : "Awaiting Dual Sign-Off"}
                        </div>
                      </td>
                      <td className="p-4 space-y-1 text-xs">
                        {isRevoked ? (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#B42318] font-bold">
                              <ShieldOff className="w-3.5 h-3.5" /> Revoked
                            </div>
                            <div className="text-[11px] text-[#667085]">{cert.revocationReason || "Compliance review"}</div>
                          </>
                        ) : cert.superAdminApproved ? (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#065F46] font-bold">
                              <Unlock className="w-3.5 h-3.5" /> Unlocked
                            </div>
                            <div className="text-[11px] text-[#667085]">Approved by Super Admin</div>
                          </>
                        ) : (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#92400E] font-bold">
                              <Lock className="w-3.5 h-3.5" /> Locked
                            </div>
                            <div className="text-[11px] text-[#667085]">Awaiting Executive Release</div>
                          </>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setPreviewCert(cert)}
                            title="Preview Certificate"
                            className="p-2 bg-[#F7F8FA] hover:bg-slate-200 text-[#212E61] rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {!isRevoked && viewerRole === "RN" && !cert.rnApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert(cert)}
                              className="px-3 py-1.5 bg-[#0F4C5C] hover:bg-[#0c3c48] text-white text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              RN Sign-Off
                            </button>
                          )}

                          {!isRevoked && (viewerRole === "COORDINATOR" || viewerRole === "SUPERADMIN") && !cert.coordinatorOrAdminApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert(cert)}
                              className="px-3 py-1.5 bg-[#212E61] hover:bg-[#19234b] text-white text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Management Sign-Off
                            </button>
                          )}

                          {!isRevoked && viewerRole === "SUPERADMIN" && cert.fieldCleared && !cert.superAdminApproved && (
                            <button
                              type="button"
                              onClick={() => handleSuperAdminRelease(cert.id)}
                              className="px-3 py-1.5 bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Release Download
                            </button>
                          )}

                          {!isRevoked && (viewerRole === "SUPERADMIN" || viewerRole === "HM") && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevokeTarget({
                                  source: "LOCAL",
                                  certId: cert.id,
                                  holderName: cert.staffName,
                                })
                              }
                              className="px-2.5 py-1.5 border border-[#FCA5A5] text-[#B42318] hover:bg-[#FEF2F2] text-xs font-semibold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Revoke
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

      {/* Eligibility Check Modal */}
      {eligibilityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6EAF0] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#212E61]">
                  Certificate Eligibility Review · {eligibilityModal.rank.replace("_", " ")}
                </h2>
                <p className="text-xs text-[#667085] mt-0.5">
                  Learner: <strong className="text-[#212E61]">{eligibilityModal.learnerName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEligibilityModal(null)}
                className="text-xs font-bold text-[#667085] hover:text-[#212E61] cursor-pointer"
              >
                Close
              </button>
            </div>

            {eligibilityModal.loading ? (
              <p className="text-xs text-[#667085] py-6 text-center">Checking training, exam, attendance, and verified shift hours...</p>
            ) : !eligibilityModal.evaluation ? (
              <p className="text-xs text-[#B42318] py-4">Could not load detailed eligibility checks for this learner.</p>
            ) : (
              <div className="space-y-2.5">
                {eligibilityModal.evaluation.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#212E61]">{chk.label}</p>
                      <p className="text-[#667085] mt-0.5">{chk.detail}</p>
                    </div>
                    <span className={chk.passed ? "font-bold text-[#065F46] shrink-0" : "font-bold text-[#B42318] shrink-0"}>
                      {chk.passed ? "Met" : "Pending"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Revoke Certificate Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <form onSubmit={handleConfirmRevoke} className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6EAF0] space-y-4">
            <h2 className="text-lg font-bold text-[#B42318] flex items-center gap-2">
              <ShieldOff className="w-5 h-5" /> Revoke Certificate
            </h2>
            <p className="text-xs text-[#475569]">
              You are revoking <strong className="font-mono text-[#212E61]">{revokeTarget.certId}</strong> for <strong>{revokeTarget.holderName}</strong>. Download and verification validity will lock immediately.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">
                Reason for Revocation
              </label>
              <textarea
                rows={3}
                required
                placeholder="State the compliance, attendance, or supervision reason..."
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRevokeTarget(null);
                  setRevokeReason("");
                }}
                className="px-4 py-2 border border-[#E6EAF0] text-[#263044] rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={revoking}
                className="px-4 py-2 bg-[#B42318] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {revoking ? "Revoking..." : "Confirm Revocation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sign Modal */}
      {signingCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6EAF0] space-y-4">
            <h2 className="text-lg font-bold text-[#212E61] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#CEA663]" /> Sign Field Clearance Approval
            </h2>
            <p className="text-xs text-[#475569]">
              Confirming clearance for <strong className="text-[#212E61]">{signingCert.staffName}</strong> ({signingCert.rankFullName}).
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">Approval Notes</label>
              <textarea
                rows={3}
                placeholder="Add clinical supervision or field service notes..."
                value={signNote}
                onChange={(e) => setSignNote(e.target.value)}
                className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSigningCert(null)}
                className="px-4 py-2 border border-[#E6EAF0] text-[#263044] rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              {viewerRole === "RN" ? (
                <button
                  type="button"
                  onClick={() => handleRnSign(signingCert.id)}
                  className="px-4 py-2 bg-[#0F4C5C] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Confirm RN Approval
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCoordSign(signingCert.id)}
                  className="px-4 py-2 bg-[#212E61] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Confirm Management Approval
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Issue Modal */}
      {isIssuingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6EAF0] space-y-4">
            <h2 className="text-xl font-bold text-[#212E61] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#CEA663]" /> Create Certificate Record
            </h2>
            <form onSubmit={handleIssue} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">Caregiver Full Name</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">Staff or Student ID</label>
                  <input
                    type="text"
                    required
                    value={newStaffId}
                    onChange={(e) => setNewStaffId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">Rank</label>
                  <select
                    value={newRank}
                    onChange={(e) => setNewRank(e.target.value as CertificateRank)}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm font-semibold text-[#212E61]"
                  >
                    <option value="PCA">PCA - Personal Care Assistant</option>
                    <option value="HCA">HCA - Home Care Assistant</option>
                    <option value="SCA_I">SCA I - Senior Care Assistant I</option>
                    <option value="SCA_II">SCA II - Senior Care Assistant II</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">Issuing Branch</label>
                <input
                  type="text"
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="acadCheck"
                  checked={newAcademyDone}
                  onChange={(e) => setNewAcademyDone(e.target.checked)}
                  className="w-4 h-4 text-[#212E61] rounded"
                />
                <label htmlFor="acadCheck" className="text-xs font-medium text-[#263044]">
                  Training Modules Completed
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E6EAF0]">
                <button
                  type="button"
                  onClick={() => setIsIssuingOpen(false)}
                  className="px-4 py-2 border border-[#E6EAF0] text-[#263044] rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#212E61] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Certificate Preview Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#212E61]/80 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto">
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

