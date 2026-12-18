/**
 * Phase 4 live chat query test suite.
 * Tests 7 debtor and stock questions against /api/chat and verifies the plain-language replies
 * match live data from /api/dashboard.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const SENDER_ID = "query-test-runner";

async function sendChat(message) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ senderId: SENDER_ID, message }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${data.detail || data.error || "Request failed"}`);
  }
  return data;
}

async function main() {
  // Fetch live dashboard ground truth so assertions stay accurate even after new sales
  const dashRes = await fetch(`${BASE_URL}/api/dashboard`);
  if (!dashRes.ok) {
    throw new Error(`Failed to fetch /api/dashboard: HTTP ${dashRes.status}`);
  }
  const dash = await dashRes.json();
  const rice = dash.stock.find((s) => s.name === "Rice");
  const garri = dash.stock.find((s) => s.name === "Garri");
  const mamaTunde = dash.debtors.find((d) => d.name === "Mama Tunde");
  const expectedTotalOwed = dash.todaySales.totalOutstandingDebt.toLocaleString("en-NG");

  const tests = [
    {
      name: "1. General debtors query",
      message: "Who owes me?",
      expectIntent: "query_debtors",
      mustInclude: [expectedTotalOwed, "Mama Tunde", "Baba Sikiru"],
    },
    {
      name: "2. Specific debtor query (Mama Tunde)",
      message: "How much does Mama Tunde owe?",
      expectIntent: "query_debtors",
      mustInclude: ["Mama Tunde", mamaTunde.amountOwed.toLocaleString("en-NG")],
    },
    {
      name: "3. Paid-up customer query (Alhaja Risikat)",
      message: "Does Alhaja Risikat owe me anything?",
      expectIntent: "query_debtors",
      mustInclude: ["Alhaja Risikat", "₦0"],
    },
    {
      name: "4. Ambiguous customer query ('Mama T')",
      message: "How much does Mama T owe?",
      expectIntent: "query_debtors",
      mustInclude: ["Mama Tunde", "Mama Tope"],
    },
    {
      name: "5. Specific stock query (Rice)",
      message: "How many bags of rice remain?",
      expectIntent: "query_stock",
      mustInclude: ["Rice", String(rice.stockQuantity)],
    },
    {
      name: "6. Low-stock item in Pidgin (Garri)",
      message: "How many bag of garri remain for shop?",
      expectIntent: "query_stock",
      mustInclude: ["Garri", String(garri.stockQuantity), "LOW STOCK"],
    },
    {
      name: "7. Full stock overview",
      message: "Check all my stock",
      expectIntent: "query_stock",
      mustInclude: ["Rice", "Garri", "Beans", "Groundnut Oil", "Noodles", "LOW STOCK"],
    },
  ];

  // Ensure no stale pending state
  await sendChat("NO").catch(() => {});

  let passed = 0;

  for (const tc of tests) {
    const result = await sendChat(tc.message);
    const failures = [];

    if (result.status !== "query") {
      failures.push(`status: expected query, got ${result.status}`);
    }
    if (result.parsed?.intent !== tc.expectIntent) {
      failures.push(`intent: expected ${tc.expectIntent}, got ${result.parsed?.intent}`);
    }
    for (const token of tc.mustInclude) {
      if (!result.reply.includes(token)) {
        failures.push(`reply missing "${token}"`);
      }
    }

    const ok = failures.length === 0;
    if (ok) passed += 1;

    console.log(`\n[${ok ? "PASS" : "FAIL"}] ${tc.name}`);
    console.log(`  Input : ${tc.message}`);
    console.log(`  Reply : ${result.reply.replace(/\n/g, " | ")}`);
    if (!ok) {
      console.log(`  Issues: ${failures.join("; ")}`);
    }
  }

  console.log(`\n========================================`);
  console.log(`Query Test Summary: ${passed}/${tests.length} passed`);
  console.log(`========================================`);

  if (passed < tests.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Query test runner failed:", err.message);
  process.exit(1);
});
