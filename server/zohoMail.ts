import crypto from "crypto";
import type Database from "better-sqlite3";

export type ZohoSenderEmail =
  | "info@visitingangels.com.ng"
  | "academy@visitingangels.com.ng"
  | "hr@visitingangels.com.ng"
  | "careers@visitingangels.com.ng"
  | "billing@visitingangels.com.ng"
  | "superadmin@visitingangels.com.ng";

export type ZohoSenderGroup =
  | "GENERAL_INQUIRIES"
  | "ACADEMY"
  | "HR"
  | "CAREERS"
  | "BILLING_REFERRALS"
  | "SUPERADMIN";

export interface ZohoSenderOption {
  email: ZohoSenderEmail;
  group: ZohoSenderGroup;
  label: string;
  department: string;
}

export const ZOHO_SENDERS: ZohoSenderOption[] = [
  {
    email: "info@visitingangels.com.ng",
    group: "GENERAL_INQUIRIES",
    label: "info@visitingangels.com.ng — General Inquiries & Client Care",
    department: "Client Care & Inquiries",
  },
  {
    email: "academy@visitingangels.com.ng",
    group: "ACADEMY",
    label: "academy@visitingangels.com.ng — VACS Training Academy",
    department: "VACS E-Academy",
  },
  {
    email: "hr@visitingangels.com.ng",
    group: "HR",
    label: "hr@visitingangels.com.ng — Human Resources & Onboarding",
    department: "HR & Compliance",
  },
  {
    email: "careers@visitingangels.com.ng",
    group: "CAREERS",
    label: "careers@visitingangels.com.ng — Careers & Recruitment",
    department: "Talent & Careers",
  },
  {
    email: "billing@visitingangels.com.ng",
    group: "BILLING_REFERRALS",
    label: "billing@visitingangels.com.ng — Billing & Referral Payouts",
    department: "Billing & Payouts",
  },
  {
    email: "superadmin@visitingangels.com.ng",
    group: "SUPERADMIN",
    label: "superadmin@visitingangels.com.ng — Super Admin Office",
    department: "Executive Office",
  },
];

export interface VacsEmailTemplate {
  id: string;
  name: string;
  category: "HR_CAREERS" | "ACADEMY" | "BILLING" | "OPERATIONS" | "CLIENT_CARE";
  defaultSender: ZohoSenderEmail;
  subject: string;
  body: string;
  description: string;
}

export const VACS_EMAIL_TEMPLATES: VacsEmailTemplate[] = [
  {
    id: "interview_invitation",
    name: "Interview Invitation",
    category: "HR_CAREERS",
    defaultSender: "hr@visitingangels.com.ng",
    description: "Invite a caregiver, RN Supervisor, or Branch Coordinator applicant for screening.",
    subject: "VACS Interview Invitation — {{rank}} ({{branch}} Branch)",
    body: `Dear {{full_name}},

Thank you for applying for the {{rank}} role with Visiting Angels Caregivers Solutions (VACS) at our {{branch}} branch.

Your application has passed our initial check, and we would like to invite you for a verification and interview session.

Applicant ID: {{staff_id}}
Branch Hub: {{branch}}

Please bring your valid NIN slip, two guarantor contact details, and your academic credentials (or keep digital copies ready on your portal):
{{portal_link}}

Warm regards,
VACS Human Resources & Recruitment`,
  },
  {
    id: "offer_onboarding",
    name: "Offer Letter & Onboarding",
    category: "HR_CAREERS",
    defaultSender: "hr@visitingangels.com.ng",
    description: "Welcome approved staff across all ranks with their portal link and next KYC steps.",
    subject: "Welcome to VACS — Your {{rank}} Account Is Approved ({{branch}})",
    body: `Dear {{full_name}},

Congratulations! Your VACS application for {{rank}} ({{branch}} branch) has been approved by Super Admin.

Staff / Reference ID: {{staff_id}}
Assigned Portal: {{portal_link}}

Next Steps:
1. Sign in with your registered email and password using the portal link above.
2. Complete your NIN, BVN, Nigerian bank vault, and two guarantor records for field clearance.
3. Visit the VACS Training Academy inside your dashboard to start your weekly modules.

Welcome to the VACS Care Team,
VACS HR & Onboarding`,
  },
  {
    id: "kyc_guarantor_update",
    name: "KYC & Guarantor Verification Update",
    category: "HR_CAREERS",
    defaultSender: "hr@visitingangels.com.ng",
    description: "Notify staff when their KYC, NIN/BVN, or guarantor review status is updated.",
    subject: "VACS KYC & Guarantor Status Update — {{full_name}}",
    body: `Hello {{full_name}},

Your VACS credential and guarantor review for {{rank}} ({{branch}} branch) has been updated.

Staff ID: {{staff_id}}
Status Note: {{status_note}}

Sign in to review your current clearance checklist:
{{portal_link}}

Best regards,
VACS HR & Clinical Compliance`,
  },
  {
    id: "academy_admission",
    name: "Academy Admission & Login",
    category: "ACADEMY",
    defaultSender: "academy@visitingangels.com.ng",
    description: "Welcome email for public paid students and internal free staff Academy learners.",
    subject: "Welcome to VACS Training Academy — Your Classroom Login",
    body: `Dear {{full_name}},

Welcome to the Visiting Angels Caregivers Solutions (VACS) Training Academy!

Track: {{rank}}
Branch Hub: {{branch}}
Learner ID: {{staff_id}}

Open your Academy classroom here:
{{portal_link}}

You will study weekly caregiver chapters step by step and sit timed certification exams guided by our Registered Nurse faculty.

Warm regards,
VACS Training Academy`,
  },
  {
    id: "academy_enrollment_unlocked",
    name: "Academy Course Enrollment Confirmed",
    category: "ACADEMY",
    defaultSender: "academy@visitingangels.com.ng",
    description: "Confirm course enrollment or tuition payment unlock for an Academy level.",
    subject: "VACS Academy Enrollment Confirmed — {{course_level}}",
    body: `Dear {{full_name}},

Your VACS Training Academy course access has been unlocked.

Unlocked Program: {{course_level}}
Reference / ID: {{staff_id}}
Branch Hub: {{branch}}

Sign in to start reading your chapters right away:
{{portal_link}}

Warm regards,
VACS Training Academy`,
  },
  {
    id: "academy_exam_result",
    name: "Academy Exam Result Notice",
    category: "ACADEMY",
    defaultSender: "academy@visitingangels.com.ng",
    description: "Send exam pass/retake notice with score and certificate ID.",
    subject: "VACS Academy Exam Result: {{course_level}} ({{exam_outcome}})",
    body: `Dear {{full_name}},

Your recent VACS Training Academy exam result has been recorded.

Level: {{course_level}}
Outcome: {{exam_outcome}}
Details: {{status_note}}

View your full breakdown and next steps on your Academy dashboard:
{{portal_link}}

Warm regards,
VACS Training Academy`,
  },
  {
    id: "certificate_approved",
    name: "Certificate Approved & Ready",
    category: "ACADEMY",
    defaultSender: "academy@visitingangels.com.ng",
    description: "Notify caregiver or student that Super Admin approved their certificate download or rank promotion.",
    subject: "Congratulations {{full_name}} — Your VACS Certificate Is Approved",
    body: `Dear {{full_name}},

Great news! Your VACS credential and certificate approval has been signed off by Super Admin.

Rank / Credential: {{rank}}
Certificate / Staff ID: {{staff_id}}
Branch Hub: {{branch}}

Log in to view or verify your official certificate:
{{portal_link}}

Well done,
VACS Training Academy & Certification Office`,
  },
  {
    id: "shift_branch_directive",
    name: "Shift & Branch Operations Directive",
    category: "OPERATIONS",
    defaultSender: "superadmin@visitingangels.com.ng",
    description: "Send shift schedules, operational notices, or escalation directives to Coordinators, RNs, or Caregivers.",
    subject: "VACS Operations Directive — {{branch}} Branch",
    body: `Hello {{full_name}},

Please review this operational update for your {{rank}} role at the {{branch}} branch.

Staff ID: {{staff_id}}
Operational Directive:
[Enter directive details here]

Open your operational portal to acknowledge or review active shifts:
{{portal_link}}

Signed,
VACS Operations & Executive Office`,
  },
  {
    id: "client_care_welcome",
    name: "Client Care Plan Welcome",
    category: "CLIENT_CARE",
    defaultSender: "info@visitingangels.com.ng",
    description: "Welcome a family or client after care enrollment or general inquiry.",
    subject: "Welcome to Visiting Angels Caregivers Solutions — Your Care Request",
    body: `Dear {{full_name}},

Thank you for contacting Visiting Angels Caregivers Solutions (VACS) in {{branch}}.

Reference ID: {{staff_id}}
Care Plan / Focus: {{rank}}

Our Registered Nurse Supervisor and Branch Coordinator team will review your care preferences and contact you shortly. You can also access your client portal anytime:
{{portal_link}}

Warm regards,
VACS Client Care Desk`,
  },
  {
    id: "client_payment_confirmed",
    name: "Care Plan Payment Confirmed",
    category: "BILLING",
    defaultSender: "billing@visitingangels.com.ng",
    description: "Receipt confirmation for client care plan invoices and retainer payments.",
    subject: "Payment Confirmed — VACS Care Plan Receipt ({{staff_id}})",
    body: `Dear {{full_name}},

We have confirmed your payment with Visiting Angels Caregivers Solutions (VACS).

Receipt / Invoice Reference: {{staff_id}}
Amount Confirmed: {{amount_ngn}}
Branch Hub: {{branch}}

Your invoice status and care receipts are available in your portal:
{{portal_link}}

Thank you for trusting VACS with your family's care,
VACS Billing & Accounts`,
  },
  {
    id: "referral_payout_sent",
    name: "Referral Payout Sent",
    category: "BILLING",
    defaultSender: "billing@visitingangels.com.ng",
    description: "Notify referrer when a Naira bank payout is approved or marked paid.",
    subject: "VACS Referral Payout Update — {{amount_ngn}}",
    body: `Hello {{full_name}},

Your VACS referral bank payout has been processed by our Billing & Control Center.

Payout ID: {{staff_id}}
Amount: {{amount_ngn}}
Details: {{status_note}}

Check your referral wallet history anytime:
{{portal_link}}

Thank you for sharing VACS,
VACS Billing & Referral Control Center`,
  },
  {
    id: "referral_fraud_alert",
    name: "Referral Fraud Lock Alert",
    category: "BILLING",
    defaultSender: "billing@visitingangels.com.ng",
    description: "Alert Super Admin on blocked self-referral or flagged payout bank attempts with deep link.",
    subject: "ALERT: VACS Referral Fraud Lock Triggered ({{staff_id}})",
    body: `Super Admin Security Alert,

Automated anti-fraud protection flagged and blocked a suspicious referral event.

Flagged Account / Ref: {{full_name}} ({{staff_id}})
Reason: {{status_note}}

Click directly to review in Referral & Fraud Oversight:
{{portal_link}}

VACS Automated Anti-Fraud & Billing Guard`,
  },
  {
    id: "emergency_alert",
    name: "Agency Emergency Alert Notification",
    category: "OPERATIONS",
    defaultSender: "superadmin@visitingangels.com.ng",
    description: "Urgent emergency trigger notification routed to Super Admin, Branch Coordinator, and RN Supervisor.",
    subject: "URGENT EMERGENCY ALERT ({{branch}}): {{course_level}}",
    body: `URGENT VACS EMERGENCY NOTIFICATION

Triggered By: {{full_name}} ({{rank}})
Alert ID: {{staff_id}}
Branch Hub: {{branch}}
Summary: {{status_note}}

All notified leaders (Super Admin, Branch Coordinator, and RN Supervisor) please acknowledge immediately in the Safety & Alerts portal:
{{portal_link}}

VACS Emergency Command Desk`,
  },
  {
    id: "care_recipient_credentials",
    name: "Care Recipient Login & Temporary Password",
    category: "CLIENT_CARE",
    defaultSender: "info@visitingangels.com.ng",
    description: "Email auto-generated first-name username and temporary password to a Care Recipient added by their Family Care Manager.",
    subject: "Welcome to VACS — Your Care Portal Username & Temporary Password",
    body: `Hello {{full_name}},

{{manager_name}} has set up your Visiting Angels Caregivers Solutions (VACS) Care Portal account in {{branch}}.

Your Sign-In Details:
Username: {{username}}
Email: {{email}}
Temporary Password: {{temp_password}}

Open your portal to sign in:
{{portal_link}}

For your safety, you will be asked to choose your own new password as soon as you sign in.

Warm regards,
VACS Client Care Desk`,
  },
  {
    id: "password_security_notice",
    name: "Account Password & Security Update",
    category: "CLIENT_CARE",
    defaultSender: "info@visitingangels.com.ng",
    description: "Confirm password updates or security notifications via the user's assigned VACS department mailbox.",
    subject: "VACS Account Security Notice — {{status_note}}",
    body: `Hello {{full_name}},

This is a quick security update for your Visiting Angels Caregivers Solutions (VACS) account ({{username}}).

Update: {{status_note}}
Account Email: {{email}}
Time: {{timestamp_wat}}

If you did not make this change, please contact your VACS branch team right away or reset your password on your portal:
{{portal_link}}

VACS Account Security Desk`,
  },
  {
    id: "department_relay",
    name: "Cross-Department Handoff & Reply Dispatch",
    category: "OPERATIONS",
    defaultSender: "info@visitingangels.com.ng",
    description: "Route Team Cliq handoff messages between VACS departments (Point A to Point B) with reply-to feedback routing.",
    subject: "VACS Department Dispatch ({{source_dept}} → {{target_dept}})",
    body: `Hello {{full_name}},

A cross-department message has been sent through VACS Team Cliq.

From Department: {{source_dept}} (Sender: {{sender_name}})
To Department: {{target_dept}}
Branch Hub: {{branch}}
Reference ID: {{staff_id}}

Message:
{{status_note}}

Reply Feedback Instructions:
Reply directly to this email (routes to {{reply_to_email}}) or respond inside Team Cliq here:
{{portal_link}}

VACS Team Cliq & Cross-Department Dispatch`,
  },
  {
    id: "newsletter_welcome",
    name: "Care Tips Newsletter Subscription Confirmation",
    category: "CLIENT_CARE",
    defaultSender: "info@visitingangels.com.ng",
    description: "Confirm family care tips newsletter sign-up from the website footer.",
    subject: "Welcome to VACS Family Care Tips & Updates",
    body: `Hello,

Thank you for subscribing to Visiting Angels Caregivers Solutions (VACS) Care Tips & Family Updates using {{email}}.

Every update shares practical non-medical home care guidance, caregiver safety tips, and service updates from our Owerri and Nigeria care coordination team.

Explore care plans or contact our desk anytime:
{{portal_link}}

Warm regards,
VACS Client Care Desk · Owerri, Imo State`,
  },
];

const ALLOWED_ZOHO_REGIONS = new Set(["com", "eu", "in", "com.au", "jp", "uk"]);

export function formatWatTimestamp(dateOrMs: Date | number | string = Date.now()): string {
  const date = typeof dateOrMs === "object" ? dateOrMs : new Date(dateOrMs);
  if (Number.isNaN(date.getTime())) return "N/A WAT";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${parts} WAT`;
}

export function escapeHtml(unsafe: unknown): string {
  return String(unsafe ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderTemplateString(
  template: string,
  variables: Record<string, string | number | undefined | null>
): string {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const val = variables[key];
    if (val === undefined || val === null || String(val).trim() === "") {
      return `{{${key}}}`;
    }
    return String(val);
  });
}

export function buildVacsEmailHtml(
  subject: string,
  plainBody: string,
  senderEmail: string,
  replyTo?: string | null
): string {
  const safeSubject = escapeHtml(subject);
  const paragraphs = String(plainBody || "")
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block
        .split(/\r?\n/)
        .map((line) => {
          const escaped = escapeHtml(line);
          return escaped.replace(
            /(https?:\/\/[^\s<]+)/g,
            '<a href="$1" style="color:#212E61;font-weight:600;text-decoration:underline;">$1</a>'
          );
        })
        .join("<br />");
      return `<p style="margin:0 0 14px 0;line-height:1.65;color:#263044;font-size:14px;">${lines}</p>`;
    })
    .join("");

  const replyLine = replyTo
    ? `<div style="margin-top:4px;">Direct replies route back to: <strong>${escapeHtml(replyTo)}</strong></div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${safeSubject}</title></head>
<body style="margin:0;padding:24px;background-color:#F5F7FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E6EAF0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#212E61;padding:20px 24px;border-bottom:3px solid #CEA663;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#CEA663;">
          Visiting Angels Caregivers Solutions (VACS)
        </div>
        <div style="font-size:18px;font-weight:700;color:#FFFFFF;margin-top:4px;">
          ${safeSubject}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        ${paragraphs}
      </td>
    </tr>
    <tr>
      <td style="background:#F8FAFC;padding:14px 24px;border-top:1px solid #E6EAF0;font-size:12px;color:#667085;">
        Sent via VACS Official Dispatch (${escapeHtml(senderEmail)}) &middot; visitingangels.com.ng
        ${replyLine}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function getSenderGroupForEmail(senderEmail: string): ZohoSenderGroup {
  const norm = String(senderEmail || "").trim().toLowerCase();
  const match = ZOHO_SENDERS.find((s) => s.email === norm);
  return match?.group || "GENERAL_INQUIRIES";
}

export function normalizeSenderEmail(raw?: string): ZohoSenderEmail {
  const clean = String(raw || "").trim().toLowerCase();
  const found = ZOHO_SENDERS.find((s) => s.email === clean);
  return found ? found.email : "info@visitingangels.com.ng";
}

export function getDefaultSenderForRoleOrEvent(
  eventOrCategory?: string,
  userRole?: string
): ZohoSenderEmail {
  const ev = String(eventOrCategory || "").trim().toUpperCase();
  const role = String(userRole || "").trim().toUpperCase();

  if (
    ev.includes("CAREER") ||
    ev.includes("JOB") ||
    ev.includes("APPLICANT_RECEIPT")
  ) {
    return "careers@visitingangels.com.ng";
  }
  if (
    ev.includes("ACADEMY") ||
    ev.includes("STUDENT") ||
    ev.includes("TUITION") ||
    ev.includes("CERT") ||
    ev.includes("EXAM") ||
    role === "ACADEMY_STUDENT" ||
    role === "HM" ||
    role === "HEAD_MASTER"
  ) {
    return "academy@visitingangels.com.ng";
  }
  if (
    ev.includes("BILLING") ||
    ev.includes("INVOICE") ||
    ev.includes("PAYOUT") ||
    ev.includes("REFERRAL") ||
    ev.includes("PAYMENT")
  ) {
    return "billing@visitingangels.com.ng";
  }
  if (
    ev.includes("EMERGENCY") ||
    ev.includes("DIRECTIVE") ||
    ev.includes("SECURITY_ESCALATION") ||
    ev.includes("GEOFENCE") ||
    ev.includes("CAM_CHECKIN_ALERT") ||
    role === "SUPERADMIN"
  ) {
    return "superadmin@visitingangels.com.ng";
  }
  if (
    ev.includes("HR") ||
    ev.includes("KYC") ||
    ev.includes("GUARANTOR") ||
    ev.includes("INTERVIEW") ||
    ev.includes("ONBOARD") ||
    ev.includes("STAFF") ||
    ["CAREGIVER", "RN", "HR", "ADMIN"].includes(role)
  ) {
    return "hr@visitingangels.com.ng";
  }
  return "info@visitingangels.com.ng";
}

export interface SendZohoEmailInput {
  senderEmail?: string;
  replyTo?: string;
  toEmail: string;
  toName?: string;
  subject: string;
  bodyText: string;
  templateId?: string;
  eventType: string;
  triggeredBy?: string;
  variables?: Record<string, string | number | undefined | null>;
}

export interface SendZohoEmailResult {
  logId: string;
  status: "SENT" | "QUEUED" | "FAILED";
  attempts: number;
  zohoMessageId: string | null;
  errorMessage: string | null;
  createdAtWat: string;
  recipientEmail: string;
  senderEmail: ZohoSenderEmail;
  replyTo: string | null;
  feedbackSummary: string;
}

export function createZohoMailService(db: Database.Database) {
  db.prepare(`
    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      created_at_iso TEXT NOT NULL,
      created_at_wat TEXT NOT NULL,
      timestamp_ms INTEGER NOT NULL,
      sender_email TEXT NOT NULL,
      sender_group TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      recipient_name TEXT,
      subject TEXT NOT NULL,
      body_preview TEXT NOT NULL,
      template_id TEXT,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 1,
      zoho_message_id TEXT,
      error_message TEXT,
      triggered_by TEXT NOT NULL
    )
  `).run();

  let cachedAccessToken: string | null = null;
  let tokenExpiresAtMs = 0;

  const getZohoConfig = () => {
    const clientId = String(process.env.ZOHO_CLIENT_ID || "").trim();
    const clientSecret = String(process.env.ZOHO_CLIENT_SECRET || "").trim();
    const refreshToken = String(process.env.ZOHO_REFRESH_TOKEN || "").trim();
    const accountId = String(process.env.ZOHO_ACCOUNT_ID || "").trim();
    const rawRegion = String(process.env.ZOHO_REGION || "com").trim().toLowerCase();
    const region = ALLOWED_ZOHO_REGIONS.has(rawRegion) ? rawRegion : "com";
    const configured = Boolean(clientId && clientSecret && refreshToken && accountId);
    return { clientId, clientSecret, refreshToken, accountId, region, configured };
  };

  const refreshZohoAccessToken = async (force = false): Promise<string> => {
    const cfg = getZohoConfig();
    if (!cfg.configured) {
      throw new Error("Zoho Mail OAuth credentials are not configured.");
    }
    if (!force && cachedAccessToken && Date.now() < tokenExpiresAtMs - 60_000) {
      return cachedAccessToken;
    }

    const tokenUrl = `https://accounts.zoho.${cfg.region}/oauth/v2/token`;
    const params = new URLSearchParams({
      refresh_token: cfg.refreshToken,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "refresh_token",
    });

    const resp = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data?.access_token) {
      const errDetail = data?.error_description || data?.error || `HTTP ${resp.status}`;
      throw new Error(`Zoho OAuth token refresh failed: ${errDetail}`);
    }

    cachedAccessToken = String(data.access_token);
    const expiresInSec = Math.max(300, Number(data.expires_in || 3600));
    tokenExpiresAtMs = Date.now() + expiresInSec * 1000;
    return cachedAccessToken;
  };

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const logEmailRecord = (row: {
    id: string;
    createdAtIso: string;
    createdAtWat: string;
    timestampMs: number;
    senderEmail: string;
    senderGroup: string;
    recipientEmail: string;
    recipientName: string;
    subject: string;
    bodyPreview: string;
    templateId: string;
    eventType: string;
    status: "SENT" | "QUEUED" | "FAILED";
    attempts: number;
    zohoMessageId: string | null;
    errorMessage: string | null;
    triggeredBy: string;
  }) => {
    db.prepare(`
      INSERT INTO email_logs (
        id, created_at_iso, created_at_wat, timestamp_ms,
        sender_email, sender_group, recipient_email, recipient_name,
        subject, body_preview, template_id, event_type, status,
        attempts, zoho_message_id, error_message, triggered_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      row.id,
      row.createdAtIso,
      row.createdAtWat,
      row.timestampMs,
      row.senderEmail,
      row.senderGroup,
      row.recipientEmail,
      row.recipientName,
      row.subject,
      row.bodyPreview,
      row.templateId,
      row.eventType,
      row.status,
      row.attempts,
      row.zohoMessageId,
      row.errorMessage,
      row.triggeredBy
    );
  };

  const sendEmail = async (input: SendZohoEmailInput): Promise<SendZohoEmailResult> => {
    const senderEmail = normalizeSenderEmail(input.senderEmail);
    const senderGroup = getSenderGroupForEmail(senderEmail);
    const rawReplyTo = String(input.replyTo || "").trim().toLowerCase();
    const replyTo = rawReplyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawReplyTo) ? rawReplyTo : null;
    const recipientEmail = String(input.toEmail || "").trim().toLowerCase();
    const recipientName = String(input.toName || "").trim();
    const vars = input.variables || {};
    const subject = renderTemplateString(input.subject, vars).trim().slice(0, 240);
    const renderedBody = renderTemplateString(input.bodyText, vars).trim();
    const bodyPreview = renderedBody.slice(0, 320);

    const nowMs = Date.now();
    const createdAtIso = new Date(nowMs).toISOString();
    const createdAtWat = formatWatTimestamp(nowMs);
    const logId = `EML-${nowMs}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      const errorMessage = "Invalid or empty recipient email address.";
      logEmailRecord({
        id: logId,
        createdAtIso,
        createdAtWat,
        timestampMs: nowMs,
        senderEmail,
        senderGroup,
        recipientEmail: recipientEmail || "(none)",
        recipientName,
        subject: subject || "(No Subject)",
        bodyPreview,
        templateId: input.templateId || "custom",
        eventType: input.eventType,
        status: "FAILED",
        attempts: 0,
        zohoMessageId: null,
        errorMessage,
        triggeredBy: input.triggeredBy || "SYSTEM",
      });
      return {
        logId,
        status: "FAILED",
        attempts: 0,
        zohoMessageId: null,
        errorMessage,
        createdAtWat,
        recipientEmail,
        senderEmail,
        replyTo,
        feedbackSummary: `Failed to send: ${errorMessage}`,
      };
    }

    const cfg = getZohoConfig();
    if (!cfg.configured) {
      const queueNote =
        "Queued locally: Set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, and ZOHO_ACCOUNT_ID to dispatch live via Zoho Mail.";
      logEmailRecord({
        id: logId,
        createdAtIso,
        createdAtWat,
        timestampMs: nowMs,
        senderEmail,
        senderGroup,
        recipientEmail,
        recipientName,
        subject,
        bodyPreview,
        templateId: input.templateId || "custom",
        eventType: input.eventType,
        status: "QUEUED",
        attempts: 1,
        zohoMessageId: null,
        errorMessage: queueNote,
        triggeredBy: input.triggeredBy || "SYSTEM",
      });
      return {
        logId,
        status: "QUEUED",
        attempts: 1,
        zohoMessageId: null,
        errorMessage: queueNote,
        createdAtWat,
        recipientEmail,
        senderEmail,
        replyTo,
        feedbackSummary: `Queued for ${recipientEmail} (live Zoho API keys not yet connected in this environment).`,
      };
    }

    const htmlContent = buildVacsEmailHtml(subject, renderedBody, senderEmail, replyTo);
    const sendEndpoint = `https://mail.zoho.${cfg.region}/api/accounts/${encodeURIComponent(cfg.accountId)}/messages`;
    let attempts = 0;
    let lastError = "";
    let zohoMessageId: string | null = null;
    let forceTokenRefresh = false;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      attempts = attempt;
      try {
        const token = await refreshZohoAccessToken(forceTokenRefresh);
        forceTokenRefresh = false;

        const resp = await fetch(sendEndpoint, {
          method: "POST",
          headers: {
            Authorization: `Zoho-oauthtoken ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            fromAddress: senderEmail,
            toAddress: recipientEmail,
            ...(replyTo ? { replyToAddress: replyTo } : {}),
            subject,
            content: htmlContent,
            mailFormat: "html",
            askReceipt: "no",
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as any;
        if (resp.ok && (payload?.status?.code === 200 || payload?.data?.messageId || !payload?.data?.errorCode)) {
          zohoMessageId = String(payload?.data?.messageId || payload?.data?.mailId || "");
          logEmailRecord({
            id: logId,
            createdAtIso,
            createdAtWat,
            timestampMs: nowMs,
            senderEmail,
            senderGroup,
            recipientEmail,
            recipientName,
            subject,
            bodyPreview,
            templateId: input.templateId || "custom",
            eventType: input.eventType,
            status: "SENT",
            attempts,
            zohoMessageId: zohoMessageId || null,
            errorMessage: null,
            triggeredBy: input.triggeredBy || "SYSTEM",
          });
          return {
            logId,
            status: "SENT",
            attempts,
            zohoMessageId: zohoMessageId || null,
            errorMessage: null,
            createdAtWat,
            recipientEmail,
            senderEmail,
            replyTo,
            feedbackSummary: `Delivered to ${recipientEmail} via Zoho Mail${zohoMessageId ? ` (Ref: ${zohoMessageId})` : ""}.`,
          };
        }

        if (resp.status === 401) {
          forceTokenRefresh = true;
        }
        lastError =
          payload?.data?.moreInfo ||
          payload?.status?.description ||
          payload?.message ||
          `Zoho Mail API error (HTTP ${resp.status})`;
      } catch (err: any) {
        lastError = err?.message || "Network error calling Zoho Mail API";
      }

      if (attempt < 3) {
        await sleep(attempt === 1 ? 500 : 1500);
      }
    }

    logEmailRecord({
      id: logId,
      createdAtIso,
      createdAtWat,
      timestampMs: nowMs,
      senderEmail,
      senderGroup,
      recipientEmail,
      recipientName,
      subject,
      bodyPreview,
      templateId: input.templateId || "custom",
      eventType: input.eventType,
      status: "FAILED",
      attempts,
      zohoMessageId: null,
      errorMessage: lastError || "Failed after 3 attempts.",
      triggeredBy: input.triggeredBy || "SYSTEM",
    });

    return {
      logId,
      status: "FAILED",
      attempts,
      zohoMessageId: null,
      errorMessage: lastError || "Failed after 3 attempts.",
      createdAtWat,
      recipientEmail,
      senderEmail,
      replyTo,
      feedbackSummary: `Failed for ${recipientEmail}: ${lastError || "Unknown delivery error"}`,
    };
  };

  const sendTemplateEmail = async (params: {
    templateId: string;
    senderEmail?: string;
    replyTo?: string;
    toEmail: string;
    toName?: string;
    eventType: string;
    triggeredBy?: string;
    variables: Record<string, string | number | undefined | null>;
  }): Promise<SendZohoEmailResult> => {
    const tpl = VACS_EMAIL_TEMPLATES.find((t) => t.id === params.templateId);
    if (!tpl) {
      throw new Error(`Unknown VACS email template: ${params.templateId}`);
    }
    return sendEmail({
      senderEmail: params.senderEmail || tpl.defaultSender,
      replyTo: params.replyTo,
      toEmail: params.toEmail,
      toName: params.toName,
      subject: tpl.subject,
      bodyText: tpl.body,
      templateId: tpl.id,
      eventType: params.eventType,
      triggeredBy: params.triggeredBy,
      variables: params.variables,
    });
  };

  const getStatusSummary = () => {
    const cfg = getZohoConfig();
    const counts = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END) as sentCount,
          SUM(CASE WHEN status = 'QUEUED' THEN 1 ELSE 0 END) as queuedCount,
          SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failedCount
        FROM email_logs
      `)
      .get() as any;

    return {
      zohoConfigured: cfg.configured,
      region: cfg.region,
      total: Number(counts?.total || 0),
      sentCount: Number(counts?.sentCount || 0),
      queuedCount: Number(counts?.queuedCount || 0),
      failedCount: Number(counts?.failedCount || 0),
    };
  };

  return {
    sendEmail,
    sendTemplateEmail,
    getStatusSummary,
    getZohoConfig: () => ({ configured: getZohoConfig().configured, region: getZohoConfig().region }),
  };
}
