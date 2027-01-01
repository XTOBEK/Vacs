import assert from "node:assert/strict";
import fs from "node:fs";

/**
 * Firestore Security Rules Policy Verification Suite
 *
 * Static structural assertions verifying negative security guarantees in firestore.rules.
 * NOTE: Full Firebase Local Emulator execution requires Java + @firebase/rules-unit-testing;
 * this suite verifies rule structure deterministically without requiring Java in CI/container.
 */

const rules = fs.readFileSync("firestore.rules", "utf8");
let passed = 0;
let failed = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err: any) {
    console.error(`FAIL: ${name}`);
    console.error(err?.message || err);
    failed += 1;
  }
}

function getBlock(header: string): string {
  const start = rules.indexOf(header);
  assert.ok(start >= 0, `Missing rule block: ${header}`);
  const bodyStart = rules.indexOf("{", start + header.length);
  assert.ok(bodyStart >= 0, `Missing opening brace for block: ${header}`);
  let depth = 0;
  for (let i = bodyStart; i < rules.length; i++) {
    if (rules[i] === "{") {
      depth++;
    } else if (rules[i] === "}") {
      depth--;
      if (depth === 0) {
        return rules.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unclosed rule block: ${header}`);
}

check("1. Default-deny catch-all rule exists", () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{[\s\S]*allow read, write:\s*if false;/);
});

check("2. Email-based admin/HR/HM role checks require email_verified == true", () => {
  const hrFn = getBlock("function isHrOfficer()");
  assert.match(hrFn, /request\.auth\.token\.email_verified == true/);
  const hmFn = getBlock("function isHeadOfAcademy()");
  assert.match(hmFn, /request\.auth\.token\.email_verified == true/);
});

check("3. Client cannot directly write wallets, transactions, refunds, or audit logs", () => {
  for (const coll of [
    "match /wallets/{walletId}",
    "match /wallet_transactions/{transactionId}",
    "match /refund_requests/{refundId}",
    "match /wallet_audit_logs/{logId}",
    "match /partner_commissions/{commissionId}",
    "match /partner_statements/{statementId}",
    "match /partner_audit_logs/{logId}",
  ]) {
    const blk = getBlock(coll);
    assert.match(blk, /allow create, update, delete:\s*if false;/, `${coll} must deny client writes`);
  }
});

check("4. HM (isHeadMaster / isHeadOfAcademy) is blocked from invoices, payouts, payroll_shifts, clients, wallets, partner_referrals", () => {
  for (const coll of [
    "match /wallets/{walletId}",
    "match /partner_referrals/{referralId}",
    "match /partner_commissions/{commissionId}",
  ]) {
    const blk = getBlock(coll);
    assert.doesNotMatch(blk, /isHeadMaster|isHeadOfAcademy/, `${coll} must not grant HM access`);
  }
  for (const optionalColl of [
    "match /invoices/{invoiceId}",
    "match /payouts/{payoutId}",
    "match /payroll_shifts/{shiftId}",
    "match /clients/{clientId}",
  ]) {
    if (rules.includes(optionalColl)) {
      const blk = getBlock(optionalColl);
      assert.doesNotMatch(blk, /isHeadMaster|isHeadOfAcademy/, `${optionalColl} must not grant HM access`);
    }
  }
});

check("5. Referral Partner (Tendawell) is isolated to own referred clients & requires NDPA 2023 consent", () => {
  const refBlk = getBlock("match /partner_referrals/{referralId}");
  assert.match(refBlk, /existing\(\)\.partnerId == request\.auth\.uid/);
  assert.match(refBlk, /incoming\(\)\.partnerId == request\.auth\.uid/);
  assert.match(refBlk, /incoming\(\)\.familyConsentConfirmed == true/);

  const commBlk = getBlock("match /partner_commissions/{commissionId}");
  assert.match(commBlk, /existing\(\)\.partnerId == request\.auth\.uid/);
  assert.match(commBlk, /allow create, update, delete:\s*if false;/);
});

check("6. Caregiver shift updates cannot set RN_APPROVED/LOCKED/payroll fields", () => {
  const shiftBlk = getBlock("match /shifts/{shiftId}");
  assert.match(shiftBlk, /affectedKeys\(\)\.hasOnly\(/);
  assert.doesNotMatch(shiftBlk, /incoming\(\)\.status in \[[^\]]*'RN_APPROVED'/);
});

check("7. Coordinator territory bounds enforced on proof_of_service, trip_pings, and reprimands", () => {
  assert.match(getBlock("match /proof_of_service/{proofId}"), /isStateCoordinator\(\) && matchesCallerState\(existing\(\)\)/);
  assert.match(getBlock("match /trip_pings/{pingId}"), /isStateCoordinator\(\) && matchesCallerState\(existing\(\)\)/);
  assert.match(getBlock("match /reprimands/{strikeId}"), /isStateCoordinator\(\) && matchesCallerState\(existing\(\)\)/);
});

check("8. activeShiftLocks get is restricted (not world-readable to any signed-in user)", () => {
  const lockBlk = getBlock("match /activeShiftLocks/{clientId}");
  assert.doesNotMatch(lockBlk, /allow get:\s*if isValidId\(clientId\) && isSignedIn\(\);/);
  assert.match(lockBlk, /isStaffOps\(\)/);
});

console.log(`\nSummary: ${passed}/${passed + failed} Firestore rules policy assertions passed.`);
if (failed > 0) process.exit(1);
