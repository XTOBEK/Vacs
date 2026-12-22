import assert from "node:assert/strict";
import http from "node:http";
import Database from "better-sqlite3";
import express from "express";
import { WalletEngine, WalletEngineError } from "../server/walletEngine";
import { registerWalletRoutes, type RouteActor } from "../server/walletRoutes";
import {
  computeShiftDeductionKobo,
  evaluateCarePausePolicy,
  formatKoboAsNaira,
  lagosLocalDateTimeToEpochMs,
  parseNairaToKobo,
} from "../src/lib/serviceCredits";
import { DEFAULT_RATE_CARD } from "../src/lib/vacsTypes";

process.env.NODE_ENV = "test";

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    results.push({ name, passed: false, error: err?.stack || String(err) });
    console.error(`FAIL: ${name}\n`, err);
  }
}

function createHarness() {
  const db = new Database(":memory:");
  // Support auxiliary academy tables queried by walletRoutes
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_certifications (
      user_id TEXT PRIMARY KEY,
      user_type TEXT,
      updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS academy_courses_tiered (
      id TEXT PRIMARY KEY,
      tier_id TEXT,
      title TEXT,
      fee_ngn INTEGER
    );
  `);
  db.prepare(
    "INSERT INTO user_certifications (user_id, user_type, updated_at) VALUES (?, ?, ?)"
  ).run("caregiver-staff-1", "STAFF", new Date().toISOString());
  db.prepare(
    "INSERT INTO academy_courses_tiered (id, tier_id, title, fee_ngn) VALUES (?, ?, ?, ?)"
  ).run("COURSE-PCA-101", "TIER_1", "PCA Foundations Course", 35000);

  const engine = new WalletEngine(db);

  const actors: Record<string, RouteActor> = {
    superadmin: {
      uid: "superadmin-1",
      email: "princewill.iwuoha@gmail.com",
      role: "SUPERADMIN",
      isSuper: true,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Super Admin",
    },
    "client-a": {
      uid: "client-a",
      email: "family-a@example.com",
      role: "CLIENT",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Family A",
    },
    "client-b": {
      uid: "client-b",
      email: "family-b@example.com",
      role: "CLIENT",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Family B",
    },
    "client-readonly": {
      uid: "client-ro",
      email: "viewer-a@example.com",
      role: "CARE_RECIPIENT",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Care Recipient Readonly",
    },
    student: {
      uid: "student-1",
      email: "student1@example.com",
      role: "ACADEMY_STUDENT",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Public Student",
    },
    coordinator: {
      uid: "coord-1",
      email: "coord@visitingangels.com.ng",
      role: "COORDINATOR",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Coordinator",
    },
    rn: {
      uid: "rn-1",
      email: "rn@visitingangels.com.ng",
      role: "RN",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "RN Supervisor",
    },
    caregiver: {
      uid: "caregiver-staff-1",
      email: "cg1@visitingangels.com.ng",
      role: "CAREGIVER",
      isSuper: false,
      assignedState: "IMO",
      branchId: "BR-OWE-HQ",
      fullName: "Staff Caregiver",
    },
  };

  const app = express();
  app.use(express.json({ limit: "2mb" }));

  const unlockedItems: any[] = [];
  registerWalletRoutes({
    app,
    db,
    engine,
    resolveActor: async (req) => {
      const key = String(req.headers["x-test-actor"] || "").trim();
      return key ? actors[key] || null : null;
    },
    resolveFamilyScopeIds: (uid) => {
      if (uid === "client-ro") {
        // Recipient can view client-a in read-only mode, cannot mutate
        return {
          managerIds: ["client-a"],
          beneficiaryIds: ["client-ro"],
          canManageWalletIds: [],
        };
      }
      return {
        managerIds: [uid],
        beneficiaryIds: [uid],
        canManageWalletIds: [uid],
      };
    },
    unlockAcademyItemFromWallet: async (params) => {
      unlockedItems.push(params);
      return { unlocked: true, ...params };
    },
    getRateCard: () => DEFAULT_RATE_CARD,
    getGatewayConfigStatus: () => ({
      paystackConfigured: false,
      flutterwaveConfigured: false,
    }),
  });

  return { db, engine, app, unlockedItems };
}

async function withHttpServer<T>(
  app: express.Express,
  fn: (baseUrl: string) => Promise<T>
): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function main() {
  /* ========================================================================
     1. WALLET TESTS (Kobo Precision, Dual Isolation, Zero P2P)
     ======================================================================== */
  await runTest("1.1 Integer kobo math & formatting prevent float drift", () => {
    assert.equal(parseNairaToKobo("10,500.00"), 1_050_000);
    assert.equal(parseNairaToKobo(10500.75), 1_050_075);
    assert.equal(parseNairaToKobo("₦25,000.5"), 2_500_050);
    assert.equal(formatKoboAsNaira(1_050_000), "₦10,500.00");
    assert.equal(formatKoboAsNaira(1_050_075), "₦10,500.75");
    assert.throws(() => parseNairaToKobo("-100"));
    assert.throws(() => parseNairaToKobo("10.123"));
  });

  await runTest("1.2 Dual wallet creation & strict Care vs Academy role/type isolation", async () => {
    const { engine } = createHarness();
    const careW = engine.getOrCreateWallet({
      ownerUid: "client-a",
      walletType: "CARE",
      ownerRole: "CLIENT",
      ownerName: "Client A",
    });
    const acaW = engine.getOrCreateWallet({
      ownerUid: "student-1",
      walletType: "ACADEMY",
      ownerRole: "ACADEMY_STUDENT",
      ownerName: "Student 1",
    });

    assert.equal(careW.currency, "NGN");
    assert.equal(careW.availableBalanceKobo, 0);
    assert.equal(careW.operationalStatus, "UNDERFUNDED");
    assert.equal(acaW.currency, "NGN");
    assert.equal(acaW.availableBalanceKobo, 0);

    // Academy student cannot open a CARE wallet; Care client cannot open an ACADEMY wallet
    assert.throws(
      () =>
        engine.getOrCreateWallet({
          ownerUid: "student-1",
          walletType: "CARE",
          ownerRole: "ACADEMY_STUDENT",
        }),
      (err: any) => err instanceof WalletEngineError && err.statusCode === 403
    );
    assert.throws(
      () =>
        engine.getOrCreateWallet({
          ownerUid: "client-a",
          walletType: "ACADEMY",
          ownerRole: "CLIENT",
        }),
      (err: any) => err instanceof WalletEngineError && err.statusCode === 403
    );

    // Fund CARE wallet cleanly and verify ACADEMY debit rejects CARE wallet
    const intent = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      amountKobo: parseNairaToKobo(50000),
      gateway: "PAYSTACK",
      reference: "VACS-CWL-TEST1",
    });
    await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.intent.reference,
      eventId: "EVT-CARE-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: parseNairaToKobo(50000),
    });

    // Cannot transfer Care funds to another family / P2P, and Care client cannot pay tuition
    await assert.rejects(
      () =>
        engine.processAcademyWalletCharge({
          userId: "client-a",
          ownerRole: "CLIENT",
          isInternalStaff: false,
          itemType: "TIER",
          itemId: "TIER_1",
          itemTitle: "Tier 1",
          amountKobo: parseNairaToKobo(35000),
          actorUid: "client-a",
          actorEmail: "family-a@example.com",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "WALLET_TYPE_FORBIDDEN"
    );
  });

  /* ========================================================================
     2. PAYMENT & WEBHOOK TESTS (Signature, Currency, Amount, Idempotency, Bank Queue)
     ======================================================================== */
  await runTest("2.1 Gateway verification rejects invalid signature, wrong currency, mismatch, failure & duplicates", async () => {
    const { engine } = createHarness();
    const { intent } = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      amountKobo: 1_000_000, // ₦10,000.00
      gateway: "PAYSTACK",
      reference: "VACS-CWL-WH1",
    });

    // Invalid signature rejected (401)
    await assert.rejects(
      () =>
        engine.processGatewayVerification({
          provider: "PAYSTACK",
          reference: intent.reference,
          signatureValid: false,
          gatewayStatus: "success",
          currency: "NGN",
          verifiedAmountKobo: 1_000_000,
        }),
      (err: any) => err instanceof WalletEngineError && err.statusCode === 401
    );

    // Wrong currency rejected
    await assert.rejects(
      () =>
        engine.processGatewayVerification({
          provider: "PAYSTACK",
          reference: intent.reference,
          signatureValid: true,
          gatewayStatus: "success",
          currency: "USD",
          verifiedAmountKobo: 1_000_000,
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "INVALID_CURRENCY"
    );

    // Wrong amount rejected
    await assert.rejects(
      () =>
        engine.processGatewayVerification({
          provider: "PAYSTACK",
          reference: intent.reference,
          signatureValid: true,
          gatewayStatus: "success",
          currency: "NGN",
          verifiedAmountKobo: 900_000,
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "AMOUNT_MISMATCH"
    );

    // Failed charge never credits
    await assert.rejects(
      () =>
        engine.processGatewayVerification({
          provider: "PAYSTACK",
          reference: intent.reference,
          eventId: "EVT-FAIL-1",
          signatureValid: true,
          gatewayStatus: "failed",
          currency: "NGN",
          verifiedAmountKobo: 1_000_000,
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "PAYMENT_FAILED"
    );
    assert.equal(engine.getWalletByOwner("client-a", "CARE")!.availableBalanceKobo, 0);

    // Valid credit succeeds once
    const first = await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-OK-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 1_000_000,
    });
    assert.equal(first.status, "CREDITED");
    assert.equal(first.wallet!.availableBalanceKobo, 1_000_000);

    // Duplicate webhook event ignored cleanly without double-crediting
    const second = await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-OK-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 1_000_000,
    });
    assert.equal(second.status, "DUPLICATE_IGNORED");
    assert.equal(second.duplicate, true);
    assert.equal(engine.getWalletByOwner("client-a", "CARE")!.availableBalanceKobo, 1_000_000);
  });

  await runTest("2.2 Bank transfer submits PENDING_REVIEW (₦0 credit) and credits only on Super Admin APPROVE", async () => {
    const { engine } = createHarness();
    const reviewPending = await engine.submitBankTransferEvidence({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      reference: "UBA-TRX-001",
      paymentDate: "2026-12-22",
      amountKobo: 2_500_000,
      senderBank: "UBA",
      senderAccountName: "Family A",
      payerName: "Family A",
      evidenceDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    });
    assert.equal(reviewPending.status, "PENDING_REVIEW");
    assert.equal(engine.getWalletByOwner("client-a", "CARE")!.availableBalanceKobo, 0);

    // Rejected submission must NOT credit wallet
    const rejectedReview = await engine.submitBankTransferEvidence({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      reference: "UBA-TRX-002",
      paymentDate: "2026-12-22",
      amountKobo: 1_500_000,
      senderBank: "GTBank",
      senderAccountName: "Family A",
      payerName: "Family A",
      evidenceDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    });
    await engine.reviewBankTransfer({
      reviewId: rejectedReview.reviewId,
      decision: "REJECT",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      reviewNote: "Slip unreadable / not cleared on statement",
    });
    assert.equal(engine.getWalletByOwner("client-a", "CARE")!.availableBalanceKobo, 0);

    // Approve valid review credits exact kobo amount
    const approved = await engine.reviewBankTransfer({
      reviewId: reviewPending.reviewId,
      decision: "APPROVE",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      reviewNote: "Confirmed UBA credit alert on corporate statement",
    });
    assert.equal(approved.review.status, "APPROVED");
    assert.equal(approved.wallet.availableBalanceKobo, 2_500_000);
    assert.equal(approved.wallet.operationalStatus, "FUNDED");
  });

  /* ========================================================================
     3. CARE SHIFT DEDUCTION & CAMERA PROOF TESTS
     ======================================================================== */
  await runTest("3.1 Verified shift deduction uses tier/contracted rate, enforces LIVE_CAMERA & nonce, and blocks partial/negative debit", async () => {
    const { engine } = createHarness();

    // Dynamic rate math check (6h Tier 1 vs 8h Tier 2 vs 12h Tier 3)
    const t1 = computeShiftDeductionKobo({ serviceTier: "TIER_1", scheduledDurationMins: 360 });
    const t2 = computeShiftDeductionKobo({ serviceTier: "TIER_2", scheduledDurationMins: 480 });
    const t3 = computeShiftDeductionKobo({ serviceTier: "TIER_3", scheduledDurationMins: 720 });
    assert.equal(t1.amountKobo, Math.round(10_000_000 / 26)); // ₦100,000 / 26
    assert.equal(t2.amountKobo, Math.round(14_000_000 / 26)); // ₦140,000 / 26
    assert.equal(t3.amountKobo, Math.round(18_500_000 / 26)); // ₦185,000 / 26

    // Fund client with ₦10,000.00 (1,000,000 kobo)
    const { intent } = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      amountKobo: 1_000_000,
      gateway: "PAYSTACK",
      reference: "VACS-CWL-SHIFT1",
    });
    await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-SH-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 1_000_000,
    });

    // Reject gallery upload
    await assert.rejects(
      () =>
        engine.processVerifiedShiftDeduction({
          shiftId: "SH-GAL-1",
          clientId: "client-a",
          ownerUid: "client-a",
          caregiverId: "caregiver-staff-1",
          assignedCaregiverId: "caregiver-staff-1",
          serviceDate: "2026-12-22",
          shiftStatus: "COMPLETED",
          clockInTimeIso: "2026-12-22T07:00:00Z",
          gpsStatus: "VERIFIED",
          cameraCaptureMethod: "GALLERY_UPLOAD",
          cameraProofUrl: "data:image/jpeg;base64,/9j/4AAQ",
          supervisorValidated: true,
          serviceTier: "TIER_2",
          scheduledDurationMins: 480,
          actorUid: "rn-1",
          actorEmail: "rn@visitingangels.com.ng",
          actorRole: "RN",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "GALLERY_UPLOAD_BLOCKED"
    );

    // Issue challenge nonce, execute one valid 8h Tier 2 shift deduction (538,462 kobo)
    const ch = engine.issueCameraProofChallenge({
      shiftId: "SH-OK-1",
      caregiverId: "caregiver-staff-1",
    });
    const shiftDed = await engine.processVerifiedShiftDeduction({
      shiftId: "SH-OK-1",
      clientId: "client-a",
      ownerUid: "client-a",
      caregiverId: "caregiver-staff-1",
      assignedCaregiverId: "caregiver-staff-1",
      caregiverName: "Adaobi Caregiver",
      serviceDate: "2026-12-22",
      shiftStatus: "COMPLETED",
      clockInTimeIso: "2026-12-22T07:00:00Z",
      gpsStatus: "VERIFIED",
      cameraCaptureMethod: "LIVE_CAMERA",
      cameraProofUrl: "data:image/jpeg;base64,/9j/4AAQVALID",
      cameraProofChallengeNonce: ch.nonce,
      supervisorValidated: true,
      serviceTier: "TIER_2",
      scheduledDurationMins: 480,
      actorUid: "rn-1",
      actorEmail: "rn@visitingangels.com.ng",
      actorRole: "RN",
    });
    assert.equal(shiftDed.status, "DEDUCTED");
    assert.equal(shiftDed.transaction.amountKobo, t2.amountKobo);
    assert.equal(shiftDed.wallet.availableBalanceKobo, 1_000_000 - t2.amountKobo);

    // Replay of same shiftId is idempotent (doesn't double debit)
    const chReplay = engine.issueCameraProofChallenge({
      shiftId: "SH-OK-1",
      caregiverId: "caregiver-staff-1",
    });
    const dupShift = await engine.processVerifiedShiftDeduction({
      shiftId: "SH-OK-1",
      clientId: "client-a",
      ownerUid: "client-a",
      caregiverId: "caregiver-staff-1",
      assignedCaregiverId: "caregiver-staff-1",
      serviceDate: "2026-12-22",
      shiftStatus: "COMPLETED",
      clockInTimeIso: "2026-12-22T07:00:00Z",
      gpsStatus: "VERIFIED",
      cameraCaptureMethod: "LIVE_CAMERA",
      cameraProofUrl: "data:image/jpeg;base64,/9j/4AAQVALID",
      cameraProofChallengeNonce: chReplay.nonce,
      supervisorValidated: true,
      serviceTier: "TIER_2",
      scheduledDurationMins: 480,
      actorUid: "rn-1",
      actorEmail: "rn@visitingangels.com.ng",
      actorRole: "RN",
    });
    assert.equal(dupShift.duplicate, true);
    assert.equal(dupShift.wallet.availableBalanceKobo, 1_000_000 - t2.amountKobo);

    // Reusing consumed challenge nonce on a NEW shift rejects REPLAYED_CAMERA_CHALLENGE
    await assert.rejects(
      () =>
        engine.processVerifiedShiftDeduction({
          shiftId: "SH-REPLAY-NONCE",
          clientId: "client-a",
          ownerUid: "client-a",
          caregiverId: "caregiver-staff-1",
          assignedCaregiverId: "caregiver-staff-1",
          serviceDate: "2026-12-22",
          shiftStatus: "COMPLETED",
          clockInTimeIso: "2026-12-22T07:00:00Z",
          gpsStatus: "VERIFIED",
          cameraCaptureMethod: "LIVE_CAMERA",
          cameraProofUrl: "data:image/jpeg;base64,/9j/4AAQVALID",
          cameraProofChallengeNonce: ch.nonce,
          supervisorValidated: true,
          serviceTier: "TIER_2",
          scheduledDurationMins: 480,
          actorUid: "rn-1",
          actorEmail: "rn@visitingangels.com.ng",
          actorRole: "RN",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "INVALID_CAMERA_CHALLENGE"
    );

    // Second shift (₦5,384.62) exceeds remaining ~₦4,615.38 -> marks UNDERFUNDED, blocks partial/negative debit!
    const ch2 = engine.issueCameraProofChallenge({
      shiftId: "SH-OVER-2",
      caregiverId: "caregiver-staff-1",
    });
    await assert.rejects(
      () =>
        engine.processVerifiedShiftDeduction({
          shiftId: "SH-OVER-2",
          clientId: "client-a",
          ownerUid: "client-a",
          caregiverId: "caregiver-staff-1",
          assignedCaregiverId: "caregiver-staff-1",
          serviceDate: "2026-12-23",
          shiftStatus: "COMPLETED",
          clockInTimeIso: "2026-12-23T07:00:00Z",
          gpsStatus: "VERIFIED",
          cameraCaptureMethod: "LIVE_CAMERA",
          cameraProofUrl: "data:image/jpeg;base64,/9j/4AAQVALID",
          cameraProofChallengeNonce: ch2.nonce,
          supervisorValidated: true,
          serviceTier: "TIER_2",
          scheduledDurationMins: 480,
          actorUid: "rn-1",
          actorEmail: "rn@visitingangels.com.ng",
          actorRole: "RN",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "UNDERFUNDED"
    );
    const walletAfter = engine.getWalletByOwner("client-a", "CARE")!;
    assert.equal(walletAfter.operationalStatus, "UNDERFUNDED");
    assert.equal(walletAfter.availableBalanceKobo, 1_000_000 - t2.amountKobo);
  });

  /* ========================================================================
     4. PAUSE CARE & AFRICA/LAGOS TIMEZONE TESTS
     ======================================================================== */
  await runTest("4.1 Default inactive pause policy charges ₦0; active Africa/Lagos policy enforces notice & cutoff windows", async () => {
    const { engine } = createHarness();
    const { intent } = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      amountKobo: 1_000_000,
      gateway: "PAYSTACK",
      reference: "VACS-CWL-PAUSE1",
    });
    await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-PA-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 1_000_000,
    });

    // Seed policy is active=false, lateFeeEnabled=false -> even 1h before shift, fee is ₦0.00!
    const seedPolicy = engine.getActivePolicy();
    assert.equal(seedPolicy.active, false);
    assert.equal(seedPolicy.lateFeeEnabled, false);

    const oneHourBeforeMs = lagosLocalDateTimeToEpochMs("2026-12-25", "07:00");
    const defaultPause = await engine.requestCarePause({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      clientId: "client-a",
      shiftId: "SH-PAUSE-DEFAULT",
      shiftDate: "2026-12-25",
      shiftStartTimeHm: "08:00",
      reason: "Christmas outing",
      actorUid: "client-a",
      actorEmail: "family-a@example.com",
      actorRole: "CLIENT",
      serverNowMsOverride: oneHourBeforeMs,
    });
    assert.equal(defaultPause.pause.status, "PAUSED_ZERO_FEE");
    assert.equal(defaultPause.transaction.amountKobo, 0);
    assert.equal(defaultPause.transaction.label, "PAUSED — ₦0.00");
    assert.equal(defaultPause.wallet.operationalStatus, "PAUSED");
    assert.equal(defaultPause.wallet.pausedDaysCount, 1);

    // Activate Super Admin policy: PREVIOUS_DAY_CUTOFF 20:00 Africa/Lagos & NOTICE_HOURS 12, fee ₦2,500
    engine.updatePolicy({
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      pauseNoticeHours: 12,
      previousDayCutoffTime: "20:00",
      evaluationMode: "BOTH_REQUIRED",
      lateCancellationFeeKobo: 250_000, // ₦2,500.00
      lateFeeEnabled: true,
      paystackEnabled: true,
      flutterwaveEnabled: true,
      bankTransferReviewRequired: true,
      requireSupervisorShiftValidation: true,
      refundPolicyReference: "VACS Policy v2026",
      effectiveFrom: new Date().toISOString(),
      active: true,
    });

    // Timely pause: Dec 25 19:00 WAT (13h before Dec 26 08:00 WAT and before 20:00 WAT Dec 25) -> ₦0.00
    const timelyMs = lagosLocalDateTimeToEpochMs("2026-12-25", "19:00");
    const timelyPause = await engine.requestCarePause({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      clientId: "client-a",
      shiftId: "SH-PAUSE-TIMELY",
      shiftDate: "2026-12-26",
      shiftStartTimeHm: "08:00",
      reason: "Family travel",
      actorUid: "client-a",
      actorEmail: "family-a@example.com",
      actorRole: "CLIENT",
      serverNowMsOverride: timelyMs,
    });
    assert.equal(timelyPause.pause.status, "PAUSED_ZERO_FEE");
    assert.equal(timelyPause.transaction.amountKobo, 0);
    assert.equal(timelyPause.wallet.availableBalanceKobo, 1_000_000);

    // Late pause: Dec 25 21:00 WAT (past 20:00 cutoff and <12h before Dec 26 08:00) -> ₦2,500 late fee
    const lateMs = lagosLocalDateTimeToEpochMs("2026-12-25", "21:00");
    const latePause = await engine.requestCarePause({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      clientId: "client-a",
      shiftId: "SH-PAUSE-LATE",
      shiftDate: "2026-12-27",
      shiftStartTimeHm: "08:00",
      reason: "Last-minute cancel",
      actorUid: "client-a",
      actorEmail: "family-a@example.com",
      actorRole: "CLIENT",
      serverNowMsOverride: lagosLocalDateTimeToEpochMs("2026-12-26", "21:00"),
    });
    assert.equal(latePause.pause.status, "PAUSED_WITH_LATE_FEE");
    assert.equal(latePause.transaction.transactionType, "LATE_CANCEL_FEE");
    assert.equal(latePause.transaction.amountKobo, 250_000);
    assert.equal(latePause.wallet.availableBalanceKobo, 750_000);

    // Pure evaluator unit boundary check around 20:00 WAT
    const activePolicy = engine.getActivePolicy();
    const exactlyAtCutoff = evaluateCarePausePolicy({
      policy: activePolicy,
      serverNowMs: lagosLocalDateTimeToEpochMs("2026-12-25", "19:59"),
      shiftDateKey: "2026-12-26",
      shiftStartTimeHm: "08:00",
    });
    assert.equal(exactlyAtCutoff.qualifiesForZeroFee, true);
    assert.equal(lateMs > lagosLocalDateTimeToEpochMs("2026-12-25", "20:00"), true);
  });

  /* ========================================================================
     5. ACADEMY WALLET & INTERNAL STAFF FEE EXEMPTION TESTS
     ======================================================================== */
  await runTest("5.1 Academy Wallet pays tuition, exam, carryover; internal STAFF caregiver stays fee-waived (₦0)", async () => {
    const { engine } = createHarness();
    // Fund public student's Academy Wallet with ₦60,000.00
    const { intent } = engine.createPaymentIntent({
      ownerUid: "student-1",
      ownerRole: "ACADEMY_STUDENT",
      walletType: "ACADEMY",
      amountKobo: 6_000_000,
      gateway: "FLUTTERWAVE",
      reference: "VACS-AWL-STU1",
    });
    await engine.processGatewayVerification({
      provider: "FLUTTERWAVE",
      reference: intent.reference,
      eventId: "EVT-ACA-1",
      signatureValid: true,
      gatewayStatus: "successful",
      currency: "NGN",
      verifiedAmountKobo: 6_000_000,
    });

    const tuition = await engine.processAcademyWalletCharge({
      userId: "student-1",
      ownerRole: "ACADEMY_STUDENT",
      isInternalStaff: false,
      itemType: "TIER",
      itemId: "TIER_1",
      itemTitle: "Level 1 — PCA",
      amountKobo: 3_500_000, // ₦35,000
      actorUid: "student-1",
      actorEmail: "student1@example.com",
    });
    assert.equal(tuition.staffExempt, false);
    assert.equal(tuition.transaction!.transactionType, "TUITION_PAYMENT");
    assert.equal(tuition.wallet!.availableBalanceKobo, 2_500_000);

    const carryover = await engine.processAcademyWalletCharge({
      userId: "student-1",
      ownerRole: "ACADEMY_STUDENT",
      isInternalStaff: false,
      itemType: "PRACTICAL_CARRYOVER",
      itemId: "CARRYOVER-PRACTICAL-STANDARD",
      itemTitle: "Practical Training Carryover",
      amountKobo: 1_000_000, // ₦10,000
      actorUid: "student-1",
      actorEmail: "student1@example.com",
    });
    assert.equal(carryover.transaction!.transactionType, "PRACTICAL_CARRYOVER");
    assert.equal(carryover.wallet!.availableBalanceKobo, 1_500_000);

    const exam = await engine.processAcademyWalletCharge({
      userId: "student-1",
      ownerRole: "ACADEMY_STUDENT",
      isInternalStaff: false,
      itemType: "EXAM_RETAKE",
      itemId: "EXAM-TIER_1",
      itemTitle: "Exam Retake",
      amountKobo: 500_000, // ₦5,000
      actorUid: "student-1",
      actorEmail: "student1@example.com",
    });
    assert.equal(exam.transaction!.transactionType, "EXAM_FEE");
    assert.equal(exam.wallet!.availableBalanceKobo, 1_000_000);

    // Internal VACS Staff caregiver keeps ₦0 exemption
    const staffWaiver = await engine.processAcademyWalletCharge({
      userId: "caregiver-staff-1",
      ownerRole: "CAREGIVER",
      isInternalStaff: true,
      itemType: "TIER",
      itemId: "TIER_2",
      itemTitle: "Level 2 — HCA",
      amountKobo: 4_500_000,
      actorUid: "caregiver-staff-1",
      actorEmail: "cg1@visitingangels.com.ng",
    });
    assert.equal(staffWaiver.staffExempt, true);
    assert.equal(staffWaiver.amountKobo, 0);
    assert.equal(staffWaiver.wallet, null);
  });

  /* ========================================================================
     6. HTTP RBAC & PORTAL ISOLATION TESTS
     ======================================================================== */
  await runTest("6.1 HTTP routes strictly enforce RBAC, cross-family isolation, and ops-only status stripping", async () => {
    const { app, engine } = createHarness();
    // Seed a client wallet so operational-status returns real rows
    const { intent } = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      ownerName: "Chief Okonkwo Family",
      walletType: "CARE",
      amountKobo: 1_200_000,
      gateway: "PAYSTACK",
      reference: "VACS-CWL-HTTP1",
    });
    await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-HTTP-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 1_200_000,
    });

    await withHttpServer(app, async (baseUrl) => {
      // Unauthenticated -> 401
      const unauthRes = await fetch(`${baseUrl}/api/wallets/care`);
      assert.equal(unauthRes.status, 401);

      // Client A allowed on own Care Wallet
      const clientARes = await fetch(`${baseUrl}/api/wallets/care`, {
        headers: { "x-test-actor": "client-a" },
      });
      assert.equal(clientARes.status, 200);
      const clientABody = (await clientARes.json()) as any;
      assert.equal(clientABody.wallet.availableBalanceKobo, 1_200_000);
      assert.equal(clientABody.canMutateCareWallet, true);

      // Cross-family request blocked with 403
      const crossFam = await fetch(`${baseUrl}/api/wallets/care?ownerUid=client-a`, {
        headers: { "x-test-actor": "client-b" },
      });
      assert.equal(crossFam.status, 403);

      // Read-only recipient can view, cannot pause
      const roView = await fetch(`${baseUrl}/api/wallets/care?ownerUid=client-a`, {
        headers: { "x-test-actor": "client-readonly" },
      });
      assert.equal(roView.status, 200);
      const roBody = (await roView.json()) as any;
      assert.equal(roBody.canMutateCareWallet, false);

      const roPause = await fetch(`${baseUrl}/api/wallets/care/pause`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-test-actor": "client-readonly",
        },
        body: JSON.stringify({ ownerUid: "client-a", shiftDate: "2026-12-28" }),
      });
      assert.equal(roPause.status, 403);

      // Client blocked from Academy Wallet & Pay endpoint
      const clientAca = await fetch(`${baseUrl}/api/wallets/academy`, {
        headers: { "x-test-actor": "client-a" },
      });
      assert.equal(clientAca.status, 403);
      const clientAcaPay = await fetch(`${baseUrl}/api/wallets/academy/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-actor": "client-a" },
        body: JSON.stringify({ itemType: "TIER", itemId: "TIER_1" }),
      });
      assert.equal(clientAcaPay.status, 403);

      // Student allowed on /api/wallets/academy, blocked from Care Wallet and Super Admin
      const stuAca = await fetch(`${baseUrl}/api/wallets/academy`, {
        headers: { "x-test-actor": "student" },
      });
      assert.equal(stuAca.status, 200);
      const stuCare = await fetch(`${baseUrl}/api/wallets/care`, {
        headers: { "x-test-actor": "student" },
      });
      assert.equal(stuCare.status, 403);
      const stuSuper = await fetch(`${baseUrl}/api/superadmin/wallets/overview`, {
        headers: { "x-test-actor": "student" },
      });
      assert.equal(stuSuper.status, 403);

      // Coordinator & RN receive ONLY operational status strings, zero Naira/kobo fields!
      for (const opsActor of ["coordinator", "rn"]) {
        const opsRes = await fetch(`${baseUrl}/api/wallets/operational-status`, {
          headers: { "x-test-actor": opsActor },
        });
        assert.equal(opsRes.status, 200);
        const opsBody = (await opsRes.json()) as any;
        assert.ok(Array.isArray(opsBody.statuses) && opsBody.statuses.length === 1);
        const row = opsBody.statuses[0];
        assert.deepEqual(Object.keys(row).sort(), [
          "beneficiaryId",
          "clientId",
          "clientName",
          "operationalStatus",
        ]);
        assert.equal(row.operationalStatus, "FUNDED");
        assert.equal(row.availableBalanceKobo, undefined);

        // Ops cannot view full Care Wallet, Super Admin overview, or adjust wallets
        assert.equal(
          (await fetch(`${baseUrl}/api/wallets/care`, { headers: { "x-test-actor": opsActor } })).status,
          403
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/api/superadmin/wallets/overview`, {
              headers: { "x-test-actor": opsActor },
            })
          ).status,
          403
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/api/superadmin/wallets/adjust`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-test-actor": opsActor },
              body: JSON.stringify({ walletId: "x", adjustmentKind: "CREDIT", amountNgn: 100, reason: "test" }),
            })
          ).status,
          403
        );
      }

      // Caregiver receives 403 on Care Wallet, Operational Status, and Super Admin
      assert.equal(
        (await fetch(`${baseUrl}/api/wallets/care`, { headers: { "x-test-actor": "caregiver" } })).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/wallets/operational-status`, {
            headers: { "x-test-actor": "caregiver" },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/superadmin/wallets/overview`, {
            headers: { "x-test-actor": "caregiver" },
          })
        ).status,
        403
      );

      // Super Admin overview succeeds
      const superRes = await fetch(`${baseUrl}/api/superadmin/wallets/overview`, {
        headers: { "x-test-actor": "superadmin" },
      });
      assert.equal(superRes.status, 200);
      const superBody = (await superRes.json()) as any;
      assert.equal(superBody.careSummary.totalBalanceKobo, 1_200_000);
    });
  });

  /* ========================================================================
     7. AUDIT, SUSPENSION, REFUND WORKFLOW & LEDGER RECONCILIATION TESTS
     ======================================================================== */
  await runTest("7.1 Refunds, manual adjustments, wallet suspension & full reconciliation maintain zero drift", async () => {
    const { engine } = createHarness();
    const { intent, wallet } = engine.createPaymentIntent({
      ownerUid: "client-a",
      ownerRole: "CLIENT",
      walletType: "CARE",
      amountKobo: 5_000_000, // ₦50,000
      gateway: "PAYSTACK",
      reference: "VACS-CWL-AUD1",
    });
    const topup = await engine.processGatewayVerification({
      provider: "PAYSTACK",
      reference: intent.reference,
      eventId: "EVT-AUD-1",
      signatureValid: true,
      gatewayStatus: "success",
      currency: "NGN",
      verifiedAmountKobo: 5_000_000,
    });

    // Manual credit adjustment (+₦5,000) & reversal of manual credit
    const adjCredit = engine.executeManualAdjustment({
      walletId: wallet.walletId,
      adjustmentKind: "CREDIT",
      amountKobo: 500_000,
      reason: "Goodwill onboarding credit adjustment",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
    });
    assert.equal(adjCredit.wallet.availableBalanceKobo, 5_500_000);

    const rev = engine.executeManualAdjustment({
      walletId: wallet.walletId,
      adjustmentKind: "REVERSAL",
      amountKobo: 0,
      relatedTransactionId: adjCredit.transaction.transactionId,
      reason: "Reverse onboarding credit after billing audit",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
    });
    assert.equal(rev.wallet.availableBalanceKobo, 5_000_000);

    // Suspend wallet -> blocks new payment intent creation
    const suspended = engine.setWalletStatus({
      walletId: wallet.walletId,
      status: "SUSPENDED",
      reason: "Temporary compliance review hold",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
    });
    assert.equal(suspended.status, "SUSPENDED");
    assert.throws(
      () =>
        engine.createPaymentIntent({
          ownerUid: "client-a",
          ownerRole: "CLIENT",
          walletType: "CARE",
          amountKobo: 100_000,
          gateway: "PAYSTACK",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "WALLET_SUSPENDED"
    );

    // Reactivate wallet
    engine.setWalletStatus({
      walletId: wallet.walletId,
      status: "ACTIVE",
      reason: "Compliance review cleared",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
    });

    // Refund lifecycle: PENDING_REVIEW -> APPROVE -> VERIFY_SETTLEMENT -> COMPLETE
    const refundReq = await engine.submitRefundRequest({
      ownerUid: "client-a",
      walletType: "CARE",
      sourceTransactionId: topup.transaction!.transactionId,
      amountKobo: 2_000_000, // ₦20,000
      reason: "Family relocated abroad and ending care contract",
      bankDetails: { bankName: "Zenith Bank", accountNumber: "1010101010", accountName: "Family A" },
    });
    assert.equal(refundReq.status, "PENDING_REVIEW");

    // Duplicate refund against same source transaction blocked
    await assert.rejects(
      () =>
        engine.submitRefundRequest({
          ownerUid: "client-a",
          walletType: "CARE",
          sourceTransactionId: topup.transaction!.transactionId,
          amountKobo: 500_000,
          reason: "Duplicate refund attempt",
        }),
      (err: any) => err instanceof WalletEngineError && err.code === "DUPLICATE_REFUND_REQUEST"
    );

    await engine.processRefundAction({
      refundId: refundReq.refundId,
      action: "APPROVE",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      rationale: "Approved contractual balance refund after relocation confirmation",
    });
    await engine.processRefundAction({
      refundId: refundReq.refundId,
      action: "VERIFY_SETTLEMENT",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      rationale: "Bank NIP payout settled to payer Zenith account",
      externalSettlementRef: "NIP-ZEN-998877",
    });
    const completed = await engine.processRefundAction({
      refundId: refundReq.refundId,
      action: "COMPLETE",
      actorUid: "superadmin-1",
      actorEmail: "princewill.iwuoha@gmail.com",
      actorRole: "SUPERADMIN",
      rationale: "Final settlement matched and wallet debited",
    });
    assert.equal(completed.refund.status, "COMPLETED");
    assert.equal(completed.wallet!.availableBalanceKobo, 3_000_000);

    // Reconciliation must show 0 discrepancies across all wallets
    const recon = engine.reconcileAllWallets();
    assert.equal(recon.totalWallets, 1);
    assert.equal(recon.matchedCount, 1);
    assert.equal(recon.discrepancyCount, 0);

    // Audit log trail captured all major operations
    const logs = engine.listAuditLogs(50);
    assert.ok(logs.some((l) => l.action === "WALLET_TOP_UP_VERIFIED"));
    assert.ok(logs.some((l) => l.action === "SUPERADMIN_CREDIT"));
    assert.ok(logs.some((l) => l.action === "SUPERADMIN_REVERSAL"));
    assert.ok(logs.some((l) => l.action === "WALLET_STATUS_CHANGED"));
    assert.ok(logs.some((l) => l.action === "REFUND_COMPLETED"));
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} test suites passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
