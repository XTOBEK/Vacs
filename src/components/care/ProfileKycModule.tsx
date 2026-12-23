import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Award,
  Building2,
  CheckCircle2,
  FileCheck,
  GraduationCap,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { NigeriaLocationSelector } from "../ui/NigeriaLocationSelector";
import { cn } from "../../lib/utils";
import { formatCaregiverRank } from "../../lib/autoUsers";
import { logAudit } from "../../lib/audit";
import {
  computeKycCompletion,
  GUARANTOR_ID_TYPES,
  GuarantorRecord,
  maskBvn,
  NIGERIAN_BANKS,
  NIGERIAN_STATES_LGA,
  VerificationStatus,
} from "../../lib/vacsTypes";
import DigitalStaffIdCard from "./DigitalStaffIdCard";
import StaffPhotoUploader from "./StaffPhotoUploader";

interface ProfileKycModuleProps {
  user: any;
  mode: "CAREGIVER" | "COORDINATOR" | "RN" | "HR" | "SUPERADMIN" | "SUPERVISOR";
  initialCaregiverId?: string | null;
  initialEmail?: string | null;
}

type KycTab = "personal" | "bank" | "identity" | "academics" | "guarantors";

const TABS: Array<{ id: KycTab; label: string; icon: any }> = [
  { id: "personal", label: "Personal & Rank", icon: UserCheck },
  { id: "bank", label: "Bank Vault", icon: Building2 },
  { id: "identity", label: "NIN & BVN", icon: ShieldCheck },
  { id: "academics", label: "O'Level & JAMB", icon: GraduationCap },
  { id: "guarantors", label: "Guarantors", icon: Users },
];

const emptyGuarantor = (): GuarantorRecord => ({
  fullName: "",
  phone: "",
  occupation: "",
  relationship: "",
  address: "",
  idType: GUARANTOR_ID_TYPES[0],
  idVerified: false,
});

function StatusTag({ status }: { status?: string }) {
  const s = (status || "PENDING").toUpperCase();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md border shrink-0 whitespace-nowrap",
        s === "VERIFIED"
          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
          : s === "REJECTED"
          ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
          : s === "DRAFT"
          ? "bg-[#F1F5F9] text-[#667085] border-[#CBD5E1]"
          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
      )}
    >
      {s === "VERIFIED" ? (
        <CheckCircle2 size={13} />
      ) : s === "REJECTED" ? (
        <XCircle size={13} />
      ) : (
        <ShieldAlert size={13} />
      )}
      {s}
    </span>
  );
}

function maskLast4(raw?: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return "Not provided";
  if (clean.length <= 4) return clean;
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

const formatStaffDirectoryRoleLabel = (u: any): string => {
  const roleUp = String(u?.role || "CAREGIVER").toUpperCase();
  if (roleUp === "ADMIN") return "Branch Coordinator";
  if (roleUp === "HR") return "HR & Compliance";
  if (roleUp === "RN") return "RN Supervisor";
  if (roleUp === "HM" || roleUp === "HEAD_MASTER") return "Head Master";
  return formatCaregiverRank(u?.rank);
};

export default function ProfileKycModule({
  user,
  mode,
  initialCaregiverId,
  initialEmail,
}: ProfileKycModuleProps) {
  const [searchParams] = useSearchParams();
  const effectiveInitialId = initialCaregiverId || searchParams.get("id") || "";
  const effectiveInitialEmail = (initialEmail || searchParams.get("email") || "").toLowerCase().trim();

  const effectiveRole: "CAREGIVER" | "COORDINATOR" | "RN" | "HR" | "SUPERADMIN" =
    mode === "SUPERVISOR"
      ? user?.isSuper || user?.email?.toLowerCase() === "princewill.iwuoha@gmail.com"
        ? "SUPERADMIN"
        : user?.role === "RN"
        ? "RN"
        : user?.role === "HR"
        ? "HR"
        : "COORDINATOR"
      : mode;

  const isDirectoryView = effectiveRole !== "CAREGIVER";
  const isCoordinatorView = effectiveRole === "COORDINATOR";
  const isRnView = effectiveRole === "RN";
  const isHrView = effectiveRole === "HR";
  const isSuperAdminView = effectiveRole === "SUPERADMIN";
  const canVerifyKyc = isRnView || isHrView || isSuperAdminView;

  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [selectedCgId, setSelectedCgId] = useState<string>(effectiveInitialId);
  const [searchQuery, setSearchQuery] = useState(effectiveInitialEmail);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "VERIFIED">("ALL");

  const [activeTab, setActiveTab] = useState<KycTab>("personal");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteStaff, setConfirmDeleteStaff] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Determine active profile object
  useEffect(() => {
    if (!isDirectoryView) return;
    // RN view is restricted to CAREGIVER list by security rules; Admin/SuperAdmin can inspect all staff roles.
    const q = isRnView
      ? query(collection(db, "users"), where("role", "==", "CAREGIVER"))
      : query(collection(db, "users"));
    const staffRoles = new Set(["CAREGIVER", "RN", "HR", "ADMIN", "HM", "HEAD_MASTER"]);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((u: any) => !u.isSuper && staffRoles.has(String(u.role || "").toUpperCase()));
        setCaregivers(list);
        if (list.length > 0) {
          const matched = list.find(
            (u: any) =>
              (effectiveInitialId && (u.id === effectiveInitialId || u.uid === effectiveInitialId)) ||
              (effectiveInitialEmail && String(u.email || "").toLowerCase().trim() === effectiveInitialEmail)
          );
          if (matched) {
            setSelectedCgId(matched.id);
          } else if (!selectedCgId) {
            setSelectedCgId(list[0].id);
          }
        }
      },
      (err) => console.warn("Staff KYC directory error:", err.message)
    );
    return () => unsub();
  }, [isDirectoryView, isRnView, effectiveInitialId, effectiveInitialEmail]);

  const targetProfile = useMemo(() => {
    if (!isDirectoryView) return user;
    return caregivers.find((c) => c.id === selectedCgId) || caregivers[0] || null;
  }, [isDirectoryView, user, caregivers, selectedCgId]);

  // Form state synced from targetProfile
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [stateLga, setStateLga] = useState(NIGERIAN_STATES_LGA[0]);
  const [rank, setRank] = useState("Personal Care Assistant (PCA)");
  const [dispatchedBy, setDispatchedBy] = useState("");
  const [passportFileName, setPassportFileName] = useState("");
  const [passportPhotoUrl, setPassportPhotoUrl] = useState("");

  const [bankName, setBankName] = useState(NIGERIAN_BANKS[0]);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [bankStatus, setBankStatus] = useState<VerificationStatus>("PENDING");

  const [nin, setNin] = useState("");
  const [ninSlipName, setNinSlipName] = useState("");
  const [ninStatus, setNinStatus] = useState<VerificationStatus>("PENDING");

  const [bvnInput, setBvnInput] = useState("");
  const [bvnMasked, setBvnMasked] = useState("");
  const [bvnStatus, setBvnStatus] = useState<VerificationStatus>("PENDING");

  const [oLevelBody, setOLevelBody] = useState("WAEC");
  const [oLevelYear, setOLevelYear] = useState("");
  const [oLevelExamNumber, setOLevelExamNumber] = useState("");
  const [oLevelGrades, setOLevelGrades] = useState("");
  const [oLevelCertName, setOLevelCertName] = useState("");
  const [oLevelStatus, setOLevelStatus] = useState<VerificationStatus>("PENDING");

  const [jambReg, setJambReg] = useState("");
  const [jambYear, setJambYear] = useState("");
  const [jambScore, setJambScore] = useState("");
  const [jambSlipName, setJambSlipName] = useState("");
  const [jambStatus, setJambStatus] = useState<VerificationStatus>("PENDING");

  const [g1, setG1] = useState<GuarantorRecord>(emptyGuarantor());
  const [g2, setG2] = useState<GuarantorRecord>(emptyGuarantor());
  const [guarantorStatus, setGuarantorStatus] = useState<VerificationStatus>("PENDING");
  const [reviewNotes, setReviewNotes] = useState("");

  useEffect(() => {
    if (!targetProfile) return;
    setFullName(targetProfile.fullName || targetProfile.full_name || "");
    setPhone(targetProfile.phone || "");
    setAddress(targetProfile.address || "");
    setStateLga(targetProfile.stateLga || NIGERIAN_STATES_LGA[0]);
    const targetRoleUp = String(targetProfile.role || "CAREGIVER").toUpperCase();
    setRank(
      targetRoleUp === "CAREGIVER"
        ? formatCaregiverRank(targetProfile.rank || "PCA")
        : String(targetProfile.rank || formatStaffDirectoryRoleLabel(targetProfile))
    );
    setDispatchedBy(
      targetProfile.dispatchedBy || "VACS Central Dispatch, Owerri / RN Chidinma Eze"
    );
    setPassportFileName(targetProfile.passportFileName || "");
    setPassportPhotoUrl(targetProfile.passportPhotoUrl || "");

    setBankName(targetProfile.bankInfo?.bankName || NIGERIAN_BANKS[0]);
    setAccountNumber(targetProfile.bankInfo?.accountNumber || "");
    setAccountName(targetProfile.bankInfo?.accountName || "");
    setBankStatus((targetProfile.bankInfo?.verifiedStatus as VerificationStatus) || "PENDING");

    setNin(targetProfile.kyc?.nin || "");
    setNinSlipName(targetProfile.kyc?.ninSlipName || "");
    setNinStatus((targetProfile.kyc?.ninStatus as VerificationStatus) || "PENDING");

    setBvnInput("");
    setBvnMasked(targetProfile.kyc?.bvnMasked || "");
    setBvnStatus((targetProfile.kyc?.bvnStatus as VerificationStatus) || "PENDING");

    setOLevelBody(targetProfile.kyc?.oLevel?.body || "WAEC");
    setOLevelYear(targetProfile.kyc?.oLevel?.year || "");
    setOLevelExamNumber(targetProfile.kyc?.oLevel?.examNumber || "");
    setOLevelGrades(targetProfile.kyc?.oLevel?.gradesSummary || "");
    setOLevelCertName(targetProfile.kyc?.oLevel?.certificateName || "");
    setOLevelStatus((targetProfile.kyc?.oLevel?.status as VerificationStatus) || "PENDING");

    setJambReg(targetProfile.kyc?.jamb?.regNumber || "");
    setJambYear(targetProfile.kyc?.jamb?.year || "");
    setJambScore(targetProfile.kyc?.jamb?.score || "");
    setJambSlipName(targetProfile.kyc?.jamb?.slipName || "");
    setJambStatus((targetProfile.kyc?.jamb?.status as VerificationStatus) || "PENDING");

    const gList = Array.isArray(targetProfile.guarantors) ? targetProfile.guarantors : [];
    setG1(gList[0] ? { ...emptyGuarantor(), ...gList[0] } : emptyGuarantor());
    setG2(gList[1] ? { ...emptyGuarantor(), ...gList[1] } : emptyGuarantor());
    setGuarantorStatus((targetProfile.guarantorStatus as VerificationStatus) || "PENDING");
    setReviewNotes(targetProfile.kyc?.reviewNotes || "");
    setConfirmDeleteStaff(false);
  }, [targetProfile?.id, targetProfile?.uid, targetProfile?.updatedAt, targetProfile?.onboardingUpdatedAt]);

  const handlePassportUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPassportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (file.size <= 120_000) {
        setPassportPhotoUrl(reader.result);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const cropSize = Math.min(img.width, img.height);
        const outSize = Math.min(cropSize, 500);
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(
          img,
          (img.width - cropSize) / 2,
          (img.height - cropSize) / 2,
          cropSize,
          cropSize,
          0,
          0,
          outSize,
          outSize
        );
        setPassportPhotoUrl(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const buildPayload = (overrides?: Partial<{
    ninStatus: VerificationStatus;
    bvnStatus: VerificationStatus;
    oLevelStatus: VerificationStatus;
    jambStatus: VerificationStatus;
    bankStatus: VerificationStatus;
    guarantorStatus: VerificationStatus;
  }>) => {
    const cleanBvnDigits = bvnInput.replace(/\D/g, "");
    const nextBvnMasked = cleanBvnDigits
      ? maskBvn(cleanBvnDigits)
      : bvnMasked || "";
    const nextBvnLast4 = cleanBvnDigits
      ? cleanBvnDigits.slice(-4)
      : targetProfile?.kyc?.bvnLast4 || nextBvnMasked.slice(-4);

    const nextNinStatus = overrides?.ninStatus ?? ninStatus;
    const nextBvnStatus = overrides?.bvnStatus ?? bvnStatus;
    const nextOLevelStatus = overrides?.oLevelStatus ?? oLevelStatus;
    const nextJambStatus = overrides?.jambStatus ?? jambStatus;
    const nextBankStatus = overrides?.bankStatus ?? bankStatus;
    const nextGuarantorStatus = overrides?.guarantorStatus ?? guarantorStatus;

    const cleanedGuarantors = [g1, g2]
      .filter((g) => g.fullName.trim() || g.phone.trim())
      .map((g) => ({
        fullName: g.fullName.trim(),
        phone: g.phone.trim(),
        occupation: (g.occupation || "").trim(),
        relationship: g.relationship.trim(),
        address: g.address.trim(),
        idType: g.idType || GUARANTOR_ID_TYPES[0],
        idVerified: nextGuarantorStatus === "VERIFIED" ? true : Boolean(g.idVerified),
      }));

    const draftProfile = {
      fullName: fullName.trim() || targetProfile?.fullName || "Caregiver",
      phone: phone.trim(),
      address: address.trim(),
      stateLga,
      rank,
      dispatchedBy: dispatchedBy.trim(),
      passportFileName,
      passportPhotoUrl: passportPhotoUrl || null,
      bankInfo: {
        bankName,
        accountNumber: accountNumber.replace(/\D/g, "").slice(0, 10),
        accountName: accountName.trim(),
        verifiedStatus: nextBankStatus,
      },
      kyc: {
        nin: nin.replace(/\D/g, "").slice(0, 11),
        ninSlipName,
        ninStatus: nextNinStatus,
        bvnMasked: nextBvnMasked,
        bvnLast4: nextBvnLast4,
        bvnStatus: nextBvnStatus,
        oLevel: {
          body: oLevelBody,
          year: oLevelYear.trim(),
          examNumber: oLevelExamNumber.trim(),
          gradesSummary: oLevelGrades.trim(),
          certificateName: oLevelCertName,
          status: nextOLevelStatus,
        },
        jamb: {
          regNumber: jambReg.trim(),
          year: jambYear.trim(),
          score: jambScore.trim(),
          slipName: jambSlipName,
          status: nextJambStatus,
        },
        reviewNotes: reviewNotes.trim(),
      },
      guarantors: cleanedGuarantors,
      guarantorStatus: nextGuarantorStatus,
    };

    const { pct } = computeKycCompletion(draftProfile);
    return { ...draftProfile, kycCompletionPct: pct };
  };

  const profileLifecycleStatus = String(
    targetProfile?.verificationStatus || "DRAFT"
  ).toUpperCase();
  const caregiverLocked =
    effectiveRole === "CAREGIVER" &&
    (profileLifecycleStatus === "PENDING" || profileLifecycleStatus === "VERIFIED");

  const canEditFields =
    isSuperAdminView ||
    isRnView ||
    isHrView ||
    (effectiveRole === "CAREGIVER" && !caregiverLocked);

  const canEditBankDetails =
    isSuperAdminView || isHrView || (effectiveRole === "CAREGIVER" && !caregiverLocked);

  const handleSave = async (
    overrides?: Partial<{
      ninStatus: VerificationStatus;
      bvnStatus: VerificationStatus;
      oLevelStatus: VerificationStatus;
      jambStatus: VerificationStatus;
      bankStatus: VerificationStatus;
      guarantorStatus: VerificationStatus;
      nextLifecycleStatus: VerificationStatus;
    }>,
    customMessage?: string
  ) => {
    const targetUid = targetProfile?.uid || targetProfile?.id;
    if (!targetUid) return;

    if (isCoordinatorView) {
      setFeedback({
        type: "err",
        text: "Coordinator view is read-only. Only RN Supervisors or Super Admin can update credentials.",
      });
      return;
    }

    if (effectiveRole === "CAREGIVER" && caregiverLocked) {
      setFeedback({
        type: "err",
        text: `Your profile is ${profileLifecycleStatus} and locked. Ask Super Admin to unlock it to Draft before making changes.`,
      });
      return;
    }

    if (accountNumber && !/^\d{10}$/.test(accountNumber.replace(/\D/g, ""))) {
      setFeedback({ type: "err", text: "Nigerian NUBAN account number must be 10 digits." });
      setActiveTab("bank");
      return;
    }
    if (nin && !/^\d{11}$/.test(nin.replace(/\D/g, ""))) {
      setFeedback({ type: "err", text: "NIN must be exactly 11 digits." });
      setActiveTab("identity");
      return;
    }
    if (bvnInput && !/^\d{11}$/.test(bvnInput.replace(/\D/g, ""))) {
      setFeedback({ type: "err", text: "BVN must be exactly 11 digits." });
      setActiveTab("identity");
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      if (!auth.currentUser) {
        throw new Error("Please sign in again before saving your profile.");
      }
      const payload = buildPayload(overrides);
      const savedStamp = new Date().toISOString();
      const updateBody: any = {
        uid: targetUid,
        email: targetProfile.email || auth.currentUser.email || "",
        role: targetProfile.role || "CAREGIVER",
        updatedAt: savedStamp,
        ...payload,
      };

      if (isRnView) {
        // RN Supervisors verify credentials & guarantors, never modifying payout bank details
        delete updateBody.bankInfo;
      }

      if (canVerifyKyc) {
        updateBody.idVerified =
          payload.kyc.ninStatus === "VERIFIED" && payload.kyc.bvnStatus === "VERIFIED";
        updateBody.verificationStatus =
          overrides?.nextLifecycleStatus ||
          (payload.guarantorStatus === "VERIFIED" && payload.kyc.ninStatus === "VERIFIED"
            ? "VERIFIED"
            : "PENDING");
        updateBody.onboardingUpdatedAt = savedStamp;
        updateBody.onboardingReviewedBy =
          user?.fullName || auth.currentUser?.email || (isSuperAdminView ? "Super Admin" : isHrView ? "HR & Compliance" : "RN Supervisor");
      } else {
        const submittedStatus = overrides?.nextLifecycleStatus || "DRAFT";
        updateBody.verificationStatus = submittedStatus;
        if (targetProfile?.guarantorStatus !== "VERIFIED") {
          updateBody.guarantorStatus = submittedStatus === "PENDING" ? "PENDING" : "DRAFT";
        }
      }

      const userDocRef = doc(db, "users", targetUid);
      await setDoc(userDocRef, updateBody, { merge: true });
      const verifySnap = await getDoc(userDocRef);
      if (!verifySnap.exists() || verifySnap.data()?.updatedAt !== savedStamp) {
        throw new Error("Profile changes could not be verified in database. Please retry.");
      }

      if (canVerifyKyc) {
        await logAudit(
          user?.email || auth.currentUser?.email || "supervisor",
          "CAREGIVER_KYC_UPDATED",
          `Updated Nigerian KYC & Credential verification (${updateBody.verificationStatus}) for ${payload.fullName} (${targetProfile.email})`,
          targetProfile.branchId || "owerri"
        );
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (token && targetProfile.email) {
          fetch("/api/hr/kyc-notification", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: targetProfile.email,
              fullName: payload.fullName,
              role: targetProfile.role || "CAREGIVER",
              rank: rank || targetProfile.rank || "Caregiver",
              branch: targetProfile.branchId || stateLga || "Owerri",
              stateLga,
              staffId: targetUid,
              statusNote: customMessage || `Profile: ${updateBody.verificationStatus} · Guarantors: ${payload.guarantorStatus} · NIN: ${payload.kyc.ninStatus}`,
            }),
          }).catch(() => {});
        }
      }

      setBvnInput("");
      setBvnMasked(payload.kyc.bvnMasked);
      setFeedback({
        type: "ok",
        text:
          customMessage ||
          (canVerifyKyc
            ? `Saved & synced verification status for ${payload.fullName}.`
            : overrides?.nextLifecycleStatus === "PENDING"
            ? "Credentials submitted for RN & Super Admin review. Your profile is now locked."
            : "Draft saved. You can keep editing until you tap Submit for Review."),
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not save profile credentials.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUnlockToDraft = async () => {
    const targetUid = targetProfile?.uid || targetProfile?.id;
    if (!targetUid || !isSuperAdminView) return;
    setSaving(true);
    setFeedback(null);
    try {
      await setDoc(
        doc(db, "users", targetUid),
        {
          verificationStatus: "DRAFT",
          onboardingUpdatedAt: new Date().toISOString(),
          onboardingReviewedBy: user?.fullName || auth.currentUser?.email || "Super Admin",
        },
        { merge: true }
      );
      await logAudit(
        user?.email || auth.currentUser?.email || "superadmin",
        "CAREGIVER_KYC_UNLOCKED",
        `Unlocked KYC profile back to DRAFT for ${fullName || targetProfile.email}`,
        targetProfile.branchId || "owerri"
      );
      setFeedback({
        type: "ok",
        text: `Unlocked ${fullName || targetProfile.email} back to DRAFT so they can update details.`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not unlock caregiver profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSelectedStaff = async () => {
    const targetUid = targetProfile?.uid || targetProfile?.id;
    const targetEmail = String(targetProfile?.email || "").toLowerCase().trim();
    if (!targetUid || !isSuperAdminView) return;
    if (
      targetEmail === "princewill.iwuoha@gmail.com" ||
      targetUid === user?.uid ||
      targetUid === "admin-1"
    ) {
      setFeedback({
        type: "err",
        text: "The primary Super Admin (CEO) account cannot be deleted.",
      });
      setConfirmDeleteStaff(false);
      return;
    }
    setDeletingStaff(true);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, "users", targetUid));
      const unameKey = String(targetProfile?.usernameKey || targetProfile?.username || "").toLowerCase().trim();
      const refCode = String(targetProfile?.referralCode || "").toUpperCase().trim();
      if (unameKey) await deleteDoc(doc(db, "usernames", unameKey)).catch(() => {});
      if (refCode) await deleteDoc(doc(db, "referralCodes", refCode)).catch(() => {});
      await deleteDoc(doc(db, "user_certifications", targetUid)).catch(() => {});
      await deleteDoc(doc(db, "academy_learner_plans", targetUid)).catch(() => {});

      let serverNote = "";
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        const res = await fetch(
          `/api/superadmin/users/${encodeURIComponent(targetUid)}?email=${encodeURIComponent(targetEmail)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${idToken}` },
          }
        ).catch(() => null);
        if (res && !res.ok) {
          const data = await res.json().catch(() => ({}));
          serverNote = ` (Server cleanup warning: ${data?.error || `HTTP ${res.status}`})`;
        }
      }
      await logAudit(
        user?.email || auth.currentUser?.email || "superadmin",
        "STAFF_RECORD_DELETED",
        `CEO / Super Admin permanently deleted profile: ${fullName || targetEmail} (${targetUid})`,
        targetProfile?.branchId || "owerri"
      ).catch(() => {});
      setConfirmDeleteStaff(false);
      setSelectedCgId("");
      setFeedback({
        type: "ok",
        text: `Removed ${fullName || targetEmail} from VACS records.${serverNote}`,
      });
    } catch (err: any) {
      setFeedback({
        type: "err",
        text: err?.message || "Could not delete this profile right now.",
      });
    } finally {
      setDeletingStaff(false);
    }
  };

  const completion = useMemo(() => computeKycCompletion(targetProfile || {}), [targetProfile]);
  const guarantorsLockedForCaregiver =
    effectiveRole === "CAREGIVER" &&
    (caregiverLocked || targetProfile?.guarantorStatus === "VERIFIED");

  const filteredCaregivers = useMemo(() => {
    return caregivers.filter((cg) => {
      const text = `${cg.fullName || ""} ${cg.email || ""} ${cg.stateLga || ""}`.toLowerCase();
      if (searchQuery && !text.includes(searchQuery.toLowerCase())) return false;
      const blockers = computeKycCompletion(cg).blockers;
      if (statusFilter === "PENDING") return blockers.length > 0;
      if (statusFilter === "VERIFIED") return blockers.length === 0;
      return true;
    });
  }, [caregivers, searchQuery, statusFilter]);

  if (!targetProfile) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
        <p className="text-sm text-slate-500 font-semibold">
          No staff profiles loaded yet.
        </p>
        {isSuperAdminView && (
          <Link to="/admin/superadmin/access?tab=users&action=add&role=CAREGIVER" className="inline-block">
            <Button className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 bg-[#212E61] text-white">
              <UserPlus size={14} />
              Add Staff Member
            </Button>
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#212E61] uppercase tracking-wider">
            Nigerian Caregiver KYC, Academic &amp; Bank Vault
          </p>
          <h2 className="text-2xl font-bold text-[#263044] tracking-tight mt-1 break-words">
            {isCoordinatorView
              ? `Read-Only Status: ${fullName || targetProfile.email}`
              : isDirectoryView
              ? `Inspect & Verify: ${fullName || targetProfile.email}`
              : "My Profile & Credentials"}
          </h2>
          <p className="text-sm text-[#667085] mt-1 break-words">
            {targetProfile?.role && String(targetProfile.role).toUpperCase() !== "CAREGIVER"
              ? formatStaffDirectoryRoleLabel(targetProfile)
              : formatCaregiverRank(rank)}{" "}
            · {stateLga} · KYC Completion{" "}
            <span className="font-mono font-bold text-[#263044] tabular-nums">
              {completion.pct}%
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdminView && (
            <Link to="/admin/superadmin/access?tab=users&action=add&role=CAREGIVER">
              <Button className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 bg-[#212E61] hover:bg-[#1A2550] text-white">
                <UserPlus size={14} />
                Add Staff
              </Button>
            </Link>
          )}
          <div className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#667085] flex items-center gap-2">
            <span>Profile:</span>
            <StatusTag status={profileLifecycleStatus} />
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#667085] flex items-center gap-2">
            <span>Guarantors:</span>
            <StatusTag status={guarantorStatus} />
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#667085] flex items-center gap-2">
            <span>NIN:</span>
            <StatusTag status={ninStatus} />
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] text-xs font-semibold text-[#667085] flex items-center gap-2">
            <span>BVN:</span>
            <StatusTag status={bvnStatus} />
          </div>
        </div>
      </div>

      {caregiverLocked && (
        <div className="p-4 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] flex items-start gap-3 text-sm text-[#263044]">
          <Lock size={18} className="text-[#212E61] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold">
              Profile Locked ({profileLifecycleStatus})
            </p>
            <p className="text-xs text-[#667085] mt-0.5">
              {profileLifecycleStatus === "VERIFIED"
                ? "Your details are Verified and locked for your protection. Ask Super Admin if you need to unlock them for an update."
                : "Your credentials are waiting for review and cannot be edited right now. Ask Super Admin if you need to unlock them back to Draft."}
            </p>
          </div>
        </div>
      )}

      {isCoordinatorView && (
        <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] flex items-start gap-3 text-sm text-[#92400E]">
          <Lock size={18} className="shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold">Branch Coordinator Read-Only Mode</p>
            <p className="text-xs mt-0.5">
              You can check verification statuses here. Sensitive numbers (NIN, BVN, and Bank Account) are masked, and only RN Supervisors or Super Admin can approve or edit KYC records.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center gap-2",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 size={18} className="shrink-0" />
          ) : (
            <ShieldAlert size={18} className="shrink-0" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}

      <div className={cn("grid grid-cols-1 gap-6", isDirectoryView ? "lg:grid-cols-12" : "")}>
        {/* Supervisor Staff Directory Sidebar */}
        {isDirectoryView && (
          <div className="lg:col-span-4 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-4 h-fit min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#263044]">
                  {isRnView ? "Caregiver KYC Directory" : "Staff & KYC Directory"}
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  {isCoordinatorView
                    ? "Select any staff member to check verification status."
                    : isRnView
                    ? "Select any PCA, HCA, or SCA to inspect or verify records."
                    : "Select any caregiver, RN supervisor, HR, head master, or coordinator to inspect or verify records."}
                </p>
              </div>
              {isSuperAdminView && (
                <Link to="/admin/superadmin/access?tab=users&action=add&role=CAREGIVER" className="shrink-0">
                  <Button type="button" size="sm" className="h-9 px-3 rounded-xl text-xs font-semibold gap-1.5 bg-[#212E61] text-white">
                    <UserPlus size={13} />
                    Add Staff
                  </Button>
                </Link>
              )}
            </div>

            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3 text-[#667085]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, LGA..."
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044] outline-none focus:border-[#212E61]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
              {(["ALL", "PENDING", "VERIFIED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={cn(
                    "flex-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[38px]",
                    statusFilter === f
                      ? "bg-white text-[#263044] shadow-sm"
                      : "text-[#667085] hover:text-[#263044]"
                  )}
                >
                  {f === "ALL" ? "All" : f === "PENDING" ? "Needs Review" : "Verified"}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {filteredCaregivers.map((cg) => {
                const stats = computeKycCompletion(cg);
                const selected = (targetProfile.id || targetProfile.uid) === (cg.id || cg.uid);
                return (
                  <button
                    key={cg.id}
                    type="button"
                    onClick={() => {
                      setSelectedCgId(cg.id);
                      setFeedback(null);
                    }}
                    className={cn(
                      "w-full text-left p-3.5 rounded-xl border transition-colors duration-150 cursor-pointer",
                      selected
                        ? "bg-[#212E61] text-white border-[#212E61]"
                        : "bg-[#F7F8FA] border-[#E6EAF0] hover:bg-white text-[#263044]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-sm font-bold truncate min-w-0">
                        {cg.fullName || cg.email}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-mono font-semibold tabular-nums shrink-0",
                          selected ? "text-white/90" : "text-[#667085]"
                        )}
                      >
                        {stats.pct}%
                      </span>
                    </div>
                    <p
                      className={cn(
                        "text-xs mt-1 break-words",
                        selected ? "text-white/80" : "text-[#667085]"
                      )}
                    >
                      {formatStaffDirectoryRoleLabel(cg)} ·{" "}
                      {stats.blockers.length === 0
                        ? "Fully Cleared"
                        : `${stats.blockers.length} pending: ${stats.blockers.join(", ")}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main 5-Tab KYC Workspace */}
        <div
          className={cn(
            "bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-6 min-w-0",
            isDirectoryView ? "lg:col-span-8" : ""
          )}
        >
          {/* Tab Switcher */}
          <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    "flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap",
                    activeTab === t.id
                      ? "bg-[#212E61] text-white shadow-sm"
                      : "text-[#667085] hover:text-[#263044] hover:bg-white/70"
                  )}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: PERSONAL & RANK */}
          {activeTab === "personal" && (
            <div className="space-y-6">
              {/* Digital Staff ID Card */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#212E61] uppercase tracking-wider">
                  Digital VACS Staff ID Card
                </p>
                <DigitalStaffIdCard user={targetProfile} />
              </div>

              {/* Staff Photo Uploader (1:1 Webp Compression & Approval Gate) */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#212E61] uppercase tracking-wider">
                  Staff Profile Photo &amp; Selfie Capture
                </p>
                <StaffPhotoUploader
                  user={targetProfile}
                  onPhotoUpdated={(newUrl) => {
                    setPassportPhotoUrl(newUrl);
                  }}
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-[#E6EAF0]">
                <div className="w-20 h-20 rounded-2xl bg-[#212E61] text-white flex items-center justify-center font-bold text-3xl overflow-hidden border border-[#E6EAF0] shrink-0">
                  {passportPhotoUrl ? (
                    <img
                      src={passportPhotoUrl}
                      alt={`${fullName} passport`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (fullName || "V")[0]
                  )}
                </div>
                <div className="flex-1 space-y-2 min-w-0">
                  <p className="text-sm font-bold text-[#263044]">Passport Photograph</p>
                  <p className="text-xs text-[#667085] break-words">
                    {passportFileName
                      ? `Uploaded: ${passportFileName}`
                      : "Upload a recent clear headshot for your VACS ID badge."}
                  </p>
                  {canEditFields && (
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F1F5F9] hover:bg-slate-200 text-xs font-semibold text-[#263044] cursor-pointer">
                      <Upload size={14} />
                      <span>Select Passport Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePassportUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    disabled={!canEditFields}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    disabled={!canEditFields}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g., +234 803 123 4567"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                  />
                </div>
                <div className="md:col-span-2">
                  <NigeriaLocationSelector
                    compact
                    disabled={!canEditFields}
                    value={stateLga}
                    onChange={setStateLga}
                    label="Region, State & Area (LGA)"
                  />
                </div>
                {String(targetProfile?.role || "CAREGIVER").toUpperCase() === "CAREGIVER" ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Caregiver Rank
                    </label>
                    <select
                      value={rank}
                      disabled={!canVerifyKyc && (Boolean(targetProfile.rank) || !canEditFields)}
                      onChange={(e) => setRank(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                    >
                      {rank &&
                        ![
                          "Personal Care Assistant (PCA)",
                          "Home Care Assistant (HCA)",
                          "Senior Care Assistant I (SCA I)",
                          "Senior Care Assistant II (SCA II)",
                        ].includes(rank) && <option value={rank}>{rank}</option>}
                      <option value="Personal Care Assistant (PCA)">Personal Care Assistant (PCA)</option>
                      <option value="Home Care Assistant (HCA)">Home Care Assistant (HCA)</option>
                      <option value="Senior Care Assistant I (SCA I)">Senior Care Assistant I (SCA I)</option>
                      <option value="Senior Care Assistant II (SCA II)">Senior Care Assistant II (SCA II)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Staff Title / Clearance
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdminView}
                      value={rank}
                      onChange={(e) => setRank(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                    />
                  </div>
                )}
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    disabled={!canEditFields}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House number, street, area"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                  />
                </div>
                {isDirectoryView && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Dispatched By (Dispatch Desk / RN Supervisor)
                    </label>
                    <input
                      type="text"
                      disabled={!canVerifyKyc}
                      value={dispatchedBy}
                      onChange={(e) => setDispatchedBy(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BANK VAULT */}
          {activeTab === "bank" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#263044]">Nigerian Payout Bank Account</h3>
                  <p className="text-sm text-[#667085]">
                    {isRnView
                      ? "Bank account details are read-only for RN Supervisors; Super Admin handles payout edits."
                      : "Used for weekly/monthly caregiver stipends and transport allowances."}
                  </p>
                </div>
                <StatusTag status={bankStatus} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Bank Name
                  </label>
                  <select
                    disabled={!canEditBankDetails}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                  >
                    {bankName && !NIGERIAN_BANKS.includes(bankName) && (
                      <option value={bankName}>{bankName}</option>
                    )}
                    {NIGERIAN_BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    10-Digit NUBAN Account Number
                  </label>
                  <input
                    type="text"
                    disabled={!canEditBankDetails}
                    maxLength={10}
                    inputMode="numeric"
                    value={isCoordinatorView ? maskLast4(accountNumber) : accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="0123456789"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                    Account Name
                  </label>
                  <input
                    type="text"
                    disabled={!canEditBankDetails}
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Matches your NIN/BVN name"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044] disabled:opacity-70"
                  />
                </div>
              </div>

              {isSuperAdminView && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    onClick={() => {
                      setBankStatus("VERIFIED");
                      handleSave({ bankStatus: "VERIFIED" }, "Bank account marked VERIFIED.");
                    }}
                    className="h-10 rounded-xl text-xs font-semibold"
                  >
                    Verify Bank Account
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setBankStatus("REJECTED");
                      handleSave({ bankStatus: "REJECTED" }, "Bank account flagged for correction.");
                    }}
                    className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: IDENTITY (NIN & BVN) */}
          {activeTab === "identity" && (
            <div className="space-y-6">
              {/* NIN Block */}
              <div className="p-4 sm:p-5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[#263044]">
                      National Identification Number (NIN)
                    </h4>
                    <p className="text-xs text-[#667085]">11-digit NIMC number + NIN slip upload.</p>
                  </div>
                  <StatusTag status={ninStatus} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      11-Digit NIN
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      maxLength={11}
                      inputMode="numeric"
                      value={isCoordinatorView ? maskLast4(nin) : nin}
                      onChange={(e) => setNin(e.target.value.replace(/\D/g, ""))}
                      placeholder="48291038472"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      NIN Slip / Document
                    </label>
                    <label
                      className={cn(
                        "flex items-center justify-between h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]",
                        canEditFields ? "cursor-pointer hover:border-[#212E61]" : "opacity-70"
                      )}
                    >
                      <span className="truncate">{ninSlipName || "Upload NIN slip (PDF/JPG)"}</span>
                      <Upload size={15} className="shrink-0 ml-2 text-[#212E61]" />
                      {canEditFields && (
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={(e) => setNinSlipName(e.target.files?.[0]?.name || ninSlipName)}
                          className="hidden"
                        />
                      )}
                    </label>
                  </div>
                </div>

                {canVerifyKyc && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setNinStatus("VERIFIED");
                        handleSave({ ninStatus: "VERIFIED" }, "NIN verified.");
                      }}
                      className="h-10 rounded-xl text-xs font-semibold"
                    >
                      Verify NIN
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setNinStatus("REJECTED");
                        handleSave({ ninStatus: "REJECTED" }, "NIN marked REJECTED.");
                      }}
                      className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                    >
                      Reject NIN
                    </Button>
                  </div>
                )}
              </div>

              {/* BVN Block */}
              <div className="p-4 sm:p-5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[#263044]">
                      Bank Verification Number (BVN)
                    </h4>
                    <p className="text-xs text-[#667085]">
                      Masked automatically after saving ({bvnMasked || "Not saved yet"}) for security.
                    </p>
                  </div>
                  <StatusTag status={bvnStatus} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {!isCoordinatorView && (
                    <div>
                      <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                        Enter 11-Digit BVN {bvnMasked ? "(Update)" : ""}
                      </label>
                      <input
                        type="password"
                        disabled={!canEditFields}
                        maxLength={11}
                        inputMode="numeric"
                        value={bvnInput}
                        onChange={(e) => setBvnInput(e.target.value.replace(/\D/g, ""))}
                        placeholder={bvnMasked || "22190483912"}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                      />
                    </div>
                  )}
                  <div className={isCoordinatorView ? "md:col-span-2" : ""}>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Stored Masked Reference
                    </label>
                    <div className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F1F5F9] flex items-center text-sm font-mono font-bold text-[#263044] tabular-nums">
                      {bvnMasked || "No BVN saved"}
                    </div>
                  </div>
                </div>

                {canVerifyKyc && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setBvnStatus("VERIFIED");
                        handleSave({ bvnStatus: "VERIFIED" }, "BVN verified.");
                      }}
                      className="h-10 rounded-xl text-xs font-semibold"
                    >
                      Verify BVN
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBvnStatus("REJECTED");
                        handleSave({ bvnStatus: "REJECTED" }, "BVN marked REJECTED.");
                      }}
                      className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                    >
                      Reject BVN
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: ACADEMICS (O'LEVEL & JAMB) */}
          {activeTab === "academics" && (
            <div className="space-y-6">
              {/* O'Level */}
              <div className="p-4 sm:p-5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[#263044]">
                      O&apos;Level Result (WAEC / NECO / NABTEB)
                    </h4>
                    <p className="text-xs text-[#667085]">
                      Include key grades (English, Maths, Biology/Health Science).
                    </p>
                  </div>
                  <StatusTag status={oLevelStatus} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Exam Body
                    </label>
                    <select
                      disabled={!canEditFields}
                      value={oLevelBody}
                      onChange={(e) => setOLevelBody(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-semibold text-[#263044] disabled:opacity-70"
                    >
                      {oLevelBody && !["WAEC", "NECO", "NABTEB"].includes(oLevelBody) && (
                        <option value={oLevelBody}>{oLevelBody}</option>
                      )}
                      <option value="WAEC">WAEC</option>
                      <option value="NECO">NECO</option>
                      <option value="NABTEB">NABTEB</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Exam Year
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      maxLength={4}
                      value={oLevelYear}
                      onChange={(e) => setOLevelYear(e.target.value)}
                      placeholder="2019"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Exam Number
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      value={oLevelExamNumber}
                      onChange={(e) => setOLevelExamNumber(e.target.value)}
                      placeholder="4250918273"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Key Grades Summary
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      value={oLevelGrades}
                      onChange={(e) => setOLevelGrades(e.target.value)}
                      placeholder="English (B3), Maths (C4), Biology (B2)"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-semibold text-[#263044] disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Result Certificate
                    </label>
                    <label
                      className={cn(
                        "flex items-center justify-between h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]",
                        canEditFields ? "cursor-pointer" : "opacity-70"
                      )}
                    >
                      <span className="truncate">{oLevelCertName || "Upload Result"}</span>
                      <Upload size={15} className="shrink-0 ml-1 text-[#212E61]" />
                      {canEditFields && (
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={(e) =>
                            setOLevelCertName(e.target.files?.[0]?.name || oLevelCertName)
                          }
                          className="hidden"
                        />
                      )}
                    </label>
                  </div>
                </div>

                {canVerifyKyc && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setOLevelStatus("VERIFIED");
                        handleSave({ oLevelStatus: "VERIFIED" }, "O'Level verified.");
                      }}
                      className="h-10 rounded-xl text-xs font-semibold"
                    >
                      Verify O&apos;Level
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setOLevelStatus("REJECTED");
                        handleSave({ oLevelStatus: "REJECTED" }, "O'Level rejected.");
                      }}
                      className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                    >
                      Reject O&apos;Level
                    </Button>
                  </div>
                )}
              </div>

              {/* JAMB */}
              <div className="p-4 sm:p-5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-base font-bold text-[#263044]">JAMB UTME Result</h4>
                    <p className="text-xs text-[#667085]">
                      Registration number, exam year, UTME score, and slip upload.
                    </p>
                  </div>
                  <StatusTag status={jambStatus} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      JAMB Registration Number
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      value={jambReg}
                      onChange={(e) => setJambReg(e.target.value.toUpperCase())}
                      placeholder="202091847215CA"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      Exam Year
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      maxLength={4}
                      value={jambYear}
                      onChange={(e) => setJambYear(e.target.value)}
                      placeholder="2020"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                      UTME Score
                    </label>
                    <input
                      type="text"
                      disabled={!canEditFields}
                      maxLength={3}
                      value={jambScore}
                      onChange={(e) => setJambScore(e.target.value.replace(/\D/g, ""))}
                      placeholder="248"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-mono font-bold text-[#263044] tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label
                      className={cn(
                        "flex items-center justify-between h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-xs font-semibold text-[#263044]",
                        canEditFields ? "cursor-pointer" : "opacity-70"
                      )}
                    >
                      <span className="truncate">
                        {jambSlipName || "Upload JAMB Original Result Slip (PDF/JPG)"}
                      </span>
                      <Upload size={15} className="shrink-0 ml-2 text-[#212E61]" />
                      {canEditFields && (
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={(e) =>
                            setJambSlipName(e.target.files?.[0]?.name || jambSlipName)
                          }
                          className="hidden"
                        />
                      )}
                    </label>
                  </div>
                </div>

                {canVerifyKyc && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setJambStatus("VERIFIED");
                        handleSave({ jambStatus: "VERIFIED" }, "JAMB result verified.");
                      }}
                      className="h-10 rounded-xl text-xs font-semibold"
                    >
                      Verify JAMB
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setJambStatus("REJECTED");
                        handleSave({ jambStatus: "REJECTED" }, "JAMB result rejected.");
                      }}
                      className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                    >
                      Reject JAMB
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: GUARANTORS */}
          {activeTab === "guarantors" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#263044]">
                    Two Nigerian Guarantors
                  </h3>
                  <p className="text-sm text-[#667085]">
                    {guarantorsLockedForCaregiver
                      ? "Guarantors are locked right now. Contact Super Admin if you need to unlock your profile."
                      : "Submitting updates Guarantors status on your Overview card automatically."}
                  </p>
                </div>
                <StatusTag status={guarantorStatus} />
              </div>

              {guarantorsLockedForCaregiver && (
                <div className="p-3.5 rounded-xl bg-[#D1FAE5] border border-[#A7F3D0] text-sm font-semibold text-[#065F46] flex items-center gap-2">
                  <Lock size={16} className="shrink-0" />
                  <span>Guarantor records are read-only while {profileLifecycleStatus}.</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { title: "Guarantor 1 (Primary)", state: g1, setter: setG1 },
                  { title: "Guarantor 2 (Secondary)", state: g2, setter: setG2 },
                ].map((block) => (
                  <div
                    key={block.title}
                    className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#263044] uppercase tracking-wider">
                      {block.title}
                    </p>
                    <input
                      type="text"
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.fullName}
                      onChange={(e) =>
                        block.setter({ ...block.state, fullName: e.target.value })
                      }
                      placeholder="Full Name"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    />
                    <input
                      type="text"
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.phone}
                      onChange={(e) => block.setter({ ...block.state, phone: e.target.value })}
                      placeholder="Phone Number (+234...)"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    />
                    <input
                      type="text"
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.occupation || ""}
                      onChange={(e) =>
                        block.setter({ ...block.state, occupation: e.target.value })
                      }
                      placeholder="Occupation / Workplace"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    />
                    <input
                      type="text"
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.relationship}
                      onChange={(e) =>
                        block.setter({ ...block.state, relationship: e.target.value })
                      }
                      placeholder="Relationship (e.g. Uncle, Pastor, Employer)"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    />
                    <input
                      type="text"
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.address}
                      onChange={(e) =>
                        block.setter({ ...block.state, address: e.target.value })
                      }
                      placeholder="Home or Office Address"
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    />
                    <select
                      disabled={!canEditFields || guarantorsLockedForCaregiver}
                      value={block.state.idType || GUARANTOR_ID_TYPES[0]}
                      onChange={(e) =>
                        block.setter({ ...block.state, idType: e.target.value })
                      }
                      className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044] disabled:opacity-70"
                    >
                      {block.state.idType && !GUARANTOR_ID_TYPES.includes(block.state.idType) && (
                        <option value={block.state.idType}>ID: {block.state.idType}</option>
                      )}
                      {GUARANTOR_ID_TYPES.map((idType) => (
                        <option key={idType} value={idType}>
                          ID: {idType}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {canVerifyKyc && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    onClick={() => {
                      setGuarantorStatus("VERIFIED");
                      handleSave(
                        { guarantorStatus: "VERIFIED" },
                        "Guarantors marked VERIFIED. Overview badge updated."
                      );
                    }}
                    className="h-10 rounded-xl text-xs font-semibold"
                  >
                    Verify Guarantors
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setGuarantorStatus("PENDING");
                      handleSave({ guarantorStatus: "PENDING" }, "Guarantors set back to PENDING.");
                    }}
                    className="h-10 border-[#FDE68A] text-[#92400E] rounded-xl text-xs font-semibold"
                  >
                    Mark Pending
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setGuarantorStatus("REJECTED");
                      handleSave({ guarantorStatus: "REJECTED" }, "Guarantors marked REJECTED.");
                    }}
                    className="h-10 border-[#FECACA] text-[#991B1B] rounded-xl text-xs font-semibold"
                  >
                    Reject Guarantors
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Supervisor Note + Save Action Bar */}
          {canVerifyKyc && (
            <div className="pt-4 border-t border-[#E6EAF0]">
              <label className="block text-xs font-semibold text-[#667085] mb-1.5">
                Supervisor Verification Notes
              </label>
              <input
                type="text"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Optional note visible on staff review record..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
              />
            </div>
          )}

          <div className="pt-4 border-t border-[#E6EAF0] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-medium text-[#667085] flex items-center gap-2">
              <FileCheck size={16} className="text-[#212E61] shrink-0" />
              <span className="tabular-nums">
                {completion.completedCount} of {completion.totalCount} credential sections filled
              </span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {isSuperAdminView && profileLifecycleStatus !== "DRAFT" && (
                <Button
                  type="button"
                  disabled={saving}
                  variant="outline"
                  onClick={handleUnlockToDraft}
                  className="h-11 px-4 rounded-xl text-sm font-semibold border-[#FDE68A] text-[#92400E] bg-[#FEF3C7]/50 hover:bg-[#FEF3C7] gap-2"
                >
                  <Unlock size={15} />
                  Unlock Profile to Draft
                </Button>
              )}

              {canVerifyKyc && (
                <Button
                  type="button"
                  disabled={saving}
                  variant="success"
                  onClick={() => {
                    setNinStatus("VERIFIED");
                    setBvnStatus("VERIFIED");
                    setOLevelStatus("VERIFIED");
                    setJambStatus("VERIFIED");
                    if (isSuperAdminView) {
                      setBankStatus("VERIFIED");
                    }
                    setGuarantorStatus("VERIFIED");
                    handleSave(
                      {
                        ninStatus: "VERIFIED",
                        bvnStatus: "VERIFIED",
                        oLevelStatus: "VERIFIED",
                        jambStatus: "VERIFIED",
                        ...(isSuperAdminView ? { bankStatus: "VERIFIED" } : {}),
                        guarantorStatus: "VERIFIED",
                        nextLifecycleStatus: "VERIFIED",
                      },
                      `All Nigerian KYC & Guarantor items verified for ${fullName}.`
                    );
                  }}
                  className="h-11 px-5 rounded-xl text-sm font-semibold gap-2"
                >
                  <Award size={16} />
                  Verify All KYC &amp; Guarantors
                </Button>
              )}

              {canVerifyKyc && (
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave()}
                  className="h-11 px-6 rounded-xl text-sm font-semibold"
                >
                  {saving ? "Saving..." : "Save Profile Changes"}
                </Button>
              )}

              {isSuperAdminView &&
                isDirectoryView &&
                !targetProfile?.isSuper &&
                String(targetProfile?.email || "").toLowerCase().trim() !==
                  "princewill.iwuoha@gmail.com" && (
                  confirmDeleteStaff ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={deletingStaff}
                        onClick={handleDeleteSelectedStaff}
                        className="h-11 px-4 rounded-xl text-xs font-semibold bg-[#991B1B] hover:bg-[#7F1D1D] text-white border-none gap-1.5"
                      >
                        <Trash2 size={14} />
                        {deletingStaff ? "Deleting..." : "Confirm Delete Staff"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={deletingStaff}
                        onClick={() => setConfirmDeleteStaff(false)}
                        className="h-11 px-3.5 rounded-xl text-xs font-semibold"
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving || deletingStaff}
                      onClick={() => setConfirmDeleteStaff(true)}
                      className="h-11 px-4 rounded-xl text-xs font-semibold border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] gap-1.5"
                    >
                      <Trash2 size={14} />
                      Delete Staff
                    </Button>
                  )
                )}

              {effectiveRole === "CAREGIVER" && !caregiverLocked && (
                <>
                  <Button
                    type="button"
                    disabled={saving}
                    variant="outline"
                    onClick={() =>
                      handleSave(
                        { nextLifecycleStatus: "DRAFT" },
                        "Saved as Draft. You can update details anytime before submitting."
                      )
                    }
                    className="h-11 px-5 rounded-xl text-sm font-semibold border-[#CBD5E1]"
                  >
                    {saving ? "Saving..." : "Save Draft"}
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      handleSave(
                        { nextLifecycleStatus: "PENDING" },
                        "Submitted for review. Your details are now locked while awaiting verification."
                      )
                    }
                    className="h-11 px-6 rounded-xl text-sm font-semibold"
                  >
                    {saving ? "Submitting..." : "Submit for Review"}
                  </Button>
                </>
              )}

              {effectiveRole === "CAREGIVER" && caregiverLocked && (
                <span className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-[#F1F5F9] border border-[#E6EAF0] text-xs font-semibold text-[#667085]">
                  <Lock size={14} />
                  Locked ({profileLifecycleStatus})
                </span>
              )}

              {isCoordinatorView && (
                <span className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-[#F1F5F9] border border-[#E6EAF0] text-xs font-semibold text-[#667085]">
                  <Lock size={14} />
                  Coordinator Read-Only View
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
