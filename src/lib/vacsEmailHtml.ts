/**
 * Shared professional HTML email renderer for Visiting Angels Caregivers Solutions (VACS).
 * Used identically by server/zohoMail.ts (live Zoho Mail dispatch) and
 * SuperAdminEmailCenter.tsx (live sandboxed Desktop/Mobile preview).
 *
 * Uses table-based layout and inline CSS for maximum compatibility across
 * Gmail, Outlook, Apple Mail, and mobile devices.
 */

export interface VacsEmailHtmlOptions {
  subject: string;
  plainBody: string;
  senderEmail: string;
  replyTo?: string | null;
  /** Override logo URL for local dashboard preview (defaults to public HTTPS logo for real inboxes). */
  logoUrl?: string;
}

const DEPARTMENT_META: Record<
  string,
  { badge: string; deskName: string; accent: string }
> = {
  "info@visitingangels.com.ng": {
    badge: "Client Care Desk",
    deskName: "General Inquiries & Client Care",
    accent: "#CEA663",
  },
  "academy@visitingangels.com.ng": {
    badge: "VACS Training Academy",
    deskName: "Education & Certification Office",
    accent: "#4E8E7A",
  },
  "hr@visitingangels.com.ng": {
    badge: "HR & Onboarding",
    deskName: "Human Resources & Compliance",
    accent: "#CEA663",
  },
  "careers@visitingangels.com.ng": {
    badge: "Careers & Talent",
    deskName: "Recruitment & Applications",
    accent: "#CEA663",
  },
  "billing@visitingangels.com.ng": {
    badge: "Billing & Accounts",
    deskName: "Invoicing & Payout Control",
    accent: "#4E8E7A",
  },
  "superadmin@visitingangels.com.ng": {
    badge: "Executive Office",
    deskName: "Super Admin Official Dispatch",
    accent: "#CEA663",
  },
};

export function escapeEmailHtml(unsafe: unknown): string {
  return String(unsafe ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function linkifyEscaped(text: string): string {
  const escaped = escapeEmailHtml(text);
  return escaped.replace(/(https?:\/\/[^\s<]+)/g, (match) => {
    if (!isSafeHttpUrl(match.replace(/&amp;/g, "&"))) return match;
    return `<a href="${match}" style="color:#212E61;font-weight:600;text-decoration:underline;word-break:break-word;">${match}</a>`;
  });
}

function labelForCtaUrl(url: string, subject: string): string {
  const u = url.toLowerCase();
  const s = subject.toLowerCase();
  if (s.includes("emergency") || u.includes("safety")) return "Acknowledge Alert Now";
  if (s.includes("fraud") || u.includes("referral")) return "Open Referral Portal";
  if (s.includes("certificate")) return "View Official Certificate";
  if (s.includes("exam") || u.includes("academy") || u.includes("student")) {
    return "Open Academy Classroom";
  }
  if (s.includes("payment") || s.includes("invoice") || s.includes("receipt")) {
    return "View Receipt & Billing";
  }
  if (s.includes("interview") || s.includes("kyc") || s.includes("offer") || s.includes("welcome")) {
    return "Open Your VACS Portal";
  }
  if (u.includes("/admin/superadmin")) return "Open Super Admin Desk";
  if (u.includes("/admin/hm")) return "Open Academy Dashboard";
  if (u.includes("/admin/hr")) return "Open HR & Payroll Portal";
  if (u.includes("/admin/rm")) return "Open RN Supervisor Portal";
  if (u.includes("/admin/coordinator")) return "Open Coordinator Portal";
  if (u.includes("/portal/client")) return "Open Client Care Portal";
  if (u.includes("/portal/caregiver")) return "Open Caregiver Portal";
  return "Open VACS Portal";
}

function isKeyValueLine(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed)) return null;
  const m = trimmed.match(/^([A-Za-z][A-Za-z0-9 /&'()\-]{1,34}):\s+(.+)$/);
  if (!m) return null;
  const key = m[1].trim();
  const value = m[2].trim();
  // Avoid treating prose ending with a URL intro as a summary row
  if (key.length > 32 || value.length > 180) return null;
  if (/^(please|open|view|sign in|log in|click|open your|check your|explore)/i.test(key)) {
    return null;
  }
  return { key, value };
}

function isSignOffBlock(block: string): boolean {
  const firstLine = block.split(/\r?\n/)[0].trim();
  return /^(warm regards|best regards|kind regards|signed|well done|thank you for|welcome to the vacs care team|vacs (emergency|account|team cliq|automated))/i.test(
    firstLine
  );
}

function buildBodyBlocksHtml(plainBody: string, subject: string, accent: string): string {
  const blocks = String(plainBody || "")
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  let ctaRendered = false;
  const htmlParts: string[] = [];

  for (const block of blocks) {
    const rawLines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (rawLines.length === 0) continue;

    // 1. Standalone URL block -> Navy primary CTA button
    if (
      rawLines.length === 1 &&
      /^https?:\/\/[^\s]+$/i.test(rawLines[0]) &&
      isSafeHttpUrl(rawLines[0])
    ) {
      const url = rawLines[0];
      const safeUrl = escapeEmailHtml(url);
      const btnLabel = escapeEmailHtml(labelForCtaUrl(url, subject));
      ctaRendered = true;
      htmlParts.push(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 18px 0;">
          <tr>
            <td align="center" bgcolor="#212E61" style="border-radius:10px;background-color:#212E61;">
              <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;letter-spacing:0.2px;">
                ${btnLabel} &rarr;
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 18px 0;font-size:12px;line-height:1.5;color:#667085;">
          If the button does not open, copy this link into your browser:<br />
          <a href="${safeUrl}" style="color:#212E61;text-decoration:underline;word-break:break-all;">${safeUrl}</a>
        </p>
      `);
      continue;
    }

    // 2. Summary Key: Value card (all lines match Key: Value)
    const kvItems = rawLines.map(isKeyValueLine);
    if (rawLines.length >= 2 && kvItems.every(Boolean)) {
      const rowsHtml = (kvItems as Array<{ key: string; value: string }>)
        .map(
          (item, idx) => `
          <tr>
            <td style="padding:10px 14px;font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.4px;width:38%;vertical-align:top;${idx > 0 ? "border-top:1px solid #E6EAF0;" : ""}">
              ${escapeEmailHtml(item.key)}
            </td>
            <td style="padding:10px 14px;font-size:14px;font-weight:600;color:#1E293B;vertical-align:top;${idx > 0 ? "border-top:1px solid #E6EAF0;" : ""}">
              ${linkifyEscaped(item.value)}
            </td>
          </tr>`
        )
        .join("");

      htmlParts.push(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:6px 0 18px 0;background-color:#F7F8FA;border:1px solid #E6EAF0;border-left:4px solid ${accent};border-radius:10px;border-collapse:separate;overflow:hidden;">
          ${rowsHtml}
        </table>
      `);
      continue;
    }

    // 3. Numbered steps list (e.g., "1. Sign in...", "2. Complete KYC...")
    const numberedMatch = rawLines.every((l) => /^\d+\.\s+/.test(l));
    if (numberedMatch) {
      const stepRows = rawLines
        .map((line, i) => {
          const text = line.replace(/^\d+\.\s+/, "");
          return `
            <tr>
              <td width="30" valign="top" style="padding:${i === 0 ? "0" : "10px"} 10px 0 0;">
                <div style="width:22px;height:22px;line-height:22px;text-align:center;border-radius:6px;background-color:#212E61;color:#FFFFFF;font-size:12px;font-weight:700;">
                  ${i + 1}
                </div>
              </td>
              <td valign="top" style="padding:${i === 0 ? "2px" : "12px"} 0 0 0;font-size:14px;line-height:1.6;color:#263044;">
                ${linkifyEscaped(text)}
              </td>
            </tr>`;
        })
        .join("");

      htmlParts.push(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 18px 0;">
          ${stepRows}
        </table>
      `);
      continue;
    }

    // 4. Sign-off block with crisp hairline divider
    if (isSignOffBlock(block)) {
      const formatted = rawLines.map((l) => escapeEmailHtml(l)).join("<br />");
      htmlParts.push(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0 4px 0;border-top:1px solid #E6EAF0;">
          <tr>
            <td style="padding-top:16px;font-size:14px;line-height:1.65;color:#212E61;font-weight:600;">
              ${formatted}
            </td>
          </tr>
        </table>
      `);
      continue;
    }

    // 5. Paragraph with optional trailing CTA link line (e.g., "Open your portal:\nhttps://...")
    const lastLine = rawLines[rawLines.length - 1];
    if (
      rawLines.length >= 2 &&
      /^https?:\/\/[^\s]+$/i.test(lastLine) &&
      isSafeHttpUrl(lastLine)
    ) {
      const lead = rawLines.slice(0, -1).map(linkifyEscaped).join("<br />");
      const safeUrl = escapeEmailHtml(lastLine);
      const btnLabel = escapeEmailHtml(labelForCtaUrl(lastLine, subject));
      ctaRendered = true;
      htmlParts.push(`
        <p style="margin:0 0 12px 0;font-size:15px;line-height:1.65;color:#263044;">
          ${lead}
        </p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px 0;">
          <tr>
            <td align="center" bgcolor="#212E61" style="border-radius:10px;background-color:#212E61;">
              <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                ${btnLabel} &rarr;
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 18px 0;font-size:12px;line-height:1.5;color:#667085;">
          Direct link: <a href="${safeUrl}" style="color:#212E61;text-decoration:underline;word-break:break-all;">${safeUrl}</a>
        </p>
      `);
      continue;
    }

    // 6. Standard paragraph (detect "Next Steps:" / section label lines)
    if (rawLines.length === 1 && /^[A-Za-z][A-Za-z0-9 &/]{2,36}:$/.test(rawLines[0])) {
      htmlParts.push(`
        <p style="margin:14px 0 8px 0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#86602B;">
          ${escapeEmailHtml(rawLines[0].slice(0, -1))}
        </p>
      `);
      continue;
    }

    // Check for greeting line or mixed paragraph + kv lines
    const hasHeadingPrefix =
      rawLines.length > 1 && /^[A-Za-z][A-Za-z0-9 &/'\-]{2,34}:$/.test(rawLines[0]);
    if (hasHeadingPrefix) {
      const restKv = rawLines.slice(1).map(isKeyValueLine);
      if (restKv.every(Boolean)) {
        const rowsHtml = (restKv as Array<{ key: string; value: string }>)
          .map(
            (item, idx) => `
            <tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.4px;width:38%;vertical-align:top;${idx > 0 ? "border-top:1px solid #E6EAF0;" : ""}">
                ${escapeEmailHtml(item.key)}
              </td>
              <td style="padding:10px 14px;font-size:14px;font-weight:600;color:#1E293B;vertical-align:top;${idx > 0 ? "border-top:1px solid #E6EAF0;" : ""}">
                ${linkifyEscaped(item.value)}
              </td>
            </tr>`
          )
          .join("");
        htmlParts.push(`
          <p style="margin:10px 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#86602B;">
            ${escapeEmailHtml(rawLines[0].slice(0, -1))}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 18px 0;background-color:#F7F8FA;border:1px solid #E6EAF0;border-left:4px solid ${accent};border-radius:10px;border-collapse:separate;overflow:hidden;">
            ${rowsHtml}
          </table>
        `);
        continue;
      }
    }

    const paragraphHtml = rawLines.map(linkifyEscaped).join("<br />");
    const isUrgent = /URGENT|SECURITY ALERT|ALERT:/i.test(rawLines[0]);
    if (isUrgent) {
      htmlParts.push(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px 0;background-color:#FEF2F2;border:1px solid #FECACA;border-left:4px solid #B42318;border-radius:10px;">
          <tr>
            <td style="padding:12px 16px;font-size:14px;font-weight:700;color:#991B1B;line-height:1.5;">
              ${paragraphHtml}
            </td>
          </tr>
        </table>
      `);
      continue;
    }

    htmlParts.push(`
      <p style="margin:0 0 15px 0;font-size:15px;line-height:1.68;color:#263044;">
        ${paragraphHtml}
      </p>
    `);
  }

  // Fallback CTA if body didn't contain a URL block
  if (!ctaRendered) {
    htmlParts.push(`
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 6px 0;">
        <tr>
          <td align="center" bgcolor="#212E61" style="border-radius:10px;background-color:#212E61;">
            <a href="https://visitingangels.com.ng/portals" target="_blank" style="display:inline-block;padding:12px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
              Visit VACS Portal &rarr;
            </a>
          </td>
        </tr>
      </table>
    `);
  }

  return htmlParts.join("\n");
}

export function buildVacsEmailHtml(
  subject: string,
  plainBody: string,
  senderEmail: string,
  replyTo?: string | null,
  options?: { logoUrl?: string }
): string {
  const safeSubject = escapeEmailHtml(subject || "Official Notice from VACS");
  const normSender = String(senderEmail || "info@visitingangels.com.ng").trim().toLowerCase();
  const dept = DEPARTMENT_META[normSender] || {
    badge: "Official Dispatch",
    deskName: "Visiting Angels Caregivers Solutions",
    accent: "#CEA663",
  };
  const logoSrc = escapeEmailHtml(
    options?.logoUrl || "https://visitingangels.com.ng/pwa-512x512.png"
  );
  const preheaderText = escapeEmailHtml(
    String(plainBody || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140)
  );
  const bodyHtml = buildBodyBlocksHtml(plainBody, subject, dept.accent);
  const replyRow = replyTo
    ? `<p style="margin:8px 0 0 0;font-size:12px;color:#475569;">Direct replies route back to <a href="mailto:${escapeEmailHtml(replyTo)}" style="color:#212E61;font-weight:600;text-decoration:none;">${escapeEmailHtml(replyTo)}</a></p>`
    : "";
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF2F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#263044;">
  <!-- Hidden Inbox Preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${preheaderText}
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#EEF2F6;padding:28px 12px;">
    <tr>
      <td align="center">
        <!-- Main Email Container -->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:620px;background-color:#FFFFFF;border:1px solid #DCE3EC;border-radius:16px;overflow:hidden;border-collapse:separate;">

          <!-- Top Champagne Gold Bar -->
          <tr>
            <td style="height:5px;background-color:#CEA663;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Navy Brand Header -->
          <tr>
            <td style="background-color:#212E61;padding:26px 28px 24px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td width="52" valign="middle" style="padding-right:14px;">
                    <img src="${logoSrc}" alt="VACS Logo" width="44" height="44" style="display:block;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background-color:#FFFFFF;" />
                  </td>
                  <td valign="middle">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:#CEA663;line-height:1.2;">
                      Visiting Angels Caregivers Solutions
                    </div>
                    <div style="font-size:12px;color:#DCE6F2;margin-top:3px;line-height:1.3;">
                      ${escapeEmailHtml(dept.deskName)} &middot; Nigeria
                    </div>
                  </td>
                  <td align="right" valign="middle" style="padding-left:8px;">
                    <span style="display:inline-block;padding:5px 10px;border-radius:6px;background-color:rgba(206,166,99,0.18);border:1px solid rgba(206,166,99,0.45);font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#F3DEC0;white-space:nowrap;">
                      ${escapeEmailHtml(dept.badge)}
                    </span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:20px 0 0 0;font-size:21px;line-height:1.32;font-weight:700;color:#FFFFFF;letter-spacing:-0.2px;">
                ${safeSubject}
              </h1>
            </td>
          </tr>

          <!-- Email Body Content -->
          <tr>
            <td style="padding:28px 28px 24px 28px;background-color:#FFFFFF;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Support Callout Bar -->
          <tr>
            <td style="padding:0 28px 24px 28px;background-color:#FFFFFF;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F8FAFC;border:1px solid #E6EAF0;border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px;font-size:12px;line-height:1.55;color:#475569;">
                    <strong style="color:#212E61;">Need help?</strong> Reach our Care &amp; Operations Desk on
                    <a href="tel:+2348062146613" style="color:#212E61;font-weight:600;text-decoration:none;">+234 806 214 6613</a>
                    or email
                    <a href="mailto:${escapeEmailHtml(normSender)}" style="color:#212E61;font-weight:600;text-decoration:none;">${escapeEmailHtml(normSender)}</a>.
                    ${replyRow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Official Footer -->
          <tr>
            <td style="background-color:#F7F8FA;border-top:1px solid #E6EAF0;padding:20px 28px;text-align:center;">
              <div style="font-size:12px;font-weight:700;color:#212E61;letter-spacing:0.2px;">
                Visiting Angels Caregivers Solutions (VACS) Nigeria
              </div>
              <div style="font-size:11px;color:#667085;margin-top:5px;line-height:1.6;">
                Owerri Headquarters (Imo State) &middot; Lagos &middot; Abuja &middot; Warri<br />
                RN-Overseen Non-Medical Home Care &amp; Caregiver Training Academy
              </div>
              <div style="margin-top:10px;font-size:11px;color:#667085;">
                <a href="https://visitingangels.com.ng" style="color:#212E61;font-weight:600;text-decoration:none;">visitingangels.com.ng</a>
                &nbsp;&middot;&nbsp;
                <a href="https://visitingangels.com.ng/portals" style="color:#212E61;font-weight:600;text-decoration:none;">Member Portals</a>
                &nbsp;&middot;&nbsp;
                <a href="https://visitingangels.com.ng/dashboard/academy" style="color:#212E61;font-weight:600;text-decoration:none;">Training Academy</a>
              </div>
              <div style="margin-top:12px;font-size:10px;color:#94A3B8;line-height:1.5;">
                Sent from ${escapeEmailHtml(normSender)} &middot; Official VACS Automated Dispatch<br />
                &copy; ${year} Visiting Angels Caregivers Solutions. All rights reserved.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
