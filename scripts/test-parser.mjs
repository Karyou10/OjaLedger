/**
 * Phase 2 parser & confirmation-flow test suite.
 * Tests the example message plus 12 variations against the live /api/chat route
 * (cancelling each pending action with NO so seeded ledger data stays untouched).
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const SENDER_ID = "parser-test-runner";

const TEST_CASES = [
  {
    name: "1. Workflow example (English part payment)",
    message: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k.",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 2,
      amount_paid: 40000,
      amount_owed: 25000,
    },
  },
  {
    name: "2. Spelled-out number + comma format (English)",
    message: "Baba Sikiru bought 1 bag of garri for forty eight thousand, paid 20,000",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 1,
      total_amount: 48000,
      amount_paid: 20000,
    },
  },
  {
    name: "3. Naira prefix N40000 full cash sale",
    message: "Alhaja Risikat bought 2 kegs of groundnut oil for N56000 cash",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 2,
      total_amount: 56000,
      amount_paid: 56000,
      amount_owed: 0,
    },
  },
  {
    name: "4. Nigerian Pidgin part payment",
    message: "Chinedu carry 3 carton indomie, drop 15k, remain 12k",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 3,
      amount_paid: 15000,
      amount_owed: 12000,
    },
  },
  {
    name: "5. Nigerian Pidgin full credit",
    message: "Baba Sikiru collect 1 bag beans for 75k on credit, he never pay",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 1,
      total_amount: 75000,
      amount_paid: 0,
      amount_owed: 75000,
    },
  },
  {
    name: "6. Yoruba sale with Yoruba numbers",
    message: "Mama Tunde gba apo iresi meji, o san egberun ogoji, o ku egberun meedogun",
    expect: {
      intent: "record_sale",
      status: "awaiting_confirmation",
      quantity: 2,
      amount_paid: 40000,
      amount_owed: 15000,
    },
  },
  {
    name: "7. Ambiguous customer name ('Mama T')",
    message: "Mama T took 1 bag of rice, paid 30k, owes 5k",
    expect: {
      intent: "record_sale",
      status: "awaiting_customer_choice",
      quantity: 1,
      amount_paid: 30000,
      amount_owed: 5000,
    },
  },
  {
    name: "8. Debt payment (English)",
    message: "Baba Sikiru paid 10k from his debt",
    expect: {
      intent: "record_payment",
      status: "awaiting_confirmation",
      amount_paid: 10000,
    },
  },
  {
    name: "9. Debt payment (Yoruba + Pidgin mix)",
    message: "Mama Tope sanwo 12k for her balance",
    expect: {
      intent: "record_payment",
      status: "awaiting_confirmation",
      amount_paid: 12000,
    },
  },
  {
    name: "10. Restock with cost",
    message: "I restocked 10 bags of rice for 600k",
    expect: {
      intent: "restock",
      status: "awaiting_confirmation",
      quantity: 10,
      total_amount: 600000,
    },
  },
  {
    name: "11. Query debtors",
    message: "Who owes me money right now?",
    expect: {
      intent: "query_debtors",
      status: "query",
    },
  },
  {
    name: "12. Query stock (Pidgin)",
    message: "How many bag of rice remain for shop?",
    expect: {
      intent: "query_stock",
      status: "query",
    },
  },
  {
    name: "13. Unclear / missing amount",
    message: "Mama Tunde took rice",
    expect: {
      intent: "unclear",
      status: "clarify",
    },
  },
];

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
  // Ensure clean state before starting
  await sendChat("NO").catch(() => {});

  let passed = 0;

  for (const tc of TEST_CASES) {
    const result = await sendChat(tc.message);
    const parsed = result.parsed || {};
    const failures = [];

    if (tc.expect.intent && parsed.intent !== tc.expect.intent) {
      failures.push(`intent: expected ${tc.expect.intent}, got ${parsed.intent}`);
    }
    if (tc.expect.status && result.status !== tc.expect.status) {
      failures.push(`status: expected ${tc.expect.status}, got ${result.status}`);
    }
    for (const field of ["quantity", "total_amount", "amount_paid", "amount_owed"]) {
      if (tc.expect[field] !== undefined && parsed[field] !== tc.expect[field]) {
        failures.push(`${field}: expected ${tc.expect[field]}, got ${parsed[field]}`);
      }
    }

    const ok = failures.length === 0;
    if (ok) passed += 1;

    console.log(`\n[${ok ? "PASS" : "FAIL"}] ${tc.name}`);
    console.log(`  Input : ${tc.message}`);
    console.log(`  Parsed: ${JSON.stringify(parsed)}`);
    console.log(`  Reply : ${result.reply.replace(/\n/g, " | ")}`);
    if (!ok) {
      console.log(`  Issues: ${failures.join("; ")}`);
    }

    // Clear any pending confirmation so the next test starts fresh
    if (
      result.status === "awaiting_confirmation" ||
      result.status === "awaiting_customer_choice"
    ) {
      await sendChat("NO");
    }
  }

  console.log(`\n========================================`);
  console.log(`Parser Test Summary: ${passed}/${TEST_CASES.length} passed`);
  console.log(`========================================`);

  if (passed < TEST_CASES.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Test runner failed:", err.message);
  process.exit(1);
});
