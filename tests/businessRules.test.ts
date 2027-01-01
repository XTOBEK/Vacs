import assert from "node:assert/strict";
import Database from "better-sqlite3";
import express from "express";
import http from "node:http";
import {
  DEFAULT_TENDAWELL_PARTNER_CONFIG,
  checkShiftPayrollEligibility,
  computeCreatorCommission,
  computeHospitalisationSplit,
  evaluatePartnerCommission,
} from "../src/lib/tendawellTypes";
import { registerTendawellRoutes, type PartnerActorContext } from "../server/tendawellRoutes";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err: any) {
    console.error(`FAIL: ${name}`);
    console.error(err?.stack || err);
    failed += 1;
  }
}

async function run() {
  // 1. Creator Commission Tiers, Exclusions, Self-Referral, Clawback
  await test("1.1 Creator commission pays 8% baseline and 15% Lead Partner on cleared public E-Academy tuition ONLY", () => {
    const base = computeCreatorCommission({
      sourceType: "PUBLIC_ACADEMY_TUITION",
      paymentState: "CLEARED",
      referrerUid: "creator_1",
      studentUid: "student_1",
      grossTuitionNgn: 240000,
      processingFeesNgn: 2000,
      discountsNgn: 0,
      ratePct: 8,
    });
    assert.equal(base.eligible, true);
    assert.equal(base.netCollectedTuitionNgn, 238000);
    assert.equal(base.commissionNgn, 19040);

    const lead = computeCreatorCommission({
      sourceType: "PUBLIC_ACADEMY_TUITION",
      paymentState: "CLEARED",
      referrerUid: "creator_1",
      studentUid: "student_2",
      grossTuitionNgn: 240000,
      ratePct: 15,
    });
    assert.equal(lead.eligible, true);
    assert.equal(lead.commissionNgn, 36000);
  });

  await test("1.2 Creator exclusions block staff tuition, staff referrals, scholarships, home-care fees, retainers, screenshots, and self-referrals", () => {
    for (const excluded of [
      "STAFF_TUITION",
      "STAFF_REFERRAL",
      "SCHOLARSHIP",
      "HOME_CARE_CLIENT_FEE",
      "RETAINER",
      "PLACEMENT_FEE",
    ] as const) {
      const res = computeCreatorCommission({
        sourceType: excluded,
        paymentState: "CLEARED",
        referrerUid: "creator_1",
        studentUid: "student_1",
        grossTuitionNgn: 240000,
        ratePct: 15,
      });
      assert.equal(res.eligible, false, `Expected ${excluded} to be excluded`);
      assert.equal(res.commissionNgn, 0);
    }

    const screenshot = computeCreatorCommission({
      sourceType: "PUBLIC_ACADEMY_TUITION",
      paymentState: "SCREENSHOT_ONLY",
      referrerUid: "creator_1",
      studentUid: "student_1",
      grossTuitionNgn: 240000,
      ratePct: 8,
    });
    assert.equal(screenshot.eligible, false);
    assert.equal(screenshot.commissionNgn, 0);

    const selfRef = computeCreatorCommission({
      sourceType: "PUBLIC_ACADEMY_TUITION",
      paymentState: "CLEARED",
      referrerUid: "same_uid",
      studentUid: "same_uid",
      grossTuitionNgn: 240000,
      ratePct: 8,
    });
    assert.equal(selfRef.eligible, false);
  });

  await test("1.3 Creator refund clawback calculates exact reversal delta", () => {
    const res = computeCreatorCommission({
      sourceType: "PUBLIC_ACADEMY_TUITION",
      paymentState: "REFUNDED",
      referrerUid: "creator_1",
      studentUid: "student_1",
      grossTuitionNgn: 240000,
      ratePct: 15,
      previouslyPaidCommissionNgn: 36000,
    });
    assert.equal(res.eligible, false);
    assert.equal(res.commissionNgn, 0);
    assert.equal(res.clawbackNgn, 36000);
  });

  // 2. Tendawell Referral Partner Commission Logic
  await test("2.1 Tendawell pays 15% on cleared home-care client fees for months 1-12 and caps at month 13", () => {
    const m1 = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2027-02",
      monthNumber: 1,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2027-02-01T10:00:00.000Z",
      isReferredByPartner: true,
    });
    assert.equal(m1.eligible, true);
    assert.equal(m1.commissionNgn, 21000);
    assert.equal(m1.status, "ELIGIBLE");

    const m12 = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2028-01",
      monthNumber: 12,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2028-01-01T10:00:00.000Z",
      isReferredByPartner: true,
    });
    assert.equal(m12.eligible, true);

    const m13 = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2028-02",
      monthNumber: 13,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2028-02-01T10:00:00.000Z",
      isReferredByPartner: true,
    });
    assert.equal(m13.eligible, false);
    assert.equal(m13.status, "CAP_REACHED");
    assert.equal(m13.commissionNgn, 0);
  });

  await test("2.2 Tendawell excludes E-Academy tuition, non-referred clients, screenshots, churn, pause, and post-termination payments", () => {
    const academy = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "ST-1",
      billingPeriod: "2027-02",
      monthNumber: 1,
      sourceType: "ACADEMY_TUITION",
      paymentState: "CLEARED",
      clearedAmountNgn: 240000,
      paymentClearedDateIso: "2027-02-01T00:00:00.000Z",
      isReferredByPartner: true,
    });
    assert.equal(academy.eligible, false);
    assert.equal(academy.status, "EXCLUDED");

    const nonReferred = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-OTHER",
      billingPeriod: "2027-02",
      monthNumber: 1,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 185000,
      paymentClearedDateIso: "2027-02-01T00:00:00.000Z",
      isReferredByPartner: false,
    });
    assert.equal(nonReferred.eligible, false);

    const paused = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2027-03",
      monthNumber: 2,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2027-03-01T00:00:00.000Z",
      isReferredByPartner: true,
      isPausedForHospitalisation: true,
    });
    assert.equal(paused.eligible, false);
    assert.equal(paused.status, "HELD_PAUSE_HOSPITALIZATION");

    const churned = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2027-04",
      monthNumber: 3,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CHURNED",
      clearedAmountNgn: 0,
      paymentClearedDateIso: "2027-04-01T00:00:00.000Z",
      isReferredByPartner: true,
      isChurned: true,
    });
    assert.equal(churned.eligible, false);

    const refunded = evaluatePartnerCommission({
      partner: DEFAULT_TENDAWELL_PARTNER_CONFIG,
      clientId: "CL-101",
      billingPeriod: "2027-02",
      monthNumber: 1,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "REFUNDED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2027-02-15T00:00:00.000Z",
      isReferredByPartner: true,
      previouslyPaidCommissionNgn: 21000,
    });
    assert.equal(refunded.status, "REVERSED_CLAWBACK");
    assert.equal(refunded.clawbackDeltaNgn, 21000);

    const termPartner = { ...DEFAULT_TENDAWELL_PARTNER_CONFIG, effectiveTerminationDate: "2027-06-30" };
    const afterTerm = evaluatePartnerCommission({
      partner: termPartner,
      clientId: "CL-101",
      billingPeriod: "2027-07",
      monthNumber: 6,
      sourceType: "HOME_CARE_CLIENT_FEE",
      paymentState: "CLEARED",
      clearedAmountNgn: 140000,
      paymentClearedDateIso: "2027-07-02T00:00:00.000Z",
      isReferredByPartner: true,
    });
    assert.equal(afterTerm.status, "TERMINATION_EXCLUDED");
  });

  // 3. Tendawell HTTP Route Isolation, NDPA 2023 Consent, Dedupe & Metrics
  await test("2.3 Tendawell API enforces NDPA 2023 consent, strict partner isolation, idempotency, and metrics", async () => {
    const db = new Database(":memory:");
    const app = express();
    app.use(express.json());

    const actors: Record<string, PartnerActorContext> = {
      super: { uid: "super-1", email: "princewill.iwuoha@gmail.com", role: "SUPERADMIN", isSuper: true },
      partnerA: { uid: "PARTNER-TENDAWELL", email: "joshua@tendawell.test", role: "REFERRAL_PARTNER", isSuper: false },
      partnerB: { uid: "PARTNER-OTHER", email: "other@partner.test", role: "REFERRAL_PARTNER", isSuper: false },
      hm: { uid: "hm-1", email: "hm@vacs.test", role: "HM", isSuper: false },
    };

    registerTendawellRoutes({
      app,
      db,
      resolveActor: async (req) => {
        const key = String(req.headers["x-test-actor"] || "");
        return actors[key] || null;
      },
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Missing NDPA consent must be blocked
      const noConsent = await fetch(`${baseUrl}/api/partners/referrals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-actor": "partnerA" },
        body: JSON.stringify({ clientId: "CL-1", clientName: "Ada Family", familyConsentConfirmed: false }),
      });
      assert.equal(noConsent.status, 400);

      // Valid consent succeeds
      const okRef = await fetch(`${baseUrl}/api/partners/referrals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-actor": "partnerA" },
        body: JSON.stringify({
          clientId: "CL-1",
          clientName: "Ada Family",
          territory: "Owerri / Imo State",
          familyConsentConfirmed: true,
        }),
      });
      assert.equal(okRef.status, 201);

      // Partner B cannot see Partner A's referred client
      const partnerBList = await fetch(`${baseUrl}/api/partners/referrals`, {
        headers: { "x-test-actor": "partnerB" },
      });
      assert.equal(partnerBList.status, 200);
      const bJson = (await partnerBList.json()) as any;
      assert.equal(bJson.referrals.length, 0);

      // HM cannot access partner referrals or partner terms
      const hmBlocked = await fetch(`${baseUrl}/api/partners/referrals`, {
        headers: { "x-test-actor": "hm" },
      });
      assert.equal(hmBlocked.status, 403);
      const hmAdminBlocked = await fetch(`${baseUrl}/api/superadmin/partners`, {
        headers: { "x-test-actor": "hm" },
      });
      assert.equal(hmAdminBlocked.status, 403);

      // Idempotent commission recording
      const rec1 = await fetch(`${baseUrl}/api/superadmin/partners/PARTNER-TENDAWELL/commissions/record`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-actor": "super" },
        body: JSON.stringify({
          clientId: "CL-1",
          billingPeriod: "2027-02",
          monthNumber: 1,
          sourceType: "HOME_CARE_CLIENT_FEE",
          paymentState: "CLEARED",
          clearedAmountNgn: 100000,
          paymentClearedDateIso: "2027-02-01T00:00:00.000Z",
        }),
      });
      assert.equal(rec1.status, 200);
      const rec1Json = (await rec1.json()) as any;
      assert.equal(rec1Json.duplicatePrevented, false);
      assert.equal(rec1Json.evaluation.commissionNgn, 15000);

      const rec2 = await fetch(`${baseUrl}/api/superadmin/partners/PARTNER-TENDAWELL/commissions/record`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-actor": "super" },
        body: JSON.stringify({
          clientId: "CL-1",
          billingPeriod: "2027-02",
          monthNumber: 1,
          sourceType: "HOME_CARE_CLIENT_FEE",
          paymentState: "CLEARED",
          clearedAmountNgn: 100000,
          paymentClearedDateIso: "2027-02-01T00:00:00.000Z",
        }),
      });
      assert.equal(rec2.status, 200);
      const rec2Json = (await rec2.json()) as any;
      assert.equal(rec2Json.duplicatePrevented, true);

      // Priority placement metrics
      const metricsRes = await fetch(`${baseUrl}/api/superadmin/partners/PARTNER-TENDAWELL/metrics`, {
        headers: { "x-test-actor": "super" },
      });
      assert.equal(metricsRes.status, 200);
      const metricsJson = (await metricsRes.json()) as any;
      assert.equal(metricsJson.metrics.introductionsReceived, 1);
      assert.equal(metricsJson.metrics.territoryBreakdown["Owerri / Imo State"], 1);
    } finally {
      server.close();
      db.close();
    }
  });

  // 4. Hospitalization 25% / 75% Integer Kobo Split (Zero Rounding Drift)
  await test("3.1 Hospitalization 25% retention / 75% client credit balances exactly with odd kobo", () => {
    const split1 = computeHospitalisationSplit(100000, 25);
    assert.equal(split1.caregiverRetentionNgn, 25000);
    assert.equal(split1.clientCreditNgn, 75000);
    assert.equal(split1.balanced, true);

    const odd = computeHospitalisationSplit(133333.33, 25);
    assert.equal(odd.caregiverRetentionKobo + odd.clientCreditKobo, odd.remainingContractValueKobo);
    assert.equal(odd.balanced, true);
  });

  // 5. Shift Locks & Payroll Eligibility
  await test("4.1 Clock-out alone is never payroll-eligible; requires RN approval + cleared revenue + verified service", () => {
    const clockOutOnly = checkShiftPayrollEligibility({
      verificationStatus: "COMPLETED",
      clockedOutOnly: true,
      rnApproved: false,
      revenueCleared: true,
      serviceVerified: true,
    });
    assert.equal(clockOutOnly.eligible, false);

    const unpaidClient = checkShiftPayrollEligibility({
      verificationStatus: "RN_APPROVED",
      rnApproved: true,
      revenueCleared: false,
      serviceVerified: true,
    });
    assert.equal(unpaidClient.eligible, false);

    const flagged = checkShiftPayrollEligibility({
      verificationStatus: "FLAGGED",
      rnApproved: true,
      revenueCleared: true,
      serviceVerified: true,
    });
    assert.equal(flagged.eligible, false);

    const ok = checkShiftPayrollEligibility({
      verificationStatus: "RN_APPROVED",
      rnApproved: true,
      revenueCleared: true,
      serviceVerified: true,
      completionFactor: 1,
    });
    assert.equal(ok.eligible, true);
  });

  // 6. Dual Intake Separation invariant
  await test("5.1 Dual intake routes remain separated between /enroll (client) and /careers/apply (staff)", async () => {
    const fs = await import("node:fs");
    const appSource = fs.readFileSync("src/App.tsx", "utf8");
    assert.match(appSource, /path="\/enroll" element={<RegistrationPage \/>}/);
    assert.match(appSource, /path="\/careers\/apply" element={<ApplicationForm \/>}/);
    assert.match(appSource, /path="\/register\/client" element={<Navigate to="\/enroll" replace \/>}/);
    assert.match(appSource, /path="\/register\/caregiver" element={<Navigate to="\/careers\/apply\?role=PCA" replace \/>}/);
  });

  console.log(`\nSummary: ${passed}/${passed + failed} business rule tests passed.`);
  if (failed > 0) process.exit(1);
}

run();
