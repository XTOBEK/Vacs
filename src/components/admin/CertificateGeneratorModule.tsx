import React, { useEffect, useState } from "react";
import { safeParseJson } from "../../lib/safeJson";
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
  PenTool,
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
  grantDownloadApproval,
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

  const [newStaffId, setNewStaffId] = useState<string>("");
  const [newIdLabel, setNewIdLabel] = useState<"Staff ID" | "Student ID">("Staff ID");
  const [newStaffName, setNewStaffName] = useState<string>("");
  const [newRank, setNewRank] = useState<CertificateRank>("HCA");
  const [newBranch, setNewBranch] = useState<string>("Owerri Branch HQ, Imo State");
  const [newAcademyDone, setNewAcademyDone] = useState<boolean>(true);
  const [issueError, setIssueError] = useState<string | null>(null);

  const [signingCert, setSigningCert] = useState<{
    source: "LOCAL" | "ACADEMY";
    cert: CaregiverCertificateRecord;
    signRole: "RN" | "COORDINATOR";
  } | null>(null);
  const [signNote, setSignNote] = useState<string>("");
  const [signingBusy, setSigningBusy] = useState<boolean>(false);

  const [academyCerts, setAcademyCerts] = useState<any[]>([]);
  const [academyLoading, setAcademyLoading] = useState<boolean>(false);
  const [academyStatusMsg, setAcademyStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [eligibilityModal, setEligibilityModal] = useState<{
    learnerName: string;
    userId: string;
    rank: ProgrammeCode;
    evaluation: CertificateEligibilityEvaluation | null;
    loading: boolean;
  } | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<{
    source: "LOCAL" | "ACADEMY";
    certId: string;
    holderName: string;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState<string>("");
  const [revoking, setRevoking] = useState<boolean>(false);

  const canApproveDownload = viewerRole === "SUPERADMIN" || viewerRole === "HM";
  const canSignCoordinator = viewerRole === "COORDINATOR" || viewerRole === "SUPERADMIN";
  const canSignRn = viewerRole === "RN" || viewerRole === "SUPERADMIN";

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
        const data = await safeParseJson(res);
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

  const handleAcademySign = async () => {
    if (!signingCert || signingCert.source !== "ACADEMY") return;
    setSigningBusy(true);
    setAcademyStatusMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/academy/certificates/sign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": viewerRole,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          certId: signingCert.cert.id,
          signatureRole: signingCert.signRole,
          signerName: currentUserName,
          signerTitle: signingCert.signRole === "RN" ? "RN Supervisor" : "Coordinator",
          note: signNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAcademyStatusMsg({ type: "err", text: data?.error || "Could not apply signature." });
        return;
      }
      setAcademyStatusMsg({
        type: "ok",
        text: `${signingCert.signRole === "RN" ? "RN Supervisor" : "Coordinator"} signature added to ${signingCert.cert.id}.`,
      });
      setSigningCert(null);
      setSignNote("");
      await loadAcademyCertificates();
    } catch {
      setAcademyStatusMsg({ type: "err", text: "Network error while saving signature." });
    } finally {
      setSigningBusy(false);
    }
  };

  const handleApproveAcademyDownload = async (cert: any) => {
    setAcademyStatusMsg(null);
    const hasBothSigs = Boolean(cert.rnApproved) && Boolean(cert.coordinatorOrAdminApproved);
    if (!hasBothSigs) {
      setAcademyStatusMsg({
        type: "err",
        text: "Both Coordinator and RN Supervisor signatures are required before download can be approved.",
      });
      return;
    }
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch("/api/academy/certificates/approve-download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vacs-role": viewerRole,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          certId: cert.certId,
          approverName: currentUserName,
          approverRole: viewerRole === "HM" ? "HM" : "SUPERADMIN",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAcademyStatusMsg({ type: "err", text: data?.error || "Could not approve download." });
        return;
      }
      setAcademyStatusMsg({
        type: "ok",
        text: `Validated & Ready for Download for ${cert.learnerName} (${cert.certId}).`,
      });
      await loadAcademyCertificates();
    } catch {
      setAcademyStatusMsg({ type: "err", text: "Network error while approving download." });
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    const cleanReason = revokeReason.trim() || "Revoked pending review";
    setRevoking(true);
    try {
      if (revokeTarget.source === "ACADEMY") {
        const res = await revokeAcademyCertificate(revokeTarget.certId, cleanReason);
        if (!res.ok) {
          setAcademyStatusMsg({ type: "err", text: (res.data as any)?.error || "Could not revoke certificate." });
        } else {
          setAcademyStatusMsg({ type: "ok", text: `Revoked certificate ${revokeTarget.certId} (${revokeTarget.holderName}).` });
          await loadAcademyCertificates();
        }
      } else {
        const updated = revokeCertificate(revokeTarget.certId, currentUserName, cleanReason);
        setCertificates(updated);
        if (previewCert?.id === revokeTarget.certId) {
          setPreviewCert(updated.find((c) => c.id === revokeTarget.certId) || null);
        }
        setAcademyStatusMsg({ type: "ok", text: `Revoked certificate ${revokeTarget.certId}.` });
      }
      setRevokeTarget(null);
      setRevokeReason("");
    } finally {
      setRevoking(false);
    }
  };

  const filteredCerts = certificates.filter((c) => {
    const matchesRank = selectedRankFilter === "ALL" || c.rank === selectedRankFilter;
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      c.staffName.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.staffId.toLowerCase().includes(q);
    return matchesRank && matchesQuery;
  });

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    setIssueError(null);
    if (!newStaffName.trim()) {
      setIssueError("Please enter the recipient's full name.");
      return;
    }
    if (!newStaffId.trim()) {
      setIssueError("Please enter a valid Staff ID or Student ID (for example VACS-EMP-2026-000001).");
      return;
    }
    const issued = issueNewCertificate({
      staffId: newStaffId.trim().toUpperCase(),
      idLabel: newIdLabel,
      staffName: newStaffName.trim(),
      rank: newRank,
      issuingBranch: newBranch.trim() || "Owerri Branch HQ, Imo State",
      academyCompleted: newAcademyDone,
    });
    setCertificates(getStoredCertificates());
    setPreviewCert(issued);
    setNewStaffId("");
    setNewStaffName("");
    setIsIssuingOpen(false);
  };

  const handleLocalSignConfirm = () => {
    if (!signingCert || signingCert.source !== "LOCAL") return;
    let updated: CaregiverCertificateRecord[];
    if (signingCert.signRole === "RN") {
      updated = signRnApproval(signingCert.cert.id, currentUserName, signNote);
    } else {
      updated = signCoordinatorOrAdminApproval(
        signingCert.cert.id,
        viewerRole === "SUPERADMIN" ? "SUPERADMIN" : "COORDINATOR",
        currentUserName,
        signNote
      );
    }
    setCertificates(updated);
    if (previewCert?.id === signingCert.cert.id) {
      setPreviewCert(updated.find((c) => c.id === signingCert.cert.id) || null);
    }
    setAcademyStatusMsg({
      type: "ok",
      text: `${signingCert.signRole === "RN" ? "RN Supervisor" : "Coordinator"} signature saved.`,
    });
    setSigningCert(null);
    setSignNote("");
  };

  const handleLocalApproveDownload = async (cert: CaregiverCertificateRecord) => {
    if (!cert.rnApproved || !cert.coordinatorOrAdminApproved) {
      setAcademyStatusMsg({
        type: "err",
        text: "Both Coordinator and RN Supervisor signatures are required before approving download.",
      });
      return;
    }
    const role: "HM" | "SUPERADMIN" = viewerRole === "HM" ? "HM" : "SUPERADMIN";
    const updated = grantDownloadApproval(cert.id, role, currentUserName);
    setCertificates(updated);
    const released = updated.find((c) => c.id === cert.id) || null;
    if (previewCert?.id === cert.id) {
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
      setAcademyStatusMsg({
        type: "ok",
        text: `Certificate ${released.id} is now Validated & Ready for Download.`,
      });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-[#212E61] text-white p-6 rounded-2xl border border-[#CEA663]/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-xs font-semibold text-[#CEA663] mb-1">
            VACS Certificate Registry
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Certificates &amp; Sign-Offs
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl mt-1">
            Every certificate displays the recipient&apos;s permanent Staff or Student ID. Download unlocks only after both the Coordinator and RN Supervisor sign, and the Head of Academy (HM) or Super Admin approves.
          </p>
        </div>
        {(viewerRole === "SUPERADMIN" || viewerRole === "HM") && (
          <button
            type="button"
            onClick={() => setIsIssuingOpen(true)}
            className="bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] font-bold px-5 py-2.5 rounded-xl transition flex items-center gap-2 text-sm shrink-0 whitespace-nowrap cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" /> New Certificate Record
          </button>
        )}
      </div>

      {/* Rank Rules Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        {(["HCA", "PCA", "SCA_I", "SCA_II"] as ProgrammeCode[]).map((code) => {
          const rule = DEFAULT_PROGRAMME_POLICIES[code];
          const count = certificates.filter((c) => c.rank === code).length + academyCerts.filter((c) => c.tierCode === code).length;
          return (
            <div key={code} className="bg-white p-4 rounded-xl border border-[#E6EAF0] space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#212E61]">{rule.shortName} · {rule.name}</span>
                <span className="font-mono font-bold text-[#86602B]">{count}</span>
              </div>
              <p className="text-xs text-[#475569]">{rule.scopeLabel}</p>
              <p className="text-[11px] text-[#667085]">
                {rule.minAssessmentScorePct}% exam · {rule.minAttendancePct}% attendance · {rule.minFieldHours} hrs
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
            placeholder="Search name, Staff/Student ID, or cert ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#212E61]"
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {["ALL", "PCA", "HCA", "SCA_I", "SCA_II", "COORDINATOR"].map((rankKey) => (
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
              {rankKey === "ALL" ? "All Tracks" : VACS_CERTIFICATE_RANKS[rankKey as CertificateRank]?.shortLabel || rankKey}
            </button>
          ))}
        </div>
      </div>

      {academyStatusMsg && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold ${
            academyStatusMsg.type === "err"
              ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#B42318]"
              : "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
          }`}
        >
          {academyStatusMsg.text}
        </div>
      )}

      {/* Academy Graduate Certificates (Dual Signatures + HM / Super Admin Release) */}
      <div className="bg-white rounded-xl border border-[#E6EAF0] overflow-hidden">
        <div className="px-5 py-4 bg-[#F7F8FA] border-b border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-[#212E61]" />
            <div>
              <h2 className="text-sm font-bold text-[#212E61]">
                Academy Certificates Queue
              </h2>
              <p className="text-xs text-[#667085]">
                Both Coordinator and RN Supervisor must sign before HM or Super Admin can approve download.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadAcademyCertificates}
            className="px-3 py-1.5 rounded-lg border border-[#E6EAF0] bg-white hover:bg-slate-50 text-xs font-bold text-[#212E61] cursor-pointer whitespace-nowrap"
          >
            {academyLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {academyCerts.length === 0 ? (
          <div className="p-6 text-xs text-[#667085] text-center">
            No Academy certificate records waiting right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-[#667085] font-semibold">
                  <th className="p-3.5">Recipient &amp; ID</th>
                  <th className="p-3.5">Track</th>
                  <th className="p-3.5">Signatures</th>
                  <th className="p-3.5">Download Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EAF0]">
                {academyCerts.map((ac) => {
                  const mapped = mapMintedAcademyCertToRecord(ac);
                  const revoked = mapped.status === "REVOKED";
                  const bothSigned = mapped.rnApproved && mapped.coordinatorOrAdminApproved;
                  const approved = Boolean(mapped.superAdminApproved || mapped.hmApproved);
                  const rankCode = (ac.tierCode || "PCA") as ProgrammeCode;
                  const rule = DEFAULT_PROGRAMME_POLICIES[rankCode];
                  return (
                    <tr key={ac.certId} className="hover:bg-[#F7F8FA]/60">
                      <td className="p-3.5">
                        <div className="font-bold text-[#212E61]">{mapped.staffName}</div>
                        <div className="font-mono text-[11px] text-[#86602B] font-semibold">
                          {mapped.idLabel}: {mapped.staffId}
                        </div>
                        <div className="font-mono text-[10px] text-[#667085]">{mapped.id}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-[#263044]">{rule?.name || ac.title || rankCode}</div>
                        <div className="text-[11px] text-[#667085]">
                          Exam: {ac.scorePct}% · {ac.userType === "PUBLIC" ? "Student" : "Staff"}
                        </div>
                      </td>
                      <td className="p-3.5 space-y-1">
                        <div>
                          <span className="text-[#667085]">Coordinator: </span>
                          <span className={mapped.coordinatorOrAdminApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {mapped.coordinatorOrAdminApproved ? mapped.approvedByName || "Signed" : "Missing"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#667085]">RN Supervisor: </span>
                          <span className={mapped.rnApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {mapped.rnApproved ? mapped.rnApprovedBy || "Signed" : "Missing"}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5">
                        {revoked ? (
                          <span className="inline-flex items-center gap-1 text-[#B42318] font-bold">
                            <XCircle className="w-3.5 h-3.5" /> Revoked
                          </span>
                        ) : bothSigned && approved ? (
                          <span className="inline-flex items-center gap-1 text-[#065F46] font-bold">
                            <Unlock className="w-3.5 h-3.5" /> Validated &amp; Ready for Download
                          </span>
                        ) : bothSigned ? (
                          <span className="inline-flex items-center gap-1 text-[#92400E] font-bold">
                            <Lock className="w-3.5 h-3.5" /> Needs HM or Super Admin Approval
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#92400E] font-bold">
                            <Lock className="w-3.5 h-3.5" /> Locked (Waiting for Signatures)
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
                            <ClipboardCheck className="w-3.5 h-3.5" /> Check Progress
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewCert(mapped)}
                            className="p-2 bg-[#F7F8FA] hover:bg-slate-200 text-[#212E61] rounded-lg cursor-pointer"
                            title="Preview Certificate"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!revoked && canSignCoordinator && !mapped.coordinatorOrAdminApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert({ source: "ACADEMY", cert: mapped, signRole: "COORDINATOR" })}
                              className="px-2.5 py-1.5 bg-[#212E61] hover:bg-[#19234b] text-white font-bold rounded-lg whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                            >
                              <PenTool className="w-3 h-3" /> Sign as Coordinator
                            </button>
                          )}
                          {!revoked && canSignRn && !mapped.rnApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert({ source: "ACADEMY", cert: mapped, signRole: "RN" })}
                              className="px-2.5 py-1.5 bg-[#0F4C5C] hover:bg-[#0c3c48] text-white font-bold rounded-lg whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                            >
                              <PenTool className="w-3 h-3" /> Sign as RN
                            </button>
                          )}
                          {!revoked && canApproveDownload && !approved && (
                            <button
                              type="button"
                              disabled={!bothSigned}
                              title={!bothSigned ? "Both Coordinator and RN signatures are required first" : "Unlock download"}
                              onClick={() => handleApproveAcademyDownload(ac)}
                              className="px-3 py-1.5 bg-[#CEA663] hover:bg-[#b89355] disabled:opacity-45 disabled:cursor-not-allowed text-[#212E61] font-bold rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              Approve Download
                            </button>
                          )}
                          {!revoked && canApproveDownload && (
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
            Staff &amp; Track Certificates
          </h2>
          <span className="text-xs text-[#667085] tabular-nums">
            {filteredCerts.length} record{filteredCerts.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E6EAF0] text-xs font-semibold text-[#667085]">
                <th className="p-4">Certificate &amp; Track</th>
                <th className="p-4">Holder &amp; ID</th>
                <th className="p-4">Training</th>
                <th className="p-4">Required Signatures</th>
                <th className="p-4">Download Access</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0] text-sm">
              {filteredCerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#667085] text-xs">
                    No certificates match your filter.
                  </td>
                </tr>
              ) : (
                filteredCerts.map((cert) => {
                  const isRevoked = cert.status === "REVOKED";
                  const bothSigned = cert.rnApproved && cert.coordinatorOrAdminApproved;
                  const approved = Boolean(cert.superAdminApproved || cert.hmApproved);
                  return (
                    <tr key={cert.id} className="hover:bg-[#F7F8FA]/60 transition">
                      <td className="p-4">
                        <div className="font-bold text-[#212E61] font-mono text-xs">{cert.id}</div>
                        <div className="text-xs font-semibold text-[#263044] mt-0.5">
                          {cert.rankFullName}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-[#212E61]">{cert.staffName}</div>
                        <div className="text-xs text-[#86602B] font-mono font-semibold">
                          {cert.idLabel || "Staff ID"}: {cert.staffId}
                        </div>
                      </td>
                      <td className="p-4 text-xs">
                        {cert.academyCompleted ? (
                          <div className="inline-flex items-center gap-1.5 text-[#065F46] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Finished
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
                          <span className="text-[#667085]">Coordinator: </span>
                          <span className={cert.coordinatorOrAdminApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {cert.coordinatorOrAdminApproved ? cert.approvedByName || "Signed" : "Pending"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#667085]">RN Supervisor: </span>
                          <span className={cert.rnApproved ? "text-[#065F46] font-bold" : "text-[#92400E] font-semibold"}>
                            {cert.rnApproved ? cert.rnApprovedBy || "Signed" : "Pending"}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 space-y-1 text-xs">
                        {isRevoked ? (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#B42318] font-bold">
                              <ShieldOff className="w-3.5 h-3.5" /> Revoked
                            </div>
                            <div className="text-[11px] text-[#667085]">{cert.revocationReason || "Cancelled"}</div>
                          </>
                        ) : bothSigned && approved ? (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#065F46] font-bold">
                              <Unlock className="w-3.5 h-3.5" /> Validated &amp; Ready
                            </div>
                            <div className="text-[11px] text-[#667085]">
                              Approved by {cert.downloadApprovedByRole === "HM" ? "HM" : "Super Admin"}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="inline-flex items-center gap-1 text-[#92400E] font-bold">
                              <Lock className="w-3.5 h-3.5" /> Locked
                            </div>
                            <div className="text-[11px] text-[#667085]">
                              {bothSigned ? "Needs HM or Super Admin" : "Needs both signatures"}
                            </div>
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

                          {!isRevoked && canSignCoordinator && !cert.coordinatorOrAdminApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert({ source: "LOCAL", cert, signRole: "COORDINATOR" })}
                              className="px-3 py-1.5 bg-[#212E61] hover:bg-[#19234b] text-white text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Sign as Coordinator
                            </button>
                          )}

                          {!isRevoked && canSignRn && !cert.rnApproved && (
                            <button
                              type="button"
                              onClick={() => setSigningCert({ source: "LOCAL", cert, signRole: "RN" })}
                              className="px-3 py-1.5 bg-[#0F4C5C] hover:bg-[#0c3c48] text-white text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Sign as RN
                            </button>
                          )}

                          {!isRevoked && canApproveDownload && bothSigned && !approved && (
                            <button
                              type="button"
                              onClick={() => handleLocalApproveDownload(cert)}
                              className="px-3 py-1.5 bg-[#CEA663] hover:bg-[#b89355] text-[#212E61] text-xs font-bold rounded-lg transition cursor-pointer whitespace-nowrap"
                            >
                              Approve Download
                            </button>
                          )}

                          {!isRevoked && canApproveDownload && (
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
                  Progress Check · {eligibilityModal.rank.replace("_", " ")}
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
              <p className="text-xs text-[#667085] py-6 text-center">Checking course, exam, attendance, and field hours...</p>
            ) : !eligibilityModal.evaluation ? (
              <p className="text-xs text-[#B42318] py-4">Could not load progress details for this learner.</p>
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
              You are revoking <strong className="font-mono text-[#212E61]">{revokeTarget.certId}</strong> for <strong>{revokeTarget.holderName}</strong>. Download will lock immediately.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">
                Reason
              </label>
              <textarea
                rows={3}
                required
                placeholder="Write why this certificate is being revoked..."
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
                {revoking ? "Revoking..." : "Confirm Revoke"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dual Signature Modal */}
      {signingCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6EAF0] space-y-4">
            <h2 className="text-lg font-bold text-[#212E61] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#CEA663]" />
              {signingCert.signRole === "RN" ? "RN Supervisor Signature" : "Coordinator Signature"}
            </h2>
            <p className="text-xs text-[#475569]">
              Signing as <strong>{currentUserName}</strong> for <strong className="text-[#212E61]">{signingCert.cert.staffName}</strong> ({signingCert.cert.rankFullName}).
            </p>
            <div>
              <label className="block text-xs font-bold text-[#212E61] mb-1">Notes (optional)</label>
              <textarea
                rows={3}
                placeholder="Add any short review note..."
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
              <button
                type="button"
                disabled={signingBusy}
                onClick={signingCert.source === "ACADEMY" ? handleAcademySign : handleLocalSignConfirm}
                className={`px-4 py-2 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 ${
                  signingCert.signRole === "RN" ? "bg-[#0F4C5C]" : "bg-[#212E61]"
                }`}
              >
                {signingBusy
                  ? "Saving..."
                  : signingCert.signRole === "RN"
                  ? "Apply RN Signature"
                  : "Apply Coordinator Signature"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Issue Modal */}
      {isIssuingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#212E61]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6EAF0] space-y-4">
            <h2 className="text-xl font-bold text-[#212E61] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#CEA663]" /> New Certificate Record
            </h2>
            {issueError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-xs font-semibold text-[#B42318]">
                {issueError}
              </div>
            )}
            <form onSubmit={handleIssue} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#212E61] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Enter full legal name"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm focus:ring-2 focus:ring-[#212E61] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">ID Type</label>
                  <select
                    value={newIdLabel}
                    onChange={(e) => setNewIdLabel(e.target.value as "Staff ID" | "Student ID")}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm font-semibold text-[#212E61]"
                  >
                    <option value="Staff ID">Staff ID</option>
                    <option value="Student ID">Student ID</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#212E61] mb-1">
                    Permanent {newIdLabel}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={newIdLabel === "Staff ID" ? "VACS-EMP-2026-000001" : "VACS-STD-2026-000001"}
                    value={newStaffId}
                    onChange={(e) => setNewStaffId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">Track / Rank</label>
                  <select
                    value={newRank}
                    onChange={(e) => setNewRank(e.target.value as CertificateRank)}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm font-semibold text-[#212E61]"
                  >
                    <option value="PCA">PCA - Personal Care Assistant</option>
                    <option value="HCA">HCA - Home Care Assistant</option>
                    <option value="SCA_I">SCA I - Senior Care Assistant I</option>
                    <option value="SCA_II">SCA II - Senior Care Assistant II</option>
                    <option value="COORDINATOR">Coordinator Track</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#212E61] mb-1">Branch</label>
                  <input
                    type="text"
                    value={newBranch}
                    onChange={(e) => setNewBranch(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E6EAF0] rounded-xl text-sm"
                  />
                </div>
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
                  Training lessons completed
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
