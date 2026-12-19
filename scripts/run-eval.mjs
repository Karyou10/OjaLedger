/**
 * Phase 7 multilingual evaluation runner.
 * Runs all cases in tests/eval-messages.json against POST /api/chat (cancelling
 * any pending confirmations with NO so database rows stay untouched), prints
 * the overall and per-category pass rates plus every failure, and optionally
 * writes a JSON report via --out <file>.
 */

import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const SENDER_ID = "eval-suite-runner";
const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 4500);

function parseOutArg() {
  const idx = process.argv.indexOf("--out");
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.cwd(), process.argv[idx + 1]);
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendChat(message, allowRateLimitRetry = true) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ senderId: SENDER_ID, message }),
  });
  const data = await res.json();
  if (!res.ok) {
    const errText = data.detail || data.error || "Request failed";
    if (
      allowRateLimitRetry &&
      (errText.includes("429") || errText.includes("RESOURCE_EXHAUSTED"))
    ) {
      console.warn("  [eval] Hit Gemini 429 rate limit; waiting 60s and retrying once...");
      await sleep(60000);
      return sendChat(message, false);
    }
    throw new Error(`HTTP ${res.status}: ${errText}`);
  }
  return data;
}

function evaluateCase(tc, result) {
  const exp = tc.expected;
  const parsed = result.parsed || {};
  const failures = [];

  if (exp.intent && parsed.intent !== exp.intent) {
    failures.push(`intent: expected "${exp.intent}", got "${parsed.intent}"`);
  }
  if (exp.allowedIntents && !exp.allowedIntents.includes(parsed.intent)) {
    failures.push(
      `intent: expected one of [${exp.allowedIntents.join(", ")}], got "${parsed.intent}"`
    );
  }
  if (exp.status && result.status !== exp.status) {
    failures.push(`status: expected "${exp.status}", got "${result.status}"`);
  }
  if (
    exp.product_name &&
    (parsed.product_name || "").toLowerCase() !== exp.product_name.toLowerCase()
  ) {
    failures.push(
      `product_name: expected "${exp.product_name}", got "${parsed.product_name}"`
    );
  }
  for (const field of ["quantity", "total_amount", "amount_paid", "amount_owed"]) {
    if (exp[field] !== undefined && parsed[field] !== exp[field]) {
      failures.push(`${field}: expected ${exp[field]}, got ${parsed[field]}`);
    }
  }
  if (Array.isArray(exp.replyIncludes)) {
    for (const token of exp.replyIncludes) {
      if (!(result.reply || "").includes(token)) {
        failures.push(`reply missing "${token}"`);
      }
    }
  }

  return failures;
}

async function main() {
  const datasetPath = path.resolve(process.cwd(), "tests/eval-messages.json");
  const cases = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
  const outPath = parseOutArg();

  // Clear any leftover pending state before starting
  await sendChat("NO").catch(() => {});

  const categoryStats = {};
  const records = [];
  let passed = 0;

  for (const tc of cases) {
    if (!categoryStats[tc.category]) {
      categoryStats[tc.category] = { passed: 0, total: 0 };
    }
    categoryStats[tc.category].total += 1;

    let result;
    let failures;
    try {
      result = await sendChat(tc.message);
      failures = evaluateCase(tc, result);
    } catch (err) {
      result = { status: "error", reply: err.message, parsed: null };
      failures = [`request error: ${err.message}`];
    }

    const ok = failures.length === 0;
    if (ok) {
      passed += 1;
      categoryStats[tc.category].passed += 1;
    }

    records.push({
      id: tc.id,
      category: tc.category,
      message: tc.message,
      ok,
      failures,
      expected: tc.expected,
      actual: {
        status: result.status,
        parsed: result.parsed ?? null,
        reply: result.reply,
      },
    });

    console.log(`[${ok ? "PASS" : "FAIL"}] ${tc.id} (${tc.category}): ${tc.message}`);
    if (!ok) {
      console.log(`  Failures: ${failures.join("; ")}`);
      console.log(`  Parsed  : ${JSON.stringify(result.parsed)}`);
      console.log(`  Reply   : ${(result.reply || "").replace(/\n/g, " | ")}`);
    }

    if (
      result.status === "awaiting_confirmation" ||
      result.status === "awaiting_customer_choice"
    ) {
      await sendChat("NO").catch(() => {});
    }

    if (DELAY_MS > 0) {
      await sleep(DELAY_MS);
    }
  }

  const pct = ((passed / cases.length) * 100).toFixed(1);
  console.log("\n========================================");
  console.log(`OVERALL PASS RATE: ${passed}/${cases.length} (${pct}%)`);
  console.log("By category:");
  for (const [cat, stats] of Object.entries(categoryStats)) {
    const catPct = ((stats.passed / stats.total) * 100).toFixed(1);
    console.log(`  - ${cat}: ${stats.passed}/${stats.total} (${catPct}%)`);
  }
  console.log("========================================");

  const failedRecords = records.filter((r) => !r.ok);
  if (failedRecords.length > 0) {
    console.log(`\nFailed cases (${failedRecords.length}):`);
    for (const r of failedRecords) {
      console.log(`  - ${r.id}: ${r.failures.join("; ")}`);
    }
  }

  if (outPath) {
    const report = {
      timestamp: new Date().toISOString(),
      total: cases.length,
      passed,
      passRatePercent: Number(pct),
      byCategory: categoryStats,
      results: records,
    };
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
    console.log(`\nSaved JSON report to ${outPath}`);
  }
}

main().catch((err) => {
  console.error("Eval runner failed:", err.message);
  process.exit(1);
});
