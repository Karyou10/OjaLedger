/**
 * Phase 5 local Twilio webhook test suite.
 * Sends properly HMAC-signed form-encoded POST requests to /api/webhook/twilio
 * so we verify signature checks, TwiML formatting, and shared backend reuse
 * without spending Twilio Sandbox trial messages.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const WEBHOOK_URL = `${BASE_URL}/api/webhook/twilio`;
const FAKE_WHATSAPP_SENDER = "whatsapp:+2348000000999";

function loadAuthToken() {
  if (process.env.TWILIO_AUTH_TOKEN) return process.env.TWILIO_AUTH_TOKEN.trim();
  const envPath = path.resolve(process.cwd(), ".env.local");
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim();
    if (k === "TWILIO_AUTH_TOKEN") return v;
  }
  throw new Error("TWILIO_AUTH_TOKEN not found in .env.local");
}

function signTwilioRequest(url, params, authToken) {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + params[key];
  }
  return crypto.createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}

async function postWebhook(params, signatureOverride) {
  const authToken = loadAuthToken();
  const signature =
    signatureOverride !== undefined
      ? signatureOverride
      : signTwilioRequest(WEBHOOK_URL, params, authToken);

  const body = new URLSearchParams(params).toString();
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (signature !== null) {
    headers["x-twilio-signature"] = signature;
  }

  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers,
    body,
  });
  const text = await res.text();
  return {
    status: res.status,
    contentType: res.headers.get("content-type") || "",
    body: text,
  };
}

async function main() {
  let passed = 0;
  let total = 0;

  function check(name, ok, detail) {
    total += 1;
    if (ok) passed += 1;
    console.log(`\n[${ok ? "PASS" : "FAIL"}] ${name}`);
    console.log(`  ${detail}`);
  }

  // 1. GET health check
  const getRes = await fetch(WEBHOOK_URL);
  const getJson = await getRes.json();
  check(
    "1. GET /api/webhook/twilio readiness check",
    getRes.status === 200 && getJson.ok === true,
    `HTTP ${getRes.status} -> ${JSON.stringify(getJson)}`
  );

  // 2. Reject invalid X-Twilio-Signature
  const badSig = await postWebhook(
    { From: FAKE_WHATSAPP_SENDER, Body: "Who owes me?", NumMedia: "0" },
    "invalid-signature-value"
  );
  check(
    "2. Reject forged request with invalid X-Twilio-Signature",
    badSig.status === 403,
    `HTTP ${badSig.status} -> ${badSig.body}`
  );

  // 3. Valid signed live query ("Who owes me?")
  const queryRes = await postWebhook({
    From: FAKE_WHATSAPP_SENDER,
    Body: "Who owes me?",
    NumMedia: "0",
  });
  const queryOk =
    queryRes.status === 200 &&
    queryRes.contentType.includes("text/xml") &&
    queryRes.body.includes("<Response><Message>") &&
    queryRes.body.includes("Mama Tunde");
  check(
    "3. Signed WhatsApp query returns live TwiML debtors list",
    queryOk,
    `HTTP ${queryRes.status} (${queryRes.contentType}) -> ${queryRes.body}`
  );

  // 4. Signed sale -> confirmation -> NO cancel (leaves ledger untouched)
  const saleRes = await postWebhook({
    From: FAKE_WHATSAPP_SENDER,
    Body: "Mama Tunde took 1 bag of rice, paid 20k, owes 15k",
    NumMedia: "0",
  });
  const saleOk =
    saleRes.status === 200 &&
    saleRes.body.includes("Reply YES to save or NO to cancel.");
  check(
    "4. Signed WhatsApp sale returns TwiML YES/NO confirmation",
    saleOk,
    `HTTP ${saleRes.status} -> ${saleRes.body}`
  );

  const cancelRes = await postWebhook({
    From: FAKE_WHATSAPP_SENDER,
    Body: "NO",
    NumMedia: "0",
  });
  const cancelOk =
    cancelRes.status === 200 &&
    cancelRes.body.includes("Cancelled. Nothing was saved.");
  check(
    "5. Signed WhatsApp NO reply cancels pending confirmation",
    cancelOk,
    `HTTP ${cancelRes.status} -> ${cancelRes.body}`
  );

  // 6. Audio attachment with unreachable fake MediaUrl0 returns graceful error TwiML (never crashes)
  const audioRes = await postWebhook({
    From: FAKE_WHATSAPP_SENDER,
    Body: "",
    NumMedia: "1",
    MediaUrl0: "https://api.twilio.com/2010-04-01/Accounts/AC_FAKE/Messages/MM_FAKE/Media/ME_FAKE",
    MediaContentType0: "audio/ogg",
  });
  const audioOk =
    audioRes.status === 200 &&
    audioRes.body.includes("could not process that voice note");
  check(
    "6. Unreachable audio MediaUrl0 handled gracefully without crashing",
    audioOk,
    `HTTP ${audioRes.status} -> ${audioRes.body}`
  );

  console.log(`\n========================================`);
  console.log(`Twilio Webhook Test Summary: ${passed}/${total} passed`);
  console.log(`========================================`);

  if (passed < total) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Webhook test failed:", err.message);
  process.exit(1);
});
