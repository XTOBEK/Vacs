import assert from "node:assert/strict";
import Database from "better-sqlite3";
import {
  buildReferralUrls,
  generateReferralCodeCandidate,
  isGenericPlaceholderIdentifier,
  isReferralCodeFormat,
  maskRefereeName,
  normalizeUsername,
  validateUsernameFormat,
} from "../src/lib/referralEngine";
import {
  generateUniqueReferralCode,
  isGenericUsernameValue,
  planLegacyReferralMigration,
  validateUsernameServer,
  type LegacyMemberRecord,
} from "../server/referralMigration";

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

function createReferralTestDb() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE user_referrals_profile (
      uid TEXT PRIMARY KEY,
      email TEXT,
      role TEXT,
      user_type TEXT,
      full_name TEXT,
      username TEXT,
      username_key TEXT,
      username_setup_required INTEGER DEFAULT 0,
      referral_code TEXT UNIQUE,
      referral_handle TEXT,
      previous_handles_json TEXT DEFAULT '[]',
      handle_customized INTEGER DEFAULT 0,
      referred_by_uid TEXT,
      referred_by_code TEXT,
      referred_by_handle TEXT,
      referral_migration_status TEXT DEFAULT 'NATIVE',
      legacy_referral_snapshot_json TEXT,
      reward_mode TEXT DEFAULT 'CASH',
      referral_wallet_balance_ngn INTEGER DEFAULT 0,
      referral_invoice_credit_balance_ngn INTEGER DEFAULT 0,
      total_clicks INTEGER DEFAULT 0,
      first_purchase_discount_used INTEGER DEFAULT 0,
      phone TEXT,
      address TEXT,
      bank_name TEXT,
      account_number TEXT,
      account_name TEXT,
      created_at_iso TEXT,
      updated_at_iso TEXT
    );
    CREATE UNIQUE INDEX idx_username_key_unique
      ON user_referrals_profile(lower(username_key))
      WHERE username_key IS NOT NULL AND username_key != '';
    CREATE TABLE referrals (
      id TEXT PRIMARY KEY,
      referrer_uid TEXT NOT NULL,
      referrer_code TEXT,
      referrer_handle TEXT,
      referee_uid TEXT NOT NULL,
      referee_name TEXT,
      referee_masked_name TEXT,
      referee_email TEXT,
      referee_phone TEXT,
      referee_address TEXT,
      program_type TEXT,
      service_tier TEXT,
      reward_mode TEXT,
      status TEXT,
      created_at_iso TEXT
    );
  `);
  return db;
}

function signupMember(
  db: Database.Database,
  params: {
    uid: string;
    email: string;
    fullName: string;
    role: string;
    usernameInput: string;
    referralInput?: string;
    phone?: string;
  }
) {
  const fmt = validateUsernameServer(params.usernameInput);
  if (!fmt.valid) {
    throw new Error(`INVALID_USERNAME:${fmt.error}`);
  }
  const usernameKey = fmt.normalized;
  const taken = db
    .prepare(
      "SELECT uid FROM user_referrals_profile WHERE lower(username_key) = ? AND uid != ? LIMIT 1"
    )
    .get(usernameKey, params.uid) as any;
  if (taken) {
    throw new Error(`USERNAME_TAKEN:@${usernameKey} is already taken.`);
  }

  let referredByUid: string | null = null;
  let referredByCode: string | null = null;
  if (params.referralInput && params.referralInput.trim()) {
    const cleanRef = params.referralInput.trim().replace(/^@+/, "");
    if (isGenericUsernameValue(cleanRef)) {
      throw new Error("INVALID_REFERRAL:Generic placeholder cannot be used as referral code.");
    }
    const referrer = db
      .prepare(
        `SELECT uid, referral_code, username_key, phone, email
         FROM user_referrals_profile
         WHERE upper(referral_code) = upper(?) OR lower(username_key) = lower(?)
         LIMIT 1`
      )
      .get(cleanRef, cleanRef) as any;
    if (!referrer) {
      throw new Error("INVALID_REFERRAL:Referral code not found.");
    }
    if (
      referrer.uid === params.uid ||
      (params.email && referrer.email.toLowerCase() === params.email.toLowerCase()) ||
      (params.phone && referrer.phone && referrer.phone === params.phone)
    ) {
      throw new Error("SELF_REFERRAL:You cannot refer yourself.");
    }
    referredByUid = referrer.uid;
    referredByCode = referrer.referral_code;
  }

  const usedCodes = new Set(
    (
      db
        .prepare("SELECT referral_code FROM user_referrals_profile WHERE referral_code IS NOT NULL")
        .all() as any[]
    ).map((r) => String(r.referral_code))
  );
  const referralCode = generateUniqueReferralCode(usedCodes);
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO user_referrals_profile (
      uid, email, role, user_type, full_name, username, username_key, username_setup_required,
      referral_code, referral_handle, referred_by_uid, referred_by_code, phone, created_at_iso, updated_at_iso
    ) VALUES (?, ?, ?, 'PUBLIC', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.uid,
    params.email.toLowerCase(),
    params.role,
    params.fullName,
    usernameKey,
    usernameKey,
    referralCode,
    usernameKey,
    referredByUid,
    referredByCode,
    params.phone || "",
    nowIso,
    nowIso
  );

  if (referredByUid) {
    db.prepare(
      `INSERT INTO referrals (
        id, referrer_uid, referrer_code, referrer_handle, referee_uid, referee_name,
        referee_masked_name, referee_email, referee_phone, program_type, reward_mode, status, created_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACADEMY', 'CASH', 'PENDING_PAYMENT', ?)`
    ).run(
      `REF-${params.uid}`,
      referredByUid,
      referredByCode,
      params.referralInput || referredByCode,
      params.uid,
      params.fullName,
      maskRefereeName(params.fullName),
      params.email.toLowerCase(),
      params.phone || "",
      nowIso
    );
  }

  return {
    uid: params.uid,
    username: usernameKey,
    usernameKey,
    referralCode,
    referredByUid,
    referredByCode,
  };
}

function updateUsername(
  db: Database.Database,
  actorUid: string,
  targetUid: string,
  nextUsernameInput: string
) {
  if (actorUid !== targetUid) {
    throw new Error("FORBIDDEN:You can only update your own username.");
  }
  const fmt = validateUsernameServer(nextUsernameInput);
  if (!fmt.valid) {
    throw new Error(`INVALID_USERNAME:${fmt.error}`);
  }
  const nextKey = fmt.normalized;
  const conflict = db
    .prepare(
      "SELECT uid FROM user_referrals_profile WHERE lower(username_key) = ? AND uid != ? LIMIT 1"
    )
    .get(nextKey, targetUid) as any;
  if (conflict) {
    throw new Error(`USERNAME_TAKEN:@${nextKey} is already taken.`);
  }
  db.prepare(
    `UPDATE user_referrals_profile
     SET username = ?, username_key = ?, referral_handle = ?, username_setup_required = 0, updated_at_iso = ?
     WHERE uid = ?`
  ).run(nextKey, nextKey, nextKey, new Date().toISOString(), targetUid);

  return db
    .prepare("SELECT * FROM user_referrals_profile WHERE uid = ?")
    .get(targetUid) as any;
}

function getPrivacySafeMemberDashboard(db: Database.Database, referrerUid: string) {
  const rows = db
    .prepare("SELECT * FROM referrals WHERE referrer_uid = ? ORDER BY created_at_iso DESC")
    .all(referrerUid) as any[];
  return rows.map((r) => {
    const refereeProf = db
      .prepare("SELECT username_key, full_name FROM user_referrals_profile WHERE uid = ?")
      .get(r.referee_uid) as any;
    return {
      id: r.id,
      refereeUid: r.referee_uid,
      refereeUsername: refereeProf?.username_key || null,
      refereeNameMasked: maskRefereeName(refereeProf?.full_name || r.referee_name),
      programType: r.program_type,
      status: r.status,
      createdAtIso: r.created_at_iso,
    };
  });
}

async function main() {
  // 1 & 2. Unique username validation + duplicate & case-insensitive rejection
  await runTest("1 & 2. Duplicate & case-insensitive username rejection (John_Care vs john_care)", () => {
    const db = createReferralTestDb();
    const first = signupMember(db, {
      uid: "uid_alice",
      email: "alice@example.com",
      fullName: "Alice Okafor",
      role: "CAREGIVER",
      usernameInput: "John_Care",
    });
    assert.equal(first.username, "john_care");
    assert.equal(first.usernameKey, "john_care");
    assert.ok(isReferralCodeFormat(first.referralCode));

    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_bob",
          email: "bob@example.com",
          fullName: "Bob Eze",
          role: "CLIENT",
          usernameInput: "john_care",
        }),
      /USERNAME_TAKEN/
    );

    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_bob_upper",
          email: "bob2@example.com",
          fullName: "Bob Two",
          role: "CLIENT",
          usernameInput: "JOHN_CARE",
        }),
      /USERNAME_TAKEN/
    );
  });

  // 3. Valid referral code -> resolves to referrer UID
  await runTest("3. Signup with valid referral code resolves referredByUid via UID", () => {
    const db = createReferralTestDb();
    const referrer = signupMember(db, {
      uid: "uid_ref_1",
      email: "ref1@example.com",
      fullName: "Chidi Nwosu",
      role: "CLIENT",
      usernameInput: "chidi_care",
    });

    const referee = signupMember(db, {
      uid: "uid_new_1",
      email: "new1@example.com",
      fullName: "Ngozi Obi",
      role: "CLIENT",
      usernameInput: "ngozi_family",
      referralInput: referrer.referralCode,
    });

    assert.equal(referee.referredByUid, "uid_ref_1");
    assert.equal(referee.referredByCode, referrer.referralCode);
    assert.notEqual(referee.referralCode, referrer.referralCode);
  });

  // 4. Signup without referral code
  await runTest("4. Signup without referral code stores referredByUid: null", () => {
    const db = createReferralTestDb();
    const solo = signupMember(db, {
      uid: "uid_solo_1",
      email: "solo@example.com",
      fullName: "Tunde Adeyemi",
      role: "ACADEMY_STUDENT",
      usernameInput: "tunde_pca",
    });
    assert.equal(solo.referredByUid, null);
    assert.ok(isReferralCodeFormat(solo.referralCode));
  });

  // 5. Self-referral rejected
  await runTest("5. Self-referral via own referral code or phone is rejected", () => {
    const db = createReferralTestDb();
    const member = signupMember(db, {
      uid: "uid_self_1",
      email: "self@example.com",
      fullName: "Adaeze Bello",
      role: "CAREGIVER",
      usernameInput: "adaeze_cg",
      phone: "+2348030001111",
    });
    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_self_1",
          email: "self@example.com",
          fullName: "Adaeze Bello",
          role: "CAREGIVER",
          usernameInput: "adaeze_alt",
          referralInput: member.referralCode,
        }),
      /SELF_REFERRAL/
    );
    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_self_clone",
          email: "other@example.com",
          fullName: "Adaeze Clone",
          role: "CLIENT",
          usernameInput: "adaeze_clone",
          phone: "+2348030001111",
          referralInput: member.referralCode,
        }),
      /SELF_REFERRAL/
    );
  });

  // 6. Invalid & generic placeholder referral codes rejected cleanly without wrong attribution
  await runTest("6. Generic user@vacs-member & invalid referral codes are rejected cleanly", () => {
    const db = createReferralTestDb();
    assert.equal(isGenericPlaceholderIdentifier("user@vacs-member"), true);
    assert.equal(isGenericPlaceholderIdentifier("vacs-member"), true);
    assert.equal(validateUsernameFormat("user@vacs-member").valid, false);
    assert.equal(validateUsernameFormat("vacs-member").valid, false);
    assert.equal(validateUsernameFormat("user").valid, false);
    assert.equal(validateUsernameFormat("_leading").valid, false);
    assert.equal(validateUsernameFormat("double__under").valid, false);
    assert.equal(validateUsernameFormat("john_care").valid, true);

    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_bad_ref",
          email: "badref@example.com",
          fullName: "Bad Ref",
          role: "CLIENT",
          usernameInput: "valid_user1",
          referralInput: "user@vacs-member",
        }),
      /INVALID_REFERRAL/
    );
    assert.throws(
      () =>
        signupMember(db, {
          uid: "uid_missing_ref",
          email: "missing@example.com",
          fullName: "Missing Ref",
          role: "CLIENT",
          usernameInput: "valid_user2",
          referralInput: "VACS-NOPE99",
        }),
      /INVALID_REFERRAL/
    );
  });

  // 7. Username rename preserves referralCode, keeps referral history intact & resolves live username by UID
  await runTest("7. Username change preserves referralCode, referral history, and resolves live username by UID", () => {
    const db = createReferralTestDb();
    const referrer = signupMember(db, {
      uid: "uid_john",
      email: "john@example.com",
      fullName: "John Okeke",
      role: "CAREGIVER",
      usernameInput: "john_care",
    });
    const referee = signupMember(db, {
      uid: "uid_mary",
      email: "mary@example.com",
      fullName: "Mary Udoka",
      role: "CLIENT",
      usernameInput: "mary_client",
      referralInput: referrer.referralCode,
    });
    assert.equal(referee.referredByUid, "uid_john");

    const updatedReferrer = updateUsername(db, "uid_john", "uid_john", "john_senior_rn");
    assert.equal(updatedReferrer.username, "john_senior_rn");
    assert.equal(updatedReferrer.referral_code, referrer.referralCode);

    // Update referee's username and confirm referrer's dashboard dynamically sees new username via UID
    updateUsername(db, "uid_mary", "uid_mary", "mary_owerri");
    const safeDash = getPrivacySafeMemberDashboard(db, "uid_john");
    assert.equal(safeDash.length, 1);
    assert.equal(safeDash[0].refereeUid, "uid_mary");
    assert.equal(safeDash[0].refereeUsername, "mary_owerri");
    assert.equal(safeDash[0].refereeNameMasked, "Mary U.");
    // Ensure NO PII fields leaked
    assert.equal((safeDash[0] as any).refereeEmail, undefined);
    assert.equal((safeDash[0] as any).refereePhone, undefined);
    assert.equal((safeDash[0] as any).refereeAddress, undefined);
  });

  // 8 & 9. Legacy migration dry-run, ambiguous/unresolved safety, snapshot preservation & idempotency
  await runTest("8 & 9. Legacy migration dry-run flags generic/ambiguous/unresolved without guessing & is idempotent", () => {
    const legacyRecords: LegacyMemberRecord[] = [
      {
        uid: "uid_leg_1",
        email: "one@example.com",
        fullName: "Grace Okafor",
        username: "user@vacs-member",
        referralHandle: "vacs-member",
      },
      {
        uid: "uid_leg_2",
        email: "two@example.com",
        fullName: "Grace Okafor",
        username: "user@vacs-member",
        referralHandle: "vacs-member",
        referredByHandle: "unique_mentor",
      },
      {
        uid: "uid_mentor",
        email: "mentor@example.com",
        fullName: "Nurse Mentor",
        username: "unique_mentor",
        referralHandle: "unique_mentor",
      },
      {
        uid: "uid_dup_a",
        email: "da@example.com",
        fullName: "Shared A",
        referralHandle: "shared_alias",
      },
      {
        uid: "uid_dup_b",
        email: "db@example.com",
        fullName: "Shared B",
        referralHandle: "shared_alias",
      },
      {
        uid: "uid_ambig_ref",
        email: "ambig@example.com",
        fullName: "Ambiguous Kid",
        username: "ambig_kid",
        referredByHandle: "shared_alias",
      },
      {
        uid: "uid_unres_ref",
        email: "unres@example.com",
        fullName: "Unresolved Kid",
        username: "unres_kid",
        referredByHandle: "non_existent_person",
      },
    ];

    const plan1 = planLegacyReferralMigration(legacyRecords);
    assert.equal(plan1.summary.totalMembers, 7);
    assert.ok(plan1.summary.membersNeedingUpdate >= 6);
    assert.equal(plan1.summary.genericPlaceholderAccountsDetected, 2);
    assert.equal(plan1.summary.referralsResolvedToUid, 1);
    assert.equal(plan1.summary.ambiguousReferralsFlagged, 1);
    assert.equal(plan1.summary.unresolvedReferralsFlagged, 1);

    const byUid = new Map(plan1.items.map((i) => [i.uid, i]));
    // Both generic accounts receive distinct collision-free temp usernames + usernameSetupRequired: true
    const l1 = byUid.get("uid_leg_1")!;
    const l2 = byUid.get("uid_leg_2")!;
    assert.notEqual(l1.nextUsernameKey, l2.nextUsernameKey);
    assert.equal(l1.usernameSetupRequired, true);
    assert.equal(l2.usernameSetupRequired, true);
    assert.ok(isReferralCodeFormat(l1.nextReferralCode));
    assert.ok(isReferralCodeFormat(l2.nextReferralCode));
    assert.notEqual(l1.nextReferralCode, l2.nextReferralCode);
    assert.equal(l1.legacySnapshot.username, "user@vacs-member");

    // Unambiguous referrer resolved to UID
    assert.equal(l2.nextReferredByUid, "uid_mentor");
    assert.equal(l2.migrationStatus, "MIGRATED");

    // Ambiguous & unresolved referrers flagged without guessing
    const amb = byUid.get("uid_ambig_ref")!;
    assert.equal(amb.nextReferredByUid, null);
    assert.equal(amb.migrationStatus, "AMBIGUOUS_REVIEW");

    const unres = byUid.get("uid_unres_ref")!;
    assert.equal(unres.nextReferredByUid, null);
    assert.equal(unres.migrationStatus, "UNRESOLVED");

    // Re-running planner after applying results must be a clean no-op (idempotent)
    const appliedState: LegacyMemberRecord[] = plan1.items.map((item) => ({
      uid: item.uid,
      email: item.email,
      fullName: item.fullName,
      role: item.role,
      username: item.nextUsername,
      usernameKey: item.nextUsernameKey,
      referralCode: item.nextReferralCode,
      referredByUid: item.nextReferredByUid,
      referredByCode: item.nextReferredByCode,
      referralMigrationStatus: item.migrationStatus,
      usernameSetupRequired: item.usernameSetupRequired,
      legacyReferralSnapshot: item.legacySnapshot,
    }));
    const plan2 = planLegacyReferralMigration(appliedState);
    assert.equal(plan2.summary.membersNeedingUpdate, 0);
    assert.equal(plan2.summary.alreadyClean, 7);
  });

  // 10. URL builder encodes /signup?ref= properly and generates unambiguous referral code candidates
  await runTest("10. URL builder prioritizes /signup?ref= and code generator stays unambiguous", () => {
    const code = generateReferralCodeCandidate();
    assert.ok(isReferralCodeFormat(code));
    const urls = buildReferralUrls(code, "https://visitingangels.com.ng");
    assert.equal(urls.signupUrl, `https://visitingangels.com.ng/signup?ref=${code}`);
    assert.equal(urls.homeCareUrl, `https://visitingangels.com.ng/book?ref=${code}`);
    assert.equal(urls.academyUrl, `https://visitingangels.com.ng/academy?ref=${code}`);
    assert.equal(normalizeUsername("  @John_Care  "), "john_care");
  });

  // 11. Unauthorized cross-user username overwrite rejected
  await runTest("11. Unauthorized cross-user username update is blocked", () => {
    const db = createReferralTestDb();
    signupMember(db, {
      uid: "uid_user_a",
      email: "a@example.com",
      fullName: "Member A",
      role: "CLIENT",
      usernameInput: "member_a",
    });
    assert.throws(() => updateUsername(db, "uid_attacker", "uid_user_a", "hijacked"), /FORBIDDEN/);
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main();
