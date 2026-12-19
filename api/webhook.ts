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
      endpoint: "/webhook",
      acceptedMethods: ["POST"],
      signatureHeaders: ["x-paystack-signature", "x-webhook-signature"],
      configured: Boolean(paystackSecret || customSecret),
    });
  }

  if (method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, {
      error: "METHOD_NOT_ALLOWED",
      message: "Only GET and POST requests are supported on /webhook.",
    });
  }

  if (!paystackSecret && !customSecret) {
    return sendJson(res, 503, {
      error: "WEBHOOK_NOT_CONFIGURED",
      message: "Configure PAYSTACK_SECRET_KEY or WEBHOOK_SECRET on the server to verify incoming webhooks.",
    });
  }

  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return sendJson(res, 400, {
      error: "INVALID_BODY",
      message: "Could not read webhook request body.",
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
      error: "INVALID_SIGNATURE",
      message: "Webhook signature verification failed.",
    });
  }

  let payload: any;
  try {
    payload = rawBody.length > 0 ? JSON.parse(rawBody.toString("utf8")) : {};
  } catch {
    return sendJson(res, 400, {
      error: "INVALID_JSON",
      message: "Webhook body must be valid JSON.",
    });
  }

  const event = String(payload?.event || payload?.type || "unknown").slice(0, 80);
  const data = payload?.data && typeof payload.data === "object" ? payload.data : {};
  const reference = String(data?.reference || payload?.reference || "").trim().slice(0, 128);

  return sendJson(res, 200, {
    received: true,
    provider,
    event,
    reference: reference || null,
    processedAtIso: new Date().toISOString(),
  });
}
