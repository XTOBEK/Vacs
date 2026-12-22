import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import { WalletEngine, WalletEngineError } from "./walletEngine";
import {
  formatKoboAsNaira,
  parseNairaToKobo,
  type PaymentGatewayKind,
  type WalletType,
} from "../src/lib/serviceCredits";
import {
  ACADEMY_TIERS,
  EXAM_RETAKE_PENALTY_NGN,
  FULL_PROGRAM_TUITION_NGN,
  type AcademyTierId,
} from "../src/lib/academyTieredCurriculum";
import type { RateCardConfig } from "../src/lib/vacsTypes";

export interface RouteActor {
  uid: string;
  email: string;
  role: string;
  isSuper: boolean;
  assignedState: string;
  branchId: string;
  fullName: string;
}

export interface WalletRoutesDeps {
  app: Express;
  db: any;
  engine: WalletEngine;
  resolveActor: (req: Request) => Promise<RouteActor | null>;
  resolveFamilyScopeIds: (
    uid: string,
    email?: string | null
  ) => {
    managerIds: string[];
    beneficiaryIds: string[];
    canManageWalletIds: string[];
  };
  unlockAcademyItemFromWallet: (params: {
    userId: string;
    itemType: "COURSE" | "TIER" | "EXAM_RETAKE" | "PRACTICAL_CARRYOVER";
    itemId: string;
    amountNgn: number;
    reference: string;
    studyPace?: string;
  }) => Promise<any>;
  getRateCard: () => RateCardConfig;
  getGatewayConfigStatus: () => {
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
  };
}

function sendEngineError(res: Response, err: unknown) {
  if (err instanceof WalletEngineError) {
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  const msg = err instanceof Error ? err.message : "Unexpected wallet error.";
  return res.status(400).json({ error: "WALLET_REQUEST_FAILED", message: msg });
}

function normalizeRoleUpper(actor: RouteActor): string {
  if (actor.isSuper) return "SUPERADMIN";
  return String(actor.role || "").toUpperCase().trim();
}

function isCareClientRole(role: string): boolean {
  return [
    "CLIENT",
    "PATIENT",
    "FAMILY_CARE_MANAGER",
    "CARE_RECIPIENT",
  ].includes(role);
}

function isStudentOrPublicAcademyRole(role: string): boolean {
  return ["ACADEMY_STUDENT", "CAREGIVER", "RN", "ADMIN", "COORDINATOR", "HR", "HM", "SUPERADMIN"].includes(role);
}

export function registerWalletRoutes(deps: WalletRoutesDeps): void {
  const { app, db, engine, resolveActor, resolveFamilyScopeIds, unlockAcademyItemFromWallet, getRateCard, getGatewayConfigStatus } = deps;

  /* ========================================================================
     1. CLIENT / FAMILY CARE WALLET ENDPOINTS
     ======================================================================== */
  app.get("/api/wallets/care", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);

      // Strictly block ACADEMY_STUDENT, COORDINATOR, RN, CAREGIVER from Care Wallet balances/history
      if (role !== "SUPERADMIN" && !isCareClientRole(role)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message:
            role === "COORDINATOR" || role === "ADMIN" || role === "RN"
              ? "Coordinators and RN Supervisors only have read-only status access (FUNDED / UNDERFUNDED / PAUSED)."
              : "Your role does not have Care Wallet access.",
        });
      }

      const requestedOwnerUid = String(req.query.ownerUid || actor.uid).trim();
      let targetOwnerUid = actor.uid;
      let canMutateCareWallet = true;

      if (requestedOwnerUid !== actor.uid) {
        if (role === "SUPERADMIN") {
          targetOwnerUid = requestedOwnerUid;
        } else {
          const scope = resolveFamilyScopeIds(actor.uid, actor.email);
          if (!scope.managerIds.includes(requestedOwnerUid)) {
            return res.status(403).json({
              error: "CROSS_FAMILY_FORBIDDEN",
              message: "You cannot view another family's Care Wallet.",
            });
          }
          targetOwnerUid = requestedOwnerUid;
          canMutateCareWallet = scope.canManageWalletIds.includes(requestedOwnerUid);
        }
      } else if (role === "CARE_RECIPIENT") {
        // Check if recipient is read-only or primary owner
        const scope = resolveFamilyScopeIds(actor.uid, actor.email);
        if (scope.managerIds.length > 0 && !scope.canManageWalletIds.includes(actor.uid)) {
          canMutateCareWallet = false;
        }
      }

      const wallet = engine.getOrCreateWallet({
        ownerUid: targetOwnerUid,
        walletType: "CARE",
        ownerRole: role === "SUPERADMIN" ? "CLIENT" : role,
        ownerName: targetOwnerUid === actor.uid ? actor.fullName : undefined,
        ownerEmail: targetOwnerUid === actor.uid ? actor.email : undefined,
      });

      const transactions = engine.listTransactions({
        walletId: wallet.walletId,
        limit: 200,
      });
      const pauses = engine.listCarePauses(targetOwnerUid);
      const bankReviews = engine.listBankTransferReviews({
        ownerUid: targetOwnerUid,
        walletType: "CARE",
      });
      const refunds = engine.listRefundRequests({ ownerUid: targetOwnerUid }).filter(
        (r) => r.walletType === "CARE"
      );
      const policy = engine.getActivePolicy();
      const gateways = getGatewayConfigStatus();

      return res.json({
        wallet,
        transactions,
        pauses,
        bankReviews,
        refunds,
        policy,
        gateways,
        gatewayStatus: gateways,
        canManageWallet: canMutateCareWallet,
        canMutateCareWallet,
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     2. PUBLIC STUDENT ACADEMY WALLET ENDPOINTS
     ======================================================================== */
  app.get("/api/wallets/academy", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);

      if (role !== "SUPERADMIN" && isCareClientRole(role)) {
        return res.status(403).json({
          error: "WALLET_TYPE_FORBIDDEN",
          message: "Client Care accounts cannot access Student Academy Wallets.",
        });
      }
      if (!isStudentOrPublicAcademyRole(role)) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Academy Wallet access denied." });
      }

      const requestedOwnerUid = String(req.query.ownerUid || actor.uid).trim();
      if (requestedOwnerUid !== actor.uid && role !== "SUPERADMIN") {
        return res.status(403).json({
          error: "CROSS_STUDENT_FORBIDDEN",
          message: "You can only access your own Academy Wallet.",
        });
      }

      const certRow = db
        .prepare("SELECT user_type FROM user_certifications WHERE user_id = ? LIMIT 1")
        .get(requestedOwnerUid) as any;
      const isInternalStaff =
        role !== "ACADEMY_STUDENT" &&
        (String(certRow?.user_type || "").toUpperCase() === "STAFF" ||
          ["CAREGIVER", "RN", "ADMIN", "COORDINATOR", "HR", "HM"].includes(role));

      const wallet = engine.getOrCreateWallet({
        ownerUid: requestedOwnerUid,
        walletType: "ACADEMY",
        ownerRole: role,
        ownerName: requestedOwnerUid === actor.uid ? actor.fullName : undefined,
        ownerEmail: requestedOwnerUid === actor.uid ? actor.email : undefined,
      });
      const transactions = engine.listTransactions({
        walletId: wallet.walletId,
        limit: 200,
      });
      const bankReviews = engine.listBankTransferReviews({
        ownerUid: requestedOwnerUid,
        walletType: "ACADEMY",
      });
      const refunds = engine.listRefundRequests({ ownerUid: requestedOwnerUid }).filter(
        (r) => r.walletType === "ACADEMY"
      );
      const charges = db
        .prepare("SELECT * FROM academy_wallet_charges WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
        .all(requestedOwnerUid);
      const gateways = getGatewayConfigStatus();

      return res.json({
        wallet,
        transactions,
        bankReviews,
        refunds,
        charges,
        isInternalStaff,
        internalStaffExempt: isInternalStaff,
        gateways,
        gatewayStatus: gateways,
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/wallets/academy/pay", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      if (isCareClientRole(role)) {
        return res.status(403).json({
          error: "CROSS_WALLET_FORBIDDEN",
          message: "Care Wallet funds cannot be used for Academy tuition.",
        });
      }

      const itemType = String(req.body?.itemType || "TIER").toUpperCase() as
        | "COURSE"
        | "TIER"
        | "EXAM_RETAKE"
        | "PRACTICAL_CARRYOVER";
      const itemId = String(req.body?.itemId || "").trim();
      const studyPace = req.body?.studyPace ? String(req.body.studyPace) : undefined;
      if (!["COURSE", "TIER", "EXAM_RETAKE", "PRACTICAL_CARRYOVER"].includes(itemType) || !itemId) {
        return res.status(400).json({ error: "INVALID_ITEM", message: "Valid itemType and itemId are required." });
      }

      const certRow = db
        .prepare("SELECT user_type FROM user_certifications WHERE user_id = ? LIMIT 1")
        .get(actor.uid) as any;
      const isInternalStaff =
        role !== "ACADEMY_STUDENT" &&
        (String(certRow?.user_type || "").toUpperCase() === "STAFF" ||
          ["CAREGIVER", "RN", "ADMIN", "COORDINATOR", "HR", "HM"].includes(role));

      // Authoritative catalogue lookup on backend — never trust browser amount!
      let itemTitle = "";
      let amountNgn = 0;

      if (itemType === "TIER") {
        if (itemId === "FULL_PROGRAM") {
          itemTitle = "Full 4-Level VACS Academy Program (PCA → SCA II)";
          amountNgn = FULL_PROGRAM_TUITION_NGN;
        } else {
          const tier = ACADEMY_TIERS.find((t) => t.tierId === itemId);
          if (!tier) {
            return res.status(404).json({ error: "TIER_NOT_FOUND", message: "Requested Academy tier not found." });
          }
          itemTitle = tier.title;
          amountNgn = tier.publicTuitionNgn;
        }
      } else if (itemType === "COURSE") {
        const courseRow = db
          .prepare("SELECT * FROM academy_courses_tiered WHERE id = ? LIMIT 1")
          .get(itemId) as any;
        if (courseRow) {
          const tier = ACADEMY_TIERS.find((t) => t.tierId === courseRow.tier_id);
          itemTitle = String(courseRow.title || itemId);
          amountNgn = Number(courseRow.fee_ngn || tier?.publicTuitionNgn || 35000);
        } else {
          const tier = ACADEMY_TIERS.find((t) => t.tierId === itemId);
          if (!tier) {
            return res.status(404).json({ error: "COURSE_NOT_FOUND", message: "Course not found in VACS catalogue." });
          }
          itemTitle = tier.title;
          amountNgn = tier.publicTuitionNgn;
        }
      } else if (itemType === "EXAM_RETAKE") {
        itemTitle = "Academy Examination Retake Fee";
        amountNgn = EXAM_RETAKE_PENALTY_NGN;
      } else {
        // PRACTICAL_CARRYOVER — verified catalogue schedule
        const carryoverFeeMap: Record<string, { title: string; ngn: number }> = {
          "CARRYOVER-PRACTICAL-STANDARD": {
            title: "Practical Training Carryover Session",
            ngn: 10000,
          },
          "CARRYOVER-COORDINATOR-LOGISTICS": {
            title: "Coordinator Logistics & Operations Track Carryover",
            ngn: 15000,
          },
        };
        const chosen = carryoverFeeMap[itemId] || carryoverFeeMap["CARRYOVER-PRACTICAL-STANDARD"];
        itemTitle = chosen.title;
        amountNgn = chosen.ngn;
      }

      const amountKobo = parseNairaToKobo(amountNgn);
      const result = await engine.processAcademyWalletCharge({
        userId: actor.uid,
        ownerRole: role,
        ownerName: actor.fullName,
        ownerEmail: actor.email,
        isInternalStaff,
        itemType,
        itemId,
        itemTitle,
        amountKobo,
        actorUid: actor.uid,
        actorEmail: actor.email,
      });

      const updatedCert = await unlockAcademyItemFromWallet({
        userId: actor.uid,
        itemType,
        itemId,
        amountNgn: result.staffExempt ? 0 : amountNgn,
        reference: result.transaction?.transactionId || `STAFF-WAIVER-${itemId}`,
        studyPace,
      });

      return res.json({
        success: true,
        ...result,
        certification: updatedCert,
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     3. GATEWAY TOP-UP INITIALIZATION, VERIFICATION & BANK TRANSFER QUEUE
     ======================================================================== */
  app.post("/api/wallets/topup/initialize", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      const walletType = String(req.body?.walletType || "").toUpperCase() as WalletType;
      const gateway = String(req.body?.gateway || "PAYSTACK").toUpperCase() as PaymentGatewayKind;
      const amountInput = req.body?.amountNgn ?? req.body?.amount;
      const ownerUid = String(req.body?.ownerUid || actor.uid).trim();

      if (walletType !== "CARE" && walletType !== "ACADEMY") {
        return res.status(400).json({ error: "INVALID_WALLET_TYPE", message: "walletType must be CARE or ACADEMY." });
      }
      if (walletType === "CARE") {
        if (role !== "SUPERADMIN" && !isCareClientRole(role)) {
          return res.status(403).json({ error: "FORBIDDEN", message: "Only Care clients can fund a Care Wallet." });
        }
        if (ownerUid !== actor.uid && role !== "SUPERADMIN") {
          const scope = resolveFamilyScopeIds(actor.uid, actor.email);
          if (!scope.canManageWalletIds.includes(ownerUid)) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Not authorized to fund this Care Wallet." });
          }
        }
      } else {
        if (isCareClientRole(role)) {
          return res.status(403).json({ error: "WALLET_TYPE_FORBIDDEN", message: "Care clients cannot fund an Academy Wallet." });
        }
        if (ownerUid !== actor.uid && role !== "SUPERADMIN") {
          return res.status(403).json({ error: "FORBIDDEN", message: "You can only fund your own Academy Wallet." });
        }
      }

      const amountKobo = parseNairaToKobo(amountInput);
      const amountNgn = amountKobo / 100;
      const { wallet, intent } = engine.createPaymentIntent({
        ownerUid,
        ownerRole: role,
        ownerName: actor.fullName,
        ownerEmail: actor.email,
        walletType,
        amountKobo,
        gateway,
      });

      const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
      const flwSecret = String(process.env.FLUTTERWAVE_SECRET_KEY || "").trim();
      const origin = req.headers.origin || process.env.APP_URL || "https://visitingangels.com.ng";
      const returnPath = walletType === "CARE" ? "/portal/client/billing" : "/portal/student/tuition";

      if (gateway === "PAYSTACK" && paystackSecret) {
        const psRes = await fetch("https://api.paystack.co/transaction/initialize", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${paystackSecret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: actor.email || `${ownerUid}@visitingangels.com.ng`,
            amount: amountKobo,
            currency: "NGN",
            reference: intent.reference,
            callback_url: `${origin}/callback?returnPath=${encodeURIComponent(returnPath)}&walletRef=${encodeURIComponent(intent.reference)}`,
            metadata: {
              walletId: wallet.walletId,
              ownerUid,
              walletType,
              intentId: intent.intent_id,
            },
          }),
        });
        const psData = (await psRes.json()) as any;
        if (!psRes.ok || !psData?.status || !psData?.data?.authorization_url) {
          return res.status(502).json({
            error: "PAYSTACK_INIT_FAILED",
            message: psData?.message || "Paystack gateway could not initialize checkout.",
          });
        }
        return res.json({
          success: true,
          gatewayConfigured: true,
          mode: "PAYSTACK_LIVE",
          authorizationUrl: psData.data.authorization_url,
          reference: intent.reference,
          amountKobo,
          amountNgn,
          walletType,
        });
      }

      if (gateway === "FLUTTERWAVE" && flwSecret) {
        const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${flwSecret}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tx_ref: intent.reference,
            amount: amountNgn,
            currency: "NGN",
            redirect_url: `${origin}${returnPath}?walletRef=${encodeURIComponent(intent.reference)}`,
            customer: {
              email: actor.email || `${ownerUid}@visitingangels.com.ng`,
              name: actor.fullName || "VACS User",
            },
            meta: {
              walletId: wallet.walletId,
              ownerUid,
              walletType,
              intentId: intent.intent_id,
            },
          }),
        });
        const flwData = (await flwRes.json()) as any;
        if (!flwRes.ok || flwData?.status !== "success" || !flwData?.data?.link) {
          return res.status(502).json({
            error: "FLUTTERWAVE_INIT_FAILED",
            message: flwData?.message || "Flutterwave gateway could not initialize checkout.",
          });
        }
        return res.json({
          success: true,
          gatewayConfigured: true,
          mode: "FLUTTERWAVE_LIVE",
          authorizationUrl: flwData.data.link,
          reference: intent.reference,
          amountKobo,
          amountNgn,
          walletType,
        });
      }

      // Honest fallback when live payment gateway credentials are not configured on host:
      // NEVER fake payment success; direct user to UBA bank transfer + manual verification queue
      return res.json({
        success: true,
        gatewayConfigured: false,
        mode: "BANK_TRANSFER_REQUIRED",
        reference: intent.reference,
        amountKobo,
        amountNgn,
        walletType,
        message: `${gateway} online checkout key is not configured on this server. Use the official VACS UBA Bank Transfer reference below and upload your transfer receipt for verification.`,
        manualPaymentDetails: {
          bankName: "United Bank for Africa (UBA)",
          accountName: "VISITING ANGELS CAREGIVER SOLUTIONS",
          accountNumber: "1032081414",
          reference: intent.reference,
          amountKobo,
          amountNgn,
        },
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/wallets/topup/verify", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const reference = String(req.body?.reference || "").trim();
      const provider = String(req.body?.provider || "PAYSTACK").toUpperCase() as "PAYSTACK" | "FLUTTERWAVE";
      if (!reference) {
        return res.status(400).json({ error: "MISSING_REFERENCE", message: "Payment reference is required." });
      }

      const intent = db
        .prepare("SELECT * FROM payment_intents WHERE reference = ? LIMIT 1")
        .get(reference) as any;
      if (!intent) {
        return res.status(404).json({ error: "INTENT_NOT_FOUND", message: "Payment intent not found." });
      }
      if (intent.owner_uid !== actor.uid && !actor.isSuper) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Cannot verify another user's payment." });
      }

      if (provider === "PAYSTACK") {
        const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
        if (!paystackSecret) {
          return res.status(503).json({
            error: "GATEWAY_NOT_CONFIGURED",
            message: "Paystack server verification requires PAYSTACK_SECRET_KEY.",
          });
        }
        const psResp = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          { headers: { Authorization: `Bearer ${paystackSecret}` } }
        );
        const psData = (await psResp.json()) as any;
        const verified = await engine.processGatewayVerification({
          provider: "PAYSTACK",
          reference,
          eventId: `VERIFY-PS-${reference}`,
          signatureValid: true,
          gatewayStatus: String(psData?.data?.status || "failed"),
          currency: String(psData?.data?.currency || "NGN"),
          verifiedAmountKobo: Number(psData?.data?.amount || 0),
          rawResponse: JSON.stringify(psData?.data?.gateway_response || psData?.message || ""),
        });
        return res.json({ success: true, ...verified });
      }

      const flwSecret = String(process.env.FLUTTERWAVE_SECRET_KEY || "").trim();
      if (!flwSecret) {
        return res.status(503).json({
          error: "GATEWAY_NOT_CONFIGURED",
          message: "Flutterwave server verification requires FLUTTERWAVE_SECRET_KEY.",
        });
      }
      const flwResp = await fetch(
        `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${flwSecret}` } }
      );
      const flwData = (await flwResp.json()) as any;
      const verified = await engine.processGatewayVerification({
        provider: "FLUTTERWAVE",
        reference,
        eventId: `VERIFY-FLW-${reference}`,
        signatureValid: true,
        gatewayStatus: String(flwData?.data?.status || "failed"),
        currency: String(flwData?.data?.currency || "NGN"),
        verifiedAmountKobo: parseNairaToKobo(Number(flwData?.data?.amount || 0)),
        rawResponse: JSON.stringify(flwData?.data?.processor_response || flwData?.message || ""),
      });
      return res.json({ success: true, ...verified });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/wallets/bank-transfer", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      const walletType = String(req.body?.walletType || "").toUpperCase() as WalletType;
      if (walletType !== "CARE" && walletType !== "ACADEMY") {
        return res.status(400).json({ error: "INVALID_WALLET_TYPE", message: "walletType must be CARE or ACADEMY." });
      }
      if (walletType === "CARE" && role !== "SUPERADMIN" && !isCareClientRole(role)) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Only Care clients can submit Care Wallet transfers." });
      }
      if (walletType === "ACADEMY" && isCareClientRole(role)) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Client Care accounts cannot fund Academy Wallets." });
      }

      const ownerUid = String(req.body?.ownerUid || actor.uid).trim();
      if (ownerUid !== actor.uid && role !== "SUPERADMIN") {
        if (walletType === "CARE") {
          const scope = resolveFamilyScopeIds(actor.uid, actor.email);
          if (!scope.canManageWalletIds.includes(ownerUid)) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Not authorized for this family wallet." });
          }
        } else {
          return res.status(403).json({ error: "FORBIDDEN", message: "Not authorized for this student wallet." });
        }
      }

      const amountKobo = parseNairaToKobo(req.body?.amountNgn ?? req.body?.amount);
      const review = await engine.submitBankTransferEvidence({
        ownerUid,
        ownerRole: role,
        ownerName: String(req.body?.payerName || actor.fullName),
        ownerEmail: String(req.body?.payerEmail || actor.email),
        walletType,
        reference: String(req.body?.reference || "").trim(),
        paymentDate: String(req.body?.paymentDate || new Date().toISOString().slice(0, 10)),
        amountKobo,
        senderBank: String(req.body?.senderBank || "UBA"),
        senderAccountName: String(req.body?.senderAccountName || req.body?.payerName || actor.fullName),
        payerName: String(req.body?.payerName || actor.fullName),
        payerPhone: String(req.body?.payerPhone || ""),
        payerEmail: String(req.body?.payerEmail || actor.email),
        evidenceDataUrl: String(req.body?.evidenceDataUrl || req.body?.receiptBase64 || ""),
        notes: String(req.body?.notes || ""),
      });

      return res.status(201).json({
        success: true,
        review,
        message: "Transfer proof submitted into VACS pending verification queue. Wallet credit releases only after Super Admin verification.",
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     4. CARE PAUSE & FORMAL REFUND REQUESTS (CLIENT / STUDENT OWNERS)
     ======================================================================== */
  app.post("/api/wallets/care/pause", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      if (role !== "SUPERADMIN" && !isCareClientRole(role)) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Only authorised clients can pause home care." });
      }

      const ownerUid = String(req.body?.ownerUid || actor.uid).trim();
      if (ownerUid !== actor.uid && role !== "SUPERADMIN") {
        const scope = resolveFamilyScopeIds(actor.uid, actor.email);
        if (!scope.canManageWalletIds.includes(ownerUid)) {
          return res.status(403).json({ error: "FORBIDDEN", message: "Read-only viewer cannot pause care." });
        }
      }

      const shiftDate = String(req.body?.shiftDate || req.body?.pauseDate || "").trim();
      const shiftId = String(req.body?.shiftId || `SHIFT-${shiftDate || Date.now()}`).trim();
      const shiftStartTimeHm = String(req.body?.shiftStartTimeHm || "08:00").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(shiftDate)) {
        return res.status(400).json({ error: "INVALID_DATE", message: "shiftDate must be YYYY-MM-DD." });
      }

      const result = await engine.requestCarePause({
        ownerUid,
        ownerRole: role,
        ownerName: actor.fullName,
        ownerEmail: actor.email,
        clientId: String(req.body?.clientId || ownerUid),
        shiftId,
        shiftDate,
        shiftStartTimeHm,
        scheduledStartIso: req.body?.scheduledStartIso ? String(req.body.scheduledStartIso) : undefined,
        reason: String(req.body?.reason || "Family Care Pause Request"),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: role,
      });

      return res.json({ success: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/wallets/refunds", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      const walletType = String(req.body?.walletType || "CARE").toUpperCase() as WalletType;
      const ownerUid = String(req.body?.ownerUid || actor.uid).trim();

      if (ownerUid !== actor.uid && role !== "SUPERADMIN") {
        if (walletType === "CARE") {
          const scope = resolveFamilyScopeIds(actor.uid, actor.email);
          if (!scope.canManageWalletIds.includes(ownerUid)) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Not authorized to request refund for this family." });
          }
        } else {
          return res.status(403).json({ error: "FORBIDDEN", message: "Not authorized to request refund for another student." });
        }
      }

      const amountKobo = parseNairaToKobo(req.body?.amountNgn ?? req.body?.amount);
      let sourceTxId = String(req.body?.sourceTransactionId || "").trim();
      if (!sourceTxId) {
        const w = engine.getWalletByOwner(ownerUid, walletType);
        if (w) {
          const credits = engine
            .listTransactions({ walletId: w.walletId, limit: 100 })
            .filter((t) => t.direction === "CREDIT" && t.amountKobo >= amountKobo);
          if (credits.length > 0) {
            sourceTxId = credits[0].transactionId;
          }
        }
      }
      const bankDetails = req.body?.bankDetails || (
        req.body?.bankName || req.body?.accountNumber
          ? {
              bankName: String(req.body?.bankName || ""),
              accountNumber: String(req.body?.accountNumber || ""),
              accountName: String(req.body?.accountName || ""),
            }
          : undefined
      );
      const refund = await engine.submitRefundRequest({
        ownerUid,
        walletType,
        sourceTransactionId: sourceTxId,
        amountKobo,
        reason: String(req.body?.reason || "").trim(),
        bankDetails,
      });

      return res.status(201).json({ success: true, refund });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     5. CAMERA CHALLENGE & VERIFIED SHIFT DEDUCTION
     ======================================================================== */
  app.post("/api/shifts/camera-challenge", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      if (!["CAREGIVER", "RN", "ADMIN", "COORDINATOR", "SUPERADMIN"].includes(role)) {
        return res.status(403).json({ error: "FORBIDDEN", message: "Staff login required to request camera challenge." });
      }
      const shiftId = String(req.body?.shiftId || "").trim();
      const caregiverId = String(req.body?.caregiverId || actor.uid).trim();
      const challenge = engine.issueCameraProofChallenge({ shiftId, caregiverId });
      return res.json({ success: true, challenge, challengeNonce: challenge.nonce });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/shifts/verify-deduction", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      if (!["SUPERADMIN", "RN", "ADMIN", "COORDINATOR"].includes(role)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Supervisor or Super Admin authorization required to validate and settle shift deductions.",
        });
      }

      const body = req.body || {};
      const result = await engine.processVerifiedShiftDeduction({
        shiftId: String(body.shiftId || "").trim(),
        clientId: String(body.clientId || body.ownerUid || "").trim(),
        ownerUid: String(body.ownerUid || body.clientId || "").trim(),
        ownerRole: "CLIENT",
        ownerName: String(body.ownerName || body.clientName || ""),
        ownerEmail: String(body.ownerEmail || ""),
        caregiverId: String(body.caregiverId || "").trim(),
        assignedCaregiverId: String(body.assignedCaregiverId || body.caregiverId || "").trim(),
        caregiverName: String(body.caregiverName || ""),
        serviceDate: String(body.serviceDate || new Date().toISOString().slice(0, 10)),
        shiftStatus: String(body.shiftStatus || "COMPLETED"),
        clockInTimeIso: body.clockInTimeIso ? String(body.clockInTimeIso) : null,
        gpsStatus: body.gpsStatus ? String(body.gpsStatus) : null,
        cameraProofUrl: body.cameraProofUrl ? String(body.cameraProofUrl) : null,
        cameraCaptureMethod: body.cameraCaptureMethod ? String(body.cameraCaptureMethod) : null,
        cameraProofChallengeNonce: body.cameraProofChallengeNonce
          ? String(body.cameraProofChallengeNonce)
          : null,
        supervisorValidated: Boolean(body.supervisorValidated ?? true),
        agreedShiftRateKobo:
          typeof body.agreedShiftRateKobo === "number" ? body.agreedShiftRateKobo : undefined,
        serviceTier: body.serviceTier ? String(body.serviceTier) : undefined,
        scheduledDurationMins:
          typeof body.scheduledDurationMins === "number" ? body.scheduledDurationMins : undefined,
        rateCard: getRateCard(),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: role,
      });

      return res.json({ success: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     6. COORDINATOR & RN READ-ONLY STATUS INDICATOR ONLY
     ======================================================================== */
  app.get("/api/wallets/operational-status", async (req, res) => {
    try {
      const actor = await resolveActor(req);
      if (!actor) return res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      const role = normalizeRoleUpper(actor);
      if (!["SUPERADMIN", "COORDINATOR", "ADMIN", "RN"].includes(role)) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Operational wallet status is restricted to Coordinators, RN Supervisors, and Super Admin.",
        });
      }
      // Strictly returns ONLY { clientId, beneficiaryId, clientName, operationalStatus: FUNDED|UNDERFUNDED|PAUSED }
      const statuses = engine.listOperationalStatusesForOps();
      return res.json({ statuses });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  /* ========================================================================
     7. SUPER ADMIN FINANCIAL CONTROL CENTRE (EXCLUSIVE AUTHORITY)
     ======================================================================== */
  const requireSuperAdmin = async (req: Request, res: Response): Promise<RouteActor | null> => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Sign in required." });
      return null;
    }
    if (normalizeRoleUpper(actor) !== "SUPERADMIN") {
      res.status(403).json({
        error: "SUPERADMIN_REQUIRED",
        message: "This financial action is restricted exclusively to VACS Super Admin.",
      });
      return null;
    }
    return actor;
  };

  app.get("/api/superadmin/wallets/overview", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const metrics = engine.getSuperAdminOverviewMetrics();
      const reconciliation = engine.reconcileAllWallets();
      const policy = engine.getActivePolicy();
      const gateways = getGatewayConfigStatus();
      const careWallets = engine.listWallets("CARE");
      const academyWallets = engine.listWallets("ACADEMY");
      return res.json({
        metrics,
        reconciliation,
        policy,
        gateways,
        careSummary: {
          walletCount: metrics.care.walletCount,
          totalBalanceKobo: metrics.care.totalAvailableKobo,
          fundedCount: careWallets.filter((w) => w.operationalStatus === "FUNDED").length,
          underfundedCount: careWallets.filter((w) => w.operationalStatus === "UNDERFUNDED").length,
          pausedCount: careWallets.filter((w) => w.operationalStatus === "PAUSED").length,
        },
        academySummary: {
          walletCount: metrics.academy.walletCount,
          totalBalanceKobo: metrics.academy.totalAvailableKobo,
          totalDepositedKobo: academyWallets.reduce((s, w) => s + w.totalDepositedKobo, 0),
          totalSpentKobo:
            metrics.academy.totalTuitionPaymentsKobo +
            metrics.academy.totalExamFeesKobo +
            metrics.academy.totalPracticalCarryoversKobo,
        },
        pendingBankTransfersCount: metrics.queues.pendingBankTransfers,
        pendingRefundsCount: metrics.queues.pendingRefunds,
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const walletType = req.query.walletType
        ? (String(req.query.walletType).toUpperCase() as WalletType)
        : undefined;
      const wallets = engine.listWallets(walletType);
      return res.json({ wallets });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/transactions", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const transactions = engine.listTransactions({
        walletId: req.query.walletId ? String(req.query.walletId) : undefined,
        walletType: req.query.walletType
          ? (String(req.query.walletType).toUpperCase() as WalletType)
          : undefined,
        transactionType: req.query.transactionType
          ? (String(req.query.transactionType).toUpperCase() as any)
          : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
        fromIso: req.query.fromIso ? String(req.query.fromIso) : undefined,
        toIso: req.query.toIso ? String(req.query.toIso) : undefined,
        limit: Number(req.query.limit || 250),
      });
      return res.json({ transactions });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/payment-intents", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const intents = db
        .prepare("SELECT * FROM payment_intents ORDER BY created_at DESC LIMIT 200")
        .all();
      const webhookEvents = db
        .prepare("SELECT * FROM payment_webhook_events ORDER BY processed_at DESC LIMIT 200")
        .all();
      return res.json({ intents, webhookEvents });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/bank-transfers", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
      const reviews = engine.listBankTransferReviews({ status });
      return res.json({ reviews });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/superadmin/wallets/bank-transfers/:reviewId/review", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const decision = String(req.body?.decision || req.body?.action || "").toUpperCase() as "APPROVE" | "REJECT";
      if (decision !== "APPROVE" && decision !== "REJECT") {
        return res.status(400).json({ error: "INVALID_DECISION", message: "Decision must be APPROVE or REJECT." });
      }
      const result = await engine.reviewBankTransfer({
        reviewId: String(req.params.reviewId),
        decision,
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: "SUPERADMIN",
        reviewNote: String(req.body?.reviewNote || req.body?.note || ""),
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/refunds", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
      const refunds = engine.listRefundRequests({ status });
      return res.json({ refunds });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/superadmin/wallets/refunds/:refundId/action", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const rawAction = String(req.body?.action || "").toUpperCase();
      const mappedAction =
        rawAction === "MARK_COMPLETED"
          ? "COMPLETE"
          : rawAction === "MARK_PROCESSING"
          ? "VERIFY_SETTLEMENT"
          : rawAction;
      const result = await engine.processRefundAction({
        refundId: String(req.params.refundId),
        action: mappedAction as any,
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: "SUPERADMIN",
        rationale: String(req.body?.rationale || req.body?.note || ""),
        externalSettlementRef: (req.body?.externalSettlementRef || req.body?.externalPayoutReference)
          ? String(req.body?.externalSettlementRef || req.body?.externalPayoutReference)
          : undefined,
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/superadmin/wallets/adjust", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const adjustmentKind = String(req.body?.adjustmentKind || "CREDIT").toUpperCase() as any;
      const amountKobo =
        adjustmentKind === "REVERSAL"
          ? 0
          : parseNairaToKobo(req.body?.amountNgn ?? (req.body?.amountKobo ? Number(req.body.amountKobo) / 100 : 0));
      const exactAmountKobo =
        adjustmentKind === "REVERSAL"
          ? 0
          : typeof req.body?.amountKobo === "number" && Number.isSafeInteger(req.body.amountKobo)
          ? req.body.amountKobo
          : parseNairaToKobo(req.body?.amountNgn ?? 0);

      const relTx = req.body?.relatedTransactionId || req.body?.targetTransactionId;
      const result = engine.executeManualAdjustment({
        walletId: String(req.body?.walletId || "").trim(),
        adjustmentKind,
        direction: req.body?.direction ? (String(req.body.direction).toUpperCase() as any) : undefined,
        amountKobo: exactAmountKobo || amountKobo,
        reason: String(req.body?.reason || ""),
        relatedTransactionId: relTx ? String(relTx) : undefined,
        idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: "SUPERADMIN",
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/superadmin/wallets/:walletId/status", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const wallet = engine.setWalletStatus({
        walletId: String(req.params.walletId),
        status: String(req.body?.status || "").toUpperCase() as any,
        reason: String(req.body?.reason || ""),
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: "SUPERADMIN",
      });
      return res.json({ success: true, wallet });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/policy", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      return res.json({ policy: engine.getActivePolicy(), gateways: getGatewayConfigStatus() });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.post("/api/superadmin/wallets/policy", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const body = req.body || {};
      const feeKobo =
        typeof body.lateCancellationFeeKobo === "number" &&
        Number.isSafeInteger(body.lateCancellationFeeKobo)
          ? body.lateCancellationFeeKobo
          : parseNairaToKobo(body.lateCancellationFeeNgn ?? 0);

      const rawEvalMode = String(body.evaluationMode || "DISABLED").toUpperCase();
      const mappedEvalMode =
        rawEvalMode === "HOURS_BEFORE_SHIFT" ? "NOTICE_HOURS" : rawEvalMode;
      const updated = engine.updatePolicy({
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: "SUPERADMIN",
        pauseNoticeHours:
          body.pauseNoticeHours === null || body.pauseNoticeHours === "" || body.pauseNoticeHours === undefined
            ? null
            : Number(body.pauseNoticeHours),
        previousDayCutoffTime: body.previousDayCutoffTime
          ? String(body.previousDayCutoffTime).trim()
          : null,
        evaluationMode: mappedEvalMode as any,
        lateCancellationFeeKobo: feeKobo,
        lateFeeEnabled: Boolean(body.lateFeeEnabled),
        paystackEnabled: Boolean(body.paystackEnabled),
        flutterwaveEnabled: Boolean(body.flutterwaveEnabled),
        bankTransferReviewRequired:
          body.bankTransferReviewRequired !== undefined
            ? Boolean(body.bankTransferReviewRequired)
            : body.bankTransferEnabled !== false,
        requireSupervisorShiftValidation: body.requireSupervisorShiftValidation !== false,
        refundPolicyReference: String(
          body.refundPolicyReference || body.refundPolicySummary || "VACS Client Cancellation & Refund Procedure (v2026)"
        ),
        effectiveFrom: String(body.effectiveFrom || new Date().toISOString()),
        active: Boolean(body.active),
      });
      return res.json({ success: true, policy: updated });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/audit-logs", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const logs = engine.listAuditLogs(Number(req.query.limit || 250));
      return res.json({ logs });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  app.get("/api/superadmin/wallets/reconcile", async (req, res) => {
    const actor = await requireSuperAdmin(req, res);
    if (!actor) return;
    try {
      const report = engine.reconcileAllWallets();
      return res.json({
        ...report,
        totalWalletsChecked: report.totalWallets,
        checkedAtIso: report.checkedAt,
        report,
      });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });

  // Flutterwave dedicated webhook listener
  app.post("/api/wallets/webhook/flutterwave", async (req, res) => {
    try {
      const expectedHash = String(process.env.FLUTTERWAVE_WEBHOOK_HASH || "").trim();
      const flwSecret = String(process.env.FLUTTERWAVE_SECRET_KEY || "").trim();
      if (!expectedHash || !flwSecret) {
        return res.status(503).json({
          error: "FLUTTERWAVE_NOT_CONFIGURED",
          message: "FLUTTERWAVE_WEBHOOK_HASH and FLUTTERWAVE_SECRET_KEY must be configured.",
        });
      }
      const incomingHash = String(req.headers["verif-hash"] || "").trim();
      const sigValid =
        incomingHash.length > 0 &&
        incomingHash.length === expectedHash.length &&
        crypto.timingSafeEqual(Buffer.from(incomingHash), Buffer.from(expectedHash));

      const body = req.body || {};
      const data = body.data || {};
      const reference = String(data.tx_ref || body.txRef || "").trim();
      if (!sigValid) {
        await engine.processGatewayVerification({
          provider: "FLUTTERWAVE",
          reference: reference || "UNKNOWN",
          eventId: `FLW-INVALID-${Date.now()}`,
          signatureValid: false,
          gatewayStatus: "failed",
          currency: "NGN",
          verifiedAmountKobo: 0,
        });
        return res.status(401).json({ error: "INVALID_SIGNATURE" });
      }

      // Server-side verify via Flutterwave API before crediting
      const flwResp = await fetch(
        `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${flwSecret}` } }
      );
      const flwData = (await flwResp.json()) as any;
      const result = await engine.processGatewayVerification({
        provider: "FLUTTERWAVE",
        reference,
        eventId: `FLW-${String(body.id || data.id || reference)}`,
        signatureValid: true,
        gatewayStatus: String(flwData?.data?.status || "failed"),
        currency: String(flwData?.data?.currency || ""),
        verifiedAmountKobo: parseNairaToKobo(Number(flwData?.data?.amount || 0)),
        rawResponse: JSON.stringify(flwData?.data?.processor_response || ""),
      });
      return res.json({ received: true, ...result });
    } catch (err) {
      return sendEngineError(res, err);
    }
  });
}
