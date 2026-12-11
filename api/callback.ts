function sendJson(res: any, statusCode: number, body: Record<string, any>) {
  if (typeof res.status === "function" && typeof res.json === "function") {
    return res.status(statusCode).json(body);
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function sanitizeReference(raw: unknown): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9._\-]/g, "")
    .slice(0, 128);
  return cleaned;
}

function sanitizeSafeReturnPath(raw: unknown, fallback = "/portal/student/tuition"): string {
  const candidate = String(raw || "").trim();
  if (!candidate) return fallback;
  if (!candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("://")) {
    return fallback;
  }
  const pathOnly = candidate.split("?")[0].split("#")[0];
  if (/^\/(portal|dashboard)(\/[a-zA-Z0-9_-]+)*$/.test(pathOnly)) {
    return pathOnly;
  }
  if (pathOnly === "/") return "/";
  return fallback;
}

export default async function handler(req: any, res: any) {
  const method = String(req?.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return sendJson(res, 405, {
      ok: false,
      error: "METHOD_NOT_ALLOWED",
      message: "Only GET and POST requests are supported on /callback.",
    });
  }

  const query = req?.query || {};
  const body = req?.body && typeof req.body === "object" ? req.body : {};
  const reference = sanitizeReference(
    query.reference || query.trxref || query.paystack_ref || body.reference || body.trxref
  );

  const paystackSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  let verificationStatus = reference ? "PENDING_CLIENT_CHECK" : "NO_REFERENCE";
  let verified = false;
  let gatewayMessage: string | null = null;
  let gatewayMode: "TEST" | "LIVE" | null = null;
  let amountNgn: number | null = null;
  let metadataReturnPath: unknown = query.returnPath || body.returnPath;
  let metadataTierId = sanitizeReference(query.tierId || body.tierId);

  if (reference && paystackSecret) {
    try {
      const psResp = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: {
            Authorization: `Bearer ${paystackSecret}`,
          },
        }
      );
      const psData = (await psResp.json().catch(() => ({}))) as any;
      const psStatus = String(psData?.data?.status || "").toLowerCase();
      const psDomain = String(psData?.data?.domain || "").toLowerCase();
      if (psDomain === "test") gatewayMode = "TEST";
      else if (psDomain === "live") gatewayMode = "LIVE";

      if (psResp.ok && psData?.status && psStatus === "success") {
        verified = true;
        verificationStatus = "SUCCESS";
        amountNgn = Number(psData?.data?.amount || 0) / 100;
      } else {
        verificationStatus = psStatus ? psStatus.toUpperCase() : "UNCONFIRMED";
      }
      gatewayMessage = psData?.data?.gateway_response || psData?.message || null;
      if (psData?.data?.metadata && typeof psData.data.metadata === "object") {
        if (!metadataReturnPath && psData.data.metadata.returnPath) {
          metadataReturnPath = psData.data.metadata.returnPath;
        }
        if (!metadataTierId && psData.data.metadata.tierId) {
          metadataTierId = sanitizeReference(psData.data.metadata.tierId);
        }
      }
    } catch {
      verificationStatus = "GATEWAY_UNREACHABLE";
    }
  }

  const safeReturnPath = sanitizeSafeReturnPath(metadataReturnPath, "/portal/student/tuition");
  const params = new URLSearchParams();
  if (reference) params.set("paystack_ref", reference);
  if (metadataTierId) params.set("tierId", metadataTierId);
  if (verificationStatus) params.set("callback_status", verificationStatus);
  const redirectUrl = params.toString() ? `${safeReturnPath}?${params.toString()}` : safeReturnPath;

  const acceptHeader = String(req?.headers?.accept || "").toLowerCase();
  const wantsJson =
    method === "POST" ||
    String(query.format || "").toLowerCase() === "json" ||
    !reference ||
    (acceptHeader.includes("application/json") && !acceptHeader.includes("text/html"));

  if (wantsJson) {
    return sendJson(res, 200, {
      ok: true,
      endpoint: "/callback",
      reference: reference || null,
      verified,
      status: verificationStatus,
      gatewayMode,
      amountNgn,
      message: gatewayMessage,
      redirectUrl,
    });
  }

  res.statusCode = 302;
  res.setHeader("Location", redirectUrl);
  res.end();
}
