/**
 * Phase 6 voice-note test suite.
 * Synthesizes spoken WAV clips (English, Pidgin, and a Yoruba phrase via Windows SAPI)
 * or tests a user-supplied audio file path against POST /api/chat/audio, printing the
 * transcript, parsed JSON, and confirmation reply honestly.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const SENDER_ID = "voice-test-runner";

const VOICE_TESTS = [
  {
    name: "1. English sale voice note",
    spokenText:
      "Mama Tunde took two bags of rice, paid forty thousand, owes twenty five thousand.",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 2,
      amount_paid: 40000,
      amount_owed: 25000,
    },
  },
  {
    name: "2. Pidgin sale voice note",
    spokenText:
      "Chinedu carry three carton indomie, drop fifteen thousand, remain twelve thousand.",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 3,
      amount_paid: 15000,
      amount_owed: 12000,
    },
  },
  {
    name: "3. Yoruba phrase voice note (Windows English TTS — honest benchmark)",
    spokenText:
      "Mama Tunde gba apo iresi meji, o san egberun ogoji, o ku egberun meedogun.",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 2,
      amount_paid: 40000,
      amount_owed: 15000,
    },
  },
];

function synthesizeWav(text, outPath) {
  const safeText = text.replace(/'/g, "''");
  const safePath = outPath.replace(/'/g, "''");
  const psScript = [
    "Add-Type -AssemblyName System.Speech;",
    "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
    "$synth.Rate = -1;",
    `$synth.SetOutputToWaveFile('${safePath}');`,
    `$synth.Speak('${safeText}');`,
    "$synth.Dispose();",
  ].join(" ");

  execFileSync("powershell", ["-NoProfile", "-Command", psScript], {
    stdio: "pipe",
  });
}

async function cancelPending() {
  await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ senderId: SENDER_ID, message: "NO" }),
  }).catch(() => {});
}

async function uploadAudio(filePath, mimeType = "audio/wav") {
  const bytes = fs.readFileSync(filePath);
  const form = new FormData();
  form.append("senderId", SENDER_ID);
  form.append("audio", new Blob([bytes], { type: mimeType }), path.basename(filePath));

  const res = await fetch(`${BASE_URL}/api/chat/audio`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${data.detail || data.error || "Upload failed"}`);
  }
  return data;
}

async function main() {
  await cancelPending();

  // Optional mode: test a specific real audio file passed on the CLI
  const customFile = process.argv[2];
  if (customFile) {
    const absPath = path.resolve(customFile);
    const result = await uploadAudio(absPath, "");
    console.log("Custom audio file:", absPath);
    console.log("Transcript:", result.transcript);
    console.log("Parsed    :", JSON.stringify(result.parsed));
    console.log("Reply     :", result.reply);
    await cancelPending();
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ojaledger-voice-"));
  let passed = 0;

  try {
    for (let i = 0; i < VOICE_TESTS.length; i++) {
      const tc = VOICE_TESTS[i];
      const wavPath = path.join(tmpDir, `clip-${i + 1}.wav`);
      synthesizeWav(tc.spokenText, wavPath);

      const result = await uploadAudio(wavPath, "audio/wav");
      const parsed = result.parsed || {};
      const failures = [];

      if (!result.reply.startsWith('Heard: "')) {
        failures.push('reply missing transcript prefix (Heard: "...")');
      }
      if (parsed.intent !== tc.expect.intent) {
        failures.push(`intent: expected ${tc.expect.intent}, got ${parsed.intent}`);
      }
      if (result.status !== tc.expect.status) {
        failures.push(`status: expected ${tc.expect.status}, got ${result.status}`);
      }
      for (const field of ["quantity", "amount_paid", "amount_owed"]) {
        if (tc.expect[field] !== undefined && parsed[field] !== tc.expect[field]) {
          failures.push(`${field}: expected ${tc.expect[field]}, got ${parsed[field]}`);
        }
      }

      const ok = failures.length === 0;
      if (ok) passed += 1;

      console.log(`\n[${ok ? "PASS" : "FAIL"}] ${tc.name}`);
      console.log(`  Spoken    : ${tc.spokenText}`);
      console.log(`  Transcript: ${result.transcript}`);
      console.log(`  Parsed    : ${JSON.stringify(parsed)}`);
      console.log(`  Reply     : ${result.reply.replace(/\n/g, " | ")}`);
      if (!ok) {
        console.log(`  Issues    : ${failures.join("; ")}`);
      }

      await cancelPending();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\n========================================`);
  console.log(`Voice Test Summary: ${passed}/${VOICE_TESTS.length} passed`);
  console.log(`========================================`);
}

main().catch((err) => {
  console.error("Voice test runner failed:", err.message);
  process.exit(1);
});
