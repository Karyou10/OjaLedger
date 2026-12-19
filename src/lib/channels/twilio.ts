import crypto from "node:crypto";
import { MAX_AUDIO_BYTES, normalizeAudioMimeType } from "@/lib/parser";
import type {
  IncomingChannelMessage,
  MessagingChannelAdapter,
  SendReplyOptions,
} from "@/lib/channels/types";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Reconstructs the public URL Twilio signed, accounting for Vercel's
 * x-forwarded-proto / x-forwarded-host headers.
 */
function resolveRequestUrl(request: Request): string {
  const configuredUrl = process.env.TWILIO_WEBHOOK_URL?.trim();
  if (configuredUrl) {
    return configuredUrl;
  }

  const parsed = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();

  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}${parsed.pathname}${parsed.search}`;
  }

  return parsed.toString();
}

export function computeTwilioSignature(
  url: string,
  params: Record<string, string>,
  authToken: string
): string {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + params[key];
  }
  return crypto.createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}

function normalizeWhatsAppAddress(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, "");
  if (!cleaned) return cleaned;
  return cleaned.startsWith("whatsapp:") ? cleaned : `whatsapp:${cleaned}`;
}

export const twilioWhatsAppAdapter: MessagingChannelAdapter = {
  name: "twilio-whatsapp",

  async parseIncoming(request: Request): Promise<IncomingChannelMessage> {
    const rawBody = await request.text();
    const searchParams = new URLSearchParams(rawBody);
    const rawParams: Record<string, string> = {};

    for (const [key, value] of searchParams.entries()) {
      rawParams[key] = value;
    }

    const senderId = (rawParams.From ?? "").trim();
    const recipientId = rawParams.To?.trim() || null;
    const accountSid = rawParams.AccountSid?.trim() || null;
    const text = (rawParams.Body ?? "").trim();
    const numMedia = Number.parseInt(rawParams.NumMedia ?? "0", 10) || 0;
    const mediaUrl = rawParams.MediaUrl0?.trim() || null;
    const mediaContentType = rawParams.MediaContentType0?.trim() || null;

    return {
      senderId,
      recipientId,
      accountSid,
      text,
      numMedia,
      mediaUrl,
      mediaContentType,
      rawParams,
    };
  },

  verifySignature(request: Request, params: Record<string, string>): boolean {
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    if (!authToken) {
      console.error("[twilio] TWILIO_AUTH_TOKEN is missing; rejecting webhook.");
      return false;
    }

    const signature = request.headers.get("x-twilio-signature")?.trim();
    if (!signature) {
      return false;
    }

    const url = resolveRequestUrl(request);
    const expected = computeTwilioSignature(url, params, authToken);

    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length) {
      console.warn("[twilio] Signature mismatch for URL:", url);
      return false;
    }

    const valid = crypto.timingSafeEqual(sigBuf, expBuf);
    if (!valid) {
      console.warn("[twilio] Invalid X-Twilio-Signature for URL:", url);
    }
    return valid;
  },

  buildReplyResponse(replyText: string): Response {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(replyText)}</Message></Response>`;
    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  },

  buildEmptyReplyResponse(): Response {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><Response/>', {
      status: 200,
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  },

  async sendReply(
    to: string,
    text: string,
    options?: SendReplyOptions
  ): Promise<void> {
    const candidateSid = options?.accountSid?.trim();
    const accountSid =
      candidateSid && /^AC[a-f0-9]{32}$/i.test(candidateSid)
        ? candidateSid
        : process.env.TWILIO_ACCOUNT_SID?.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const fromRaw =
      options?.from?.trim() || process.env.TWILIO_WHATSAPP_NUMBER?.trim();

    if (!accountSid || !authToken || !fromRaw) {
      throw new Error(
        "Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_NUMBER) are not configured."
      );
    }

    const from = normalizeWhatsAppAddress(fromRaw);
    const toAddr = normalizeWhatsAppAddress(to);
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const body = new URLSearchParams({
      From: from,
      To: toAddr,
      Body: text,
    });

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Twilio REST send failed (HTTP ${response.status}): ${errorText}`);
    }
  },
};

/**
 * Downloads an audio media file from Twilio's MediaUrl0 using Account SID and
 * Auth Token as HTTP Basic Authentication (in case media protection is enabled).
 */
export async function downloadTwilioMedia(
  mediaUrl: string,
  options?: { accountSid?: string | null; fallbackContentType?: string | null }
): Promise<{ buffer: Buffer; mimeType: string }> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(mediaUrl);
  } catch {
    throw new Error("Invalid Twilio MediaUrl0.");
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error("Twilio MediaUrl0 must use HTTPS.");
  }

  const candidateSid = options?.accountSid?.trim();
  const accountSid =
    candidateSid && /^AC[a-f0-9]{32}$/i.test(candidateSid)
      ? candidateSid
      : process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();

  const headers: Record<string, string> = {};
  if (accountSid && authToken) {
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    headers.Authorization = `Basic ${authHeader}`;
  }

  const response = await fetch(mediaUrl, {
    method: "GET",
    headers,
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`Failed downloading Twilio audio (HTTP ${response.status}).`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error("Downloaded Twilio audio file is empty.");
  }
  if (arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
    throw new Error("Voice note is too large (max 10 MB).");
  }

  const responseType = response.headers.get("content-type") || "";
  const candidateMime = responseType.toLowerCase().startsWith("audio/")
    ? responseType
    : options?.fallbackContentType || responseType;
  const mimeType = normalizeAudioMimeType(candidateMime);

  if (!mimeType.startsWith("audio/")) {
    throw new Error(`Downloaded media is not audio (${candidateMime || "unknown"}).`);
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType,
  };
}
