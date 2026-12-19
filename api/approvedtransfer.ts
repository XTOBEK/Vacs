import crypto from "node:crypto";

export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req: any): Promise<Buffer> {
  if (Buffer.isBuffer(req?.rawBody)) return Promise.resolve(req.rawBody);
  if (Buffer.isBuffer(req?.body)) return Promise.resolve(req.body);
  if (typeof req?.body === "string") return Promise.resolve(Buffer.from(req.body, "utf8"));
  if (req?.body && typeof req.body === "object") {
    return Promise.resolve(Buffer.from(JSON.stringify(req.body), "utf8"));
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function timingSafeHexMatch(expectedHex: string, providedHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanProvided = providedHex.trim().toLowerCase().replace(/^sha256=/, "");
  if (!cleanExpected || !cleanProvided || cleanExpected.length !== cleanProvided.length) {
    return false;
  }
  const bufA = Buffer.from(cleanExpected, "utf8");
  const bufB = Buffer.from(cleanProvided, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res: any, statusCode: number, body: Record<string, any>) {
  if (typeof res.status === "function" && typeof res.json === "function") {
    return res.status(statusCode).json(body);
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

export default async function handler(req: any, res: any) {
  const method = String(req?.method || "GET").toUpperCase();
  const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  const customSecret = String(process.env.WEBHOOK_SECRET || "").trim();

  if (method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      endpoint: "/approvedtransfer",
      acceptedMethods: ["POST"],
      signatureHeaders: ["x-paystack-signature", "x-webhook-signature"],
      configured: Boolean(paystackSecret || customSecret),
    });
  }

  if (method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, {
      approved: false,
      error: "METHOD_NOT_ALLOWED",
      message: "Only GET and POST requests are supported on /approvedtransfer.",
    });
  }

  if (!paystackSecret && !customSecret) {
    return sendJson(res, 503, {
      approved: false,
      error: "TRANSFER_APPROVAL_NOT_CONFIGURED",
      message:
        "Configure PAYSTACK_SECRET_KEY or WEBHOOK_SECRET on the server to verify transfer approval requests.",
    });
  }

  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return sendJson(res, 400, {
      approved: false,
      error: "INVALID_BODY",
      message: "Could not read transfer approval request body.",
    });
  }

  const headers = req?.headers || {};
  const paystackSig = String(headers["x-paystack-signature"] || "").trim();
  const customSig = String(
    headers["x-webhook-signature"] || headers["x-hub-signature-256"] || ""
  ).trim();

  let verified = false;
  let provider = "UNKNOWN";

  if (paystackSecret && paystackSig) {
    const expected = crypto
      .createHmac("sha512", paystackSecret)
      .update(rawBody)
      .digest("hex");
    if (timingSafeHexMatch(expected, paystackSig)) {
      verified = true;
      provider = "PAYSTACK";
    }
  }

  if (!verified && customSecret && customSig) {
    const expected = crypto
      .createHmac("sha256", customSecret)
      .update(rawBody)
      .digest("hex");
    if (timingSafeHexMatch(expected, customSig)) {
      verified = true;
      provider = "CUSTOM_HMAC";
    }
  }

  if (!verified) {
    return sendJson(res, 401, {
      approved: false,
      error: "INVALID_SIGNATURE",
      message: "Transfer approval signature verification failed.",
    });
  }

  let payload: any;
  try {
    payload = rawBody.length > 0 ? JSON.parse(rawBody.toString("utf8")) : {};
  } catch {
    return sendJson(res, 400, {
      approved: false,
      error: "INVALID_JSON",
      message: "Transfer approval body must be valid JSON.",
    });
  }

  const transfer =
    payload?.data && typeof payload.data === "object" ? payload.data : payload || {};
  const reference = String(transfer?.reference || payload?.reference || "")
    .trim()
    .slice(0, 128);
  const transferCode = String(transfer?.transfer_code || payload?.transfer_code || "")
    .trim()
    .slice(0, 128);
  const amountKobo = Number(transfer?.amount ?? payload?.amount ?? 0);
  const currency = String(transfer?.currency || payload?.currency || "NGN")
    .trim()
    .toUpperCase()
    .slice(0, 8);

  if (!reference && !transferCode) {
    return sendJson(res, 400, {
      approved: false,
      error: "MISSING_TRANSFER_REFERENCE",
      message: "Transfer reference or transfer_code is required for approval.",
    });
  }

  if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
    return sendJson(res, 400, {
      approved: false,
      error: "INVALID_TRANSFER_AMOUNT",
      message: "Transfer amount must be a positive integer in kobo.",
    });
  }

  if (currency && currency !== "NGN") {
    return sendJson(res, 403, {
      approved: false,
      error: "UNSUPPORTED_CURRENCY",
      message: "Only NGN payouts are authorized for transfer approval.",
    });
  }

  const maxCapKobo = Number(process.env.PAYSTACK_MAX_TRANSFER_KOBO || 0);
  if (Number.isFinite(maxCapKobo) && maxCapKobo > 0 && amountKobo > maxCapKobo) {
    return sendJson(res, 403, {
      approved: false,
      error: "TRANSFER_LIMIT_EXCEEDED",
      message: "Transfer amount exceeds the configured maximum payout threshold.",
    });
  }

  return sendJson(res, 200, {
    approved: true,
    status: "approved",
    provider,
    reference: reference || null,
    transferCode: transferCode || null,
    amountKobo,
    currency,
    verifiedAtIso: new Date().toISOString(),
  });
}
