import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import type Database from "better-sqlite3";
import {
  DEFAULT_TENDAWELL_PARTNER_CONFIG,
  evaluatePartnerCommission,
  type PartnerAgreementStatus,
  type PartnerPaymentVerificationState,
  type PartnerRevenueSourceType,
  type ReferralPartnerConfig,
} from "../src/lib/tendawellTypes";

export interface PartnerActorContext {
  uid: string;
  email: string;
  role: string;
  isSuper: boolean;
  fullName?: string;
}

export interface RegisterTendawellRoutesDeps {
  app: Express;
  db: Database.Database;
  resolveActor: (req: Request) => Promise<PartnerActorContext | null>;
  recordGlobalAudit?: (params: {
    actor?: PartnerActorContext | null;
    action: string;
    details: string;
    targetId?: string;
  }) => void;
}

export function initTendawellTables(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS referral_partners (
      id TEXT PRIMARY KEY,
      legal_name TEXT NOT NULL,
      display_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      partner_code TEXT NOT NULL UNIQUE,
      rate_pct REAL NOT NULL DEFAULT 15,
      duration_months INTEGER NOT NULL DEFAULT 12,
      territory TEXT NOT NULL DEFAULT 'Owerri / Imo State',
      priority_placement INTEGER NOT NULL DEFAULT 1,
      applies_to TEXT NOT NULL DEFAULT 'HOME_CARE_CLIENT_FEES_ONLY',
      agreement_status TEXT NOT NULL DEFAULT 'NEGOTIATION_COUNTER_OFFER',
      effective_start_date TEXT,
      effective_termination_date TEXT,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partner_referrals (
      id TEXT PRIMARY KEY,
      partner_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      client_name TEXT NOT NULL,
      territory TEXT NOT NULL,
      qualification_status TEXT NOT NULL DEFAULT 'RECEIVED',
      conversion_status TEXT NOT NULL DEFAULT 'PENDING',
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      family_consent_confirmed INTEGER NOT NULL DEFAULT 0,
      ndpa_notice_version TEXT NOT NULL DEFAULT 'NDPA-2023-v1',
      consent_timestamp_iso TEXT,
      introduced_at_iso TEXT NOT NULL,
      first_response_at_iso TEXT,
      response_time_ms INTEGER,
      converted_at_iso TEXT,
      UNIQUE(partner_id, client_id)
    );

    CREATE TABLE IF NOT EXISTS partner_commissions (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      partner_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      billing_period TEXT NOT NULL,
      month_number INTEGER NOT NULL,
      source_type TEXT NOT NULL,
      payment_state TEXT NOT NULL,
      cleared_amount_ngn REAL NOT NULL DEFAULT 0,
      refunded_amount_ngn REAL NOT NULL DEFAULT 0,
      basis_ngn REAL NOT NULL DEFAULT 0,
      commission_rate_pct REAL NOT NULL,
      commission_ngn REAL NOT NULL DEFAULT 0,
      clawback_delta_ngn REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      payment_reference TEXT,
      created_at_iso TEXT NOT NULL,
      updated_at_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partner_audit_logs (
      id TEXT PRIMARY KEY,
      partner_id TEXT NOT NULL,
      actor_uid TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT,
      before_json TEXT,
      after_json TEXT,
      reason TEXT,
      created_at_iso TEXT NOT NULL
    );
  `);

  const existing = db
    .prepare("SELECT id FROM referral_partners WHERE id = ?")
    .get(DEFAULT_TENDAWELL_PARTNER_CONFIG.id);

  if (!existing) {
    db.prepare(`
      INSERT INTO referral_partners (
        id, legal_name, display_name, contact_name, partner_code,
        rate_pct, duration_months, territory, priority_placement,
        applies_to, agreement_status, effective_start_date, effective_termination_date, updated_at_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_TENDAWELL_PARTNER_CONFIG.id,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.legalName,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.displayName,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.contactName,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.partnerCode,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.ratePct,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.durationMonths,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.territory,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.priorityPlacement ? 1 : 0,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.appliesTo,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.agreementStatus,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.effectiveStartDate,
      DEFAULT_TENDAWELL_PARTNER_CONFIG.effectiveTerminationDate,
      new Date().toISOString()
    );
  }
}

function mapPartnerRow(row: any): ReferralPartnerConfig {
  return {
    id: String(row.id),
    legalName: String(row.legal_name),
    displayName: String(row.display_name),
    contactName: String(row.contact_name),
    partnerCode: String(row.partner_code),
    ratePct: Number(row.rate_pct || 0),
    durationMonths: Math.max(1, Number(row.duration_months || 12)),
    territory: String(row.territory || "Owerri / Imo State"),
    priorityPlacement: Boolean(row.priority_placement),
    appliesTo: "HOME_CARE_CLIENT_FEES_ONLY",
    agreementStatus: String(row.agreement_status || "NEGOTIATION_COUNTER_OFFER") as PartnerAgreementStatus,
    effectiveStartDate: row.effective_start_date || null,
    effectiveTerminationDate: row.effective_termination_date || null,
    updatedAtIso: String(row.updated_at_iso),
  };
}

function isSuperAdminActor(actor: PartnerActorContext | null): boolean {
  if (!actor) return false;
  return Boolean(actor.isSuper || actor.role === "SUPERADMIN" || actor.email === "princewill.iwuoha@gmail.com");
}

function isPartnerActor(actor: PartnerActorContext | null): boolean {
  if (!actor) return false;
  return actor.role === "REFERRAL_PARTNER" || actor.role === "TENDAWELL_PARTNER";
}

function recordPartnerAudit(
  db: Database.Database,
  params: {
    partnerId: string;
    actor: PartnerActorContext;
    action: string;
    targetId?: string;
    before?: unknown;
    after?: unknown;
    reason?: string;
  }
) {
  const id = `PAUD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  db.prepare(`
    INSERT INTO partner_audit_logs (
      id, partner_id, actor_uid, actor_role, action, target_id, before_json, after_json, reason, created_at_iso
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.partnerId,
    params.actor.uid,
    params.actor.role,
    params.action,
    params.targetId || null,
    params.before !== undefined ? JSON.stringify(params.before) : null,
    params.after !== undefined ? JSON.stringify(params.after) : null,
    params.reason || null,
    new Date().toISOString()
  );
}

export function registerTendawellRoutes({
  app,
  db,
  resolveActor,
  recordGlobalAudit,
}: RegisterTendawellRoutesDeps) {
  initTendawellTables(db);

  // Super Admin ONLY: List configurable referral partners
  app.get("/api/superadmin/partners", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor)) {
      return res.status(403).json({ error: "Only Super Admin can manage referral partner terms." });
    }
    const rows = db.prepare("SELECT * FROM referral_partners ORDER BY updated_at_iso DESC").all() as any[];
    return res.json({ partners: rows.map(mapPartnerRow) });
  });

  // Super Admin ONLY: Create / update partner terms (configurable rate, duration, territory, priority placement)
  app.post("/api/superadmin/partners", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor)) {
      return res.status(403).json({ error: "Only Super Admin can update referral partner terms." });
    }

    const b = req.body || {};
    const id = String(b.id || DEFAULT_TENDAWELL_PARTNER_CONFIG.id).trim();
    const ratePct = Math.min(50, Math.max(0, Number(b.ratePct ?? 15)));
    const durationMonths = Math.min(36, Math.max(1, Math.floor(Number(b.durationMonths ?? 12))));
    const allowedStatuses: PartnerAgreementStatus[] = [
      "NEGOTIATION_COUNTER_OFFER",
      "ACTIVE",
      "PAUSED",
      "TERMINATED",
    ];
    const agreementStatus: PartnerAgreementStatus = allowedStatuses.includes(b.agreementStatus)
      ? b.agreementStatus
      : "NEGOTIATION_COUNTER_OFFER";
    const nowIso = new Date().toISOString();

    const prevRow = db.prepare("SELECT * FROM referral_partners WHERE id = ?").get(id) as any;
    const before = prevRow ? mapPartnerRow(prevRow) : null;

    if (prevRow) {
      db.prepare(`
        UPDATE referral_partners
        SET legal_name = ?, display_name = ?, contact_name = ?, rate_pct = ?,
            duration_months = ?, territory = ?, priority_placement = ?,
            agreement_status = ?, effective_start_date = ?, effective_termination_date = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(
        String(b.legalName || prevRow.legal_name).trim(),
        String(b.displayName || prevRow.display_name).trim(),
        String(b.contactName || prevRow.contact_name).trim(),
        ratePct,
        durationMonths,
        String(b.territory || prevRow.territory).trim(),
        b.priorityPlacement !== undefined ? (b.priorityPlacement ? 1 : 0) : prevRow.priority_placement,
        agreementStatus,
        b.effectiveStartDate ?? prevRow.effective_start_date ?? null,
        b.effectiveTerminationDate ?? prevRow.effective_termination_date ?? null,
        nowIso,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO referral_partners (
          id, legal_name, display_name, contact_name, partner_code,
          rate_pct, duration_months, territory, priority_placement,
          applies_to, agreement_status, effective_start_date, effective_termination_date, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'HOME_CARE_CLIENT_FEES_ONLY', ?, ?, ?, ?)
      `).run(
        id,
        String(b.legalName || "Taskit Technology Limited").trim(),
        String(b.displayName || "Partner").trim(),
        String(b.contactName || "").trim(),
        String(b.partnerCode || `VACS-${id.replace(/[^A-Z0-9]/gi, "").slice(0, 10).toUpperCase()}`).trim(),
        ratePct,
        durationMonths,
        String(b.territory || "Owerri / Imo State").trim(),
        b.priorityPlacement ? 1 : 0,
        agreementStatus,
        b.effectiveStartDate || null,
        b.effectiveTerminationDate || null,
        nowIso
      );
    }

    const saved = mapPartnerRow(db.prepare("SELECT * FROM referral_partners WHERE id = ?").get(id));
    recordPartnerAudit(db, {
      partnerId: id,
      actor,
      action: prevRow ? "PARTNER_TERMS_UPDATED" : "PARTNER_CREATED",
      targetId: id,
      before,
      after: saved,
      reason: String(b.reason || "Updated configurable partner terms."),
    });
    recordGlobalAudit?.({
      actor,
      action: "PARTNER_TERMS_UPDATED",
      details: `Updated referral partner ${saved.displayName} (${saved.ratePct}% for ${saved.durationMonths}mo, status=${saved.agreementStatus}).`,
      targetId: id,
    });
    return res.json({ success: true, partner: saved });
  });

  // Super Admin ONLY: Priority placement performance metrics
  app.get("/api/superadmin/partners/:partnerId/metrics", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor)) {
      return res.status(403).json({ error: "Only Super Admin can view partner performance metrics." });
    }
    const partnerId = String(req.params.partnerId || "").trim();
    const partnerRow = db.prepare("SELECT * FROM referral_partners WHERE id = ?").get(partnerId) as any;
    if (!partnerRow) return res.status(404).json({ error: "Referral partner not found." });

    const referrals = db
      .prepare("SELECT * FROM partner_referrals WHERE partner_id = ?")
      .all(partnerId) as any[];
    const responseTimes = referrals
      .map((r) => Number(r.response_time_ms || 0))
      .filter((n) => Number.isFinite(n) && n > 0);
    const qualifiedCount = referrals.filter((r) =>
      ["QUALIFIED", "CONVERTED"].includes(String(r.qualification_status || "").toUpperCase())
    ).length;
    const convertedCount = referrals.filter(
      (r) => String(r.conversion_status || "").toUpperCase() === "CONVERTED"
    ).length;
    const territoryBreakdown: Record<string, number> = {};
    for (const r of referrals) {
      const t = String(r.territory || "Unspecified");
      territoryBreakdown[t] = (territoryBreakdown[t] || 0) + 1;
    }

    return res.json({
      partner: mapPartnerRow(partnerRow),
      metrics: {
        introductionsReceived: referrals.length,
        qualifiedIntroductions: qualifiedCount,
        conversions: convertedCount,
        conversionRatePct: referrals.length > 0 ? Math.round((convertedCount / referrals.length) * 100) : 0,
        avgResponseTimeMs:
          responseTimes.length > 0
            ? Math.round(responseTimes.reduce((s, x) => s + x, 0) / responseTimes.length)
            : null,
        territoryBreakdown,
      },
    });
  });

  // Super Admin ONLY: Record / recalculate a partner commission (server-authoritative & idempotent)
  app.post("/api/superadmin/partners/:partnerId/commissions/record", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor)) {
      return res.status(403).json({ error: "Only Super Admin can record partner commissions." });
    }
    const partnerId = String(req.params.partnerId || "").trim();
    const partnerRow = db.prepare("SELECT * FROM referral_partners WHERE id = ?").get(partnerId) as any;
    if (!partnerRow) return res.status(404).json({ error: "Referral partner not found." });
    const partner = mapPartnerRow(partnerRow);

    const b = req.body || {};
    const clientId = String(b.clientId || "").trim();
    const billingPeriod = String(b.billingPeriod || "").trim();
    if (!clientId || !billingPeriod) {
      return res.status(400).json({ error: "clientId and billingPeriod are required." });
    }

    const referralRow = db
      .prepare("SELECT * FROM partner_referrals WHERE partner_id = ? AND client_id = ?")
      .get(partnerId, clientId) as any;

    const idempotencyKey = `${partnerId}:${clientId}:${billingPeriod}`;
    const existingComm = db
      .prepare("SELECT * FROM partner_commissions WHERE idempotency_key = ?")
      .get(idempotencyKey) as any;

    const previouslyPaidCommissionNgn =
      existingComm && existingComm.status === "PAID"
        ? Number(existingComm.commission_ngn || 0)
        : Number(b.previouslyPaidCommissionNgn || 0);

    const evalResult = evaluatePartnerCommission({
      partner,
      clientId,
      billingPeriod,
      monthNumber: Number(b.monthNumber || 1),
      sourceType: String(b.sourceType || "HOME_CARE_CLIENT_FEE") as PartnerRevenueSourceType,
      paymentState: String(b.paymentState || "PENDING_TRANSFER") as PartnerPaymentVerificationState,
      clearedAmountNgn: Number(b.clearedAmountNgn || 0),
      refundedAmountNgn: Number(b.refundedAmountNgn || 0),
      paymentClearedDateIso: String(b.paymentClearedDateIso || new Date().toISOString()),
      isReferredByPartner: Boolean(referralRow || b.verifiedAttributionOverride === true),
      isPausedForHospitalisation: Boolean(b.isPausedForHospitalisation),
      isChurned: Boolean(b.isChurned),
      previouslyPaidCommissionNgn,
    });

    // Idempotent return if exact same state already recorded without a refund/reversal change
    if (
      existingComm &&
      existingComm.payment_state === String(b.paymentState || "PENDING_TRANSFER") &&
      Number(existingComm.cleared_amount_ngn || 0) === Number(b.clearedAmountNgn || 0) &&
      Number(existingComm.refunded_amount_ngn || 0) === Number(b.refundedAmountNgn || 0)
    ) {
      return res.json({
        success: true,
        duplicatePrevented: true,
        commission: existingComm,
        evaluation: evalResult,
      });
    }

    const nowIso = new Date().toISOString();
    const commId = existingComm?.id || `PCOM-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    if (existingComm) {
      db.prepare(`
        UPDATE partner_commissions
        SET payment_state = ?, cleared_amount_ngn = ?, refunded_amount_ngn = ?,
            basis_ngn = ?, commission_rate_pct = ?, commission_ngn = ?, clawback_delta_ngn = ?,
            status = ?, reason = ?, payment_reference = ?, updated_at_iso = ?
        WHERE id = ?
      `).run(
        String(b.paymentState || "PENDING_TRANSFER"),
        Number(b.clearedAmountNgn || 0),
        Number(b.refundedAmountNgn || 0),
        evalResult.basisNgn,
        partner.ratePct,
        evalResult.commissionNgn,
        evalResult.clawbackDeltaNgn,
        evalResult.status,
        evalResult.reason,
        b.paymentReference || existingComm.payment_reference || null,
        nowIso,
        commId
      );
    } else {
      db.prepare(`
        INSERT INTO partner_commissions (
          id, idempotency_key, partner_id, client_id, billing_period, month_number,
          source_type, payment_state, cleared_amount_ngn, refunded_amount_ngn,
          basis_ngn, commission_rate_pct, commission_ngn, clawback_delta_ngn,
          status, reason, payment_reference, created_at_iso, updated_at_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        commId,
        idempotencyKey,
        partnerId,
        clientId,
        billingPeriod,
        Math.max(1, Math.floor(Number(b.monthNumber || 1))),
        String(b.sourceType || "HOME_CARE_CLIENT_FEE"),
        String(b.paymentState || "PENDING_TRANSFER"),
        Number(b.clearedAmountNgn || 0),
        Number(b.refundedAmountNgn || 0),
        evalResult.basisNgn,
        partner.ratePct,
        evalResult.commissionNgn,
        evalResult.clawbackDeltaNgn,
        evalResult.status,
        evalResult.reason,
        b.paymentReference || null,
        nowIso,
        nowIso
      );
    }

    recordPartnerAudit(db, {
      partnerId,
      actor,
      action: existingComm ? "PARTNER_COMMISSION_ADJUSTED" : "PARTNER_COMMISSION_RECORDED",
      targetId: commId,
      before: existingComm || null,
      after: evalResult,
      reason: evalResult.reason,
    });

    const saved = db.prepare("SELECT * FROM partner_commissions WHERE id = ?").get(commId);
    return res.json({ success: true, duplicatePrevented: false, commission: saved, evaluation: evalResult });
  });

  // Super Admin ONLY: Full statement for a partner
  app.get("/api/superadmin/partners/:partnerId/statements", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor)) {
      return res.status(403).json({ error: "Only Super Admin can access full partner statements." });
    }
    const partnerId = String(req.params.partnerId || "").trim();
    const rows = db
      .prepare("SELECT * FROM partner_commissions WHERE partner_id = ? ORDER BY created_at_iso DESC")
      .all(partnerId) as any[];
    const auditLogs = db
      .prepare("SELECT * FROM partner_audit_logs WHERE partner_id = ? ORDER BY created_at_iso DESC LIMIT 100")
      .all(partnerId) as any[];
    return res.json({
      partnerId,
      lines: rows,
      totalEligibleNgn: rows
        .filter((r) => r.status === "ELIGIBLE" || r.status === "PAID")
        .reduce((s, r) => s + Number(r.commission_ngn || 0), 0),
      totalClawbackNgn: rows.reduce((s, r) => s + Number(r.clawback_delta_ngn || 0), 0),
      auditLogs,
    });
  });

  // PARTNER-SCOPED: Enroll referred home-care client (requires NDPA 2023 family consent!)
  app.post("/api/partners/referrals", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor) && !isPartnerActor(actor)) {
      return res.status(403).json({ error: "Only authorized referral partners or Super Admin can submit partner referrals." });
    }
    const b = req.body || {};
    const partnerId = isSuperAdminActor(actor)
      ? String(b.partnerId || DEFAULT_TENDAWELL_PARTNER_CONFIG.id).trim()
      : String(actor.uid || DEFAULT_TENDAWELL_PARTNER_CONFIG.id).trim();
    const clientId = String(b.clientId || `PCL-${Date.now()}`).trim();
    const clientName = String(b.clientName || "").trim();
    if (!clientName) return res.status(400).json({ error: "clientName is required." });
    if (b.familyConsentConfirmed !== true) {
      return res.status(400).json({
        error: "NDPA 2023 family consent confirmation is required before sharing referred client information.",
      });
    }

    const nowIso = new Date().toISOString();
    const id = `PREF-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    db.prepare(`
      INSERT INTO partner_referrals (
        id, partner_id, client_id, client_name, territory, qualification_status,
        conversion_status, payment_status, family_consent_confirmed, ndpa_notice_version,
        consent_timestamp_iso, introduced_at_iso
      ) VALUES (?, ?, ?, ?, ?, 'RECEIVED', 'PENDING', 'UNPAID', 1, 'NDPA-2023-v1', ?, ?)
    `).run(
      id,
      partnerId,
      clientId,
      clientName,
      String(b.territory || "Owerri / Imo State").trim(),
      nowIso,
      nowIso
    );
    recordPartnerAudit(db, {
      partnerId,
      actor,
      action: "PARTNER_REFERRAL_SUBMITTED",
      targetId: id,
      after: { clientId, territory: String(b.territory || "Owerri / Imo State").trim(), ndpaConsent: true },
      reason: "Referred home-care client introduced with NDPA 2023 family consent.",
    });
    return res.status(201).json({ success: true, id, clientId, paymentStatus: "UNPAID" });
  });

  // PARTNER-SCOPED: Read ONLY own referred clients & payment status (NO other clients/payroll/wallets/academy)
  app.get("/api/partners/referrals", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor) && !isPartnerActor(actor)) {
      return res.status(403).json({ error: "Access denied. Referral partner scope only." });
    }
    const partnerId = isSuperAdminActor(actor)
      ? String(req.query.partnerId || DEFAULT_TENDAWELL_PARTNER_CONFIG.id).trim()
      : String(actor.uid).trim();

    const rows = db
      .prepare(`
        SELECT id, partner_id, client_id, client_name, territory,
               qualification_status, conversion_status, payment_status,
               family_consent_confirmed, ndpa_notice_version, consent_timestamp_iso, introduced_at_iso
        FROM partner_referrals
        WHERE partner_id = ?
        ORDER BY introduced_at_iso DESC
      `)
      .all(partnerId);
    return res.json({ partnerId, referrals: rows });
  });

  // PARTNER-SCOPED: Read ONLY own commission statement
  app.get("/api/partners/statements", async (req: Request, res: Response) => {
    const actor = await resolveActor(req);
    if (!actor) return res.status(401).json({ error: "Authentication required." });
    if (!isSuperAdminActor(actor) && !isPartnerActor(actor)) {
      return res.status(403).json({ error: "Access denied. Referral partner scope only." });
    }
    const partnerId = isSuperAdminActor(actor)
      ? String(req.query.partnerId || DEFAULT_TENDAWELL_PARTNER_CONFIG.id).trim()
      : String(actor.uid).trim();

    const rows = db
      .prepare(`
        SELECT id, client_id, billing_period, month_number, source_type, payment_state,
               basis_ngn, commission_rate_pct, commission_ngn, clawback_delta_ngn, status, reason, updated_at_iso
        FROM partner_commissions
        WHERE partner_id = ?
        ORDER BY created_at_iso DESC
      `)
      .all(partnerId) as any[];
    return res.json({
      partnerId,
      statements: rows,
      totalEligibleNgn: rows
        .filter((r) => r.status === "ELIGIBLE" || r.status === "PAID")
        .reduce((s, r) => s + Number(r.commission_ngn || 0), 0),
    });
  });
}
