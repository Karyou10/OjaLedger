import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

/**
 * Loads key=value pairs from .env.local without requiring an extra dependency.
 */
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(
      ".env.local not found. Copy .env.example to .env.local and fill in your Supabase keys first."
    );
  }

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function daysAgo(days, extraHours = 0) {
  const ms = (days * 24 + extraHours) * 60 * 60 * 1000;
  return new Date(Date.now() - ms).toISOString();
}

function formatNaira(amount) {
  return `₦${Number(amount).toLocaleString("en-NG")}`;
}

async function seed() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local."
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quick check that tables exist before attempting a reset
  const { error: probeError } = await supabase
    .from("customers")
    .select("id")
    .limit(1);

  if (probeError) {
    if (
      probeError.code === "42P01" ||
      probeError.message?.includes("Could not find the table")
    ) {
      throw new Error(
        "Database tables do not exist yet. Run supabase/migrations/001_initial_schema.sql in the Supabase SQL Editor first."
      );
    }
    throw new Error(`Supabase error: ${probeError.message}`);
  }

  console.log("Clearing existing demo rows (entries -> customers -> products)...");
  const nilUuid = "00000000-0000-0000-0000-000000000000";

  const { error: delEntriesErr } = await supabase
    .from("entries")
    .delete()
    .neq("id", nilUuid);
  if (delEntriesErr) throw new Error(`Failed clearing entries: ${delEntriesErr.message}`);

  const { error: delCustErr } = await supabase
    .from("customers")
    .delete()
    .neq("id", nilUuid);
  if (delCustErr) throw new Error(`Failed clearing customers: ${delCustErr.message}`);

  const { error: delProdErr } = await supabase
    .from("products")
    .delete()
    .neq("id", nilUuid);
  if (delProdErr) throw new Error(`Failed clearing products: ${delProdErr.message}`);

  // All names, phone numbers, and amounts below are strictly fake test data.
  const fakeCustomers = [
    { name: "Mama Tunde", phone: "2348000000001", created_at: daysAgo(10) },
    { name: "Baba Sikiru", phone: "2348000000002", created_at: daysAgo(9) },
    { name: "Alhaja Risikat", phone: "2348000000003", created_at: daysAgo(8) },
    { name: "Mama Tope", phone: "2348000000004", created_at: daysAgo(7) },
    { name: "Chinedu Okafor", phone: "2348000000005", created_at: daysAgo(6) },
  ];

  const { data: customers, error: custErr } = await supabase
    .from("customers")
    .insert(fakeCustomers)
    .select("*");
  if (custErr) throw new Error(`Failed inserting customers: ${custErr.message}`);

  const fakeProducts = [
    { name: "Rice", unit: "bag", stock_quantity: 12, low_stock_threshold: 5 },
    { name: "Garri", unit: "bag", stock_quantity: 3, low_stock_threshold: 5 },
    { name: "Beans", unit: "bag", stock_quantity: 4, low_stock_threshold: 5 },
    { name: "Groundnut Oil", unit: "keg", stock_quantity: 9, low_stock_threshold: 4 },
    { name: "Noodles", unit: "carton", stock_quantity: 2, low_stock_threshold: 5 },
  ];

  const { data: products, error: prodErr } = await supabase
    .from("products")
    .insert(fakeProducts)
    .select("*");
  if (prodErr) throw new Error(`Failed inserting products: ${prodErr.message}`);

  const customerByName = Object.fromEntries(customers.map((c) => [c.name, c.id]));
  const productByName = Object.fromEntries(products.map((p) => [p.name, p.id]));

  // Part payments are recorded as one 'sale' entry for the full amount
  // plus one 'payment' entry for the amount paid.
  const fakeEntries = [
    // Restocks (5 days ago)
    {
      type: "restock",
      customer_id: null,
      product_id: productByName["Rice"],
      quantity: 20,
      amount: 1200000,
      created_at: daysAgo(5),
      raw_message: "Restocked 20 bags of rice at 1.2m",
    },
    {
      type: "restock",
      customer_id: null,
      product_id: productByName["Garri"],
      quantity: 10,
      amount: 450000,
      created_at: daysAgo(5),
      raw_message: "Brought 10 bags of garri for 450k",
    },
    // Mama Tunde: 2 bags rice (65k total), paid 40k, owes 25k (4 days ago)
    {
      type: "sale",
      customer_id: customerByName["Mama Tunde"],
      product_id: productByName["Rice"],
      quantity: 2,
      amount: 65000,
      created_at: daysAgo(4),
      raw_message: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k",
    },
    {
      type: "payment",
      customer_id: customerByName["Mama Tunde"],
      product_id: productByName["Rice"],
      quantity: null,
      amount: 40000,
      created_at: daysAgo(4),
      raw_message: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k",
    },
    // Baba Sikiru: 1 bag garri (48k), paid 20k (3 days ago), paid 10k more (1 day ago) -> owes 18k
    {
      type: "sale",
      customer_id: customerByName["Baba Sikiru"],
      product_id: productByName["Garri"],
      quantity: 1,
      amount: 48000,
      created_at: daysAgo(3),
      raw_message: "Baba Sikiru buy 1 bag garri 48k, drop 20k",
    },
    {
      type: "payment",
      customer_id: customerByName["Baba Sikiru"],
      product_id: productByName["Garri"],
      quantity: null,
      amount: 20000,
      created_at: daysAgo(3),
      raw_message: "Baba Sikiru buy 1 bag garri 48k, drop 20k",
    },
    {
      type: "payment",
      customer_id: customerByName["Baba Sikiru"],
      product_id: null,
      quantity: null,
      amount: 10000,
      created_at: daysAgo(1),
      raw_message: "Baba Sikiru paid 10k",
    },
    // Alhaja Risikat: 2 kegs groundnut oil (56k), paid in full (2 days ago) -> owes 0
    {
      type: "sale",
      customer_id: customerByName["Alhaja Risikat"],
      product_id: productByName["Groundnut Oil"],
      quantity: 2,
      amount: 56000,
      created_at: daysAgo(2),
      raw_message: "Alhaja Risikat took 2 kegs groundnut oil, paid 56,000 full",
    },
    {
      type: "payment",
      customer_id: customerByName["Alhaja Risikat"],
      product_id: productByName["Groundnut Oil"],
      quantity: null,
      amount: 56000,
      created_at: daysAgo(2),
      raw_message: "Alhaja Risikat took 2 kegs groundnut oil, paid 56,000 full",
    },
    // Mama Tope: 3 cartons noodles (27k), paid 15k, owes 12k (today, 2 hours ago)
    {
      type: "sale",
      customer_id: customerByName["Mama Tope"],
      product_id: productByName["Noodles"],
      quantity: 3,
      amount: 27000,
      created_at: daysAgo(0, 2),
      raw_message: "Mama Tope took 3 cartons of noodles, paid 15k, balance 12k",
    },
    {
      type: "payment",
      customer_id: customerByName["Mama Tope"],
      product_id: productByName["Noodles"],
      quantity: null,
      amount: 15000,
      created_at: daysAgo(0, 2),
      raw_message: "Mama Tope took 3 cartons of noodles, paid 15k, balance 12k",
    },
    // Chinedu Okafor: 1 bag beans (75k), paid in full (today, 1 hour ago) -> owes 0
    {
      type: "sale",
      customer_id: customerByName["Chinedu Okafor"],
      product_id: productByName["Beans"],
      quantity: 1,
      amount: 75000,
      created_at: daysAgo(0, 1),
      raw_message: "Chinedu bought 1 bag of beans for 75k cash",
    },
    {
      type: "payment",
      customer_id: customerByName["Chinedu Okafor"],
      product_id: productByName["Beans"],
      quantity: null,
      amount: 75000,
      created_at: daysAgo(0, 1),
      raw_message: "Chinedu bought 1 bag of beans for 75k cash",
    },
  ];

  const { data: entries, error: entryErr } = await supabase
    .from("entries")
    .insert(fakeEntries)
    .select("*");
  if (entryErr) throw new Error(`Failed inserting entries: ${entryErr.message}`);

  console.log(
    `\nSeed complete: ${customers.length} customers, ${products.length} products, ${entries.length} entries.\n`
  );

  // Verify ledger debt math dynamically (never stored as a balance column)
  console.log("Calculated customer debts (sales - payments):");
  for (const customer of customers) {
    const custEntries = entries.filter((e) => e.customer_id === customer.id);
    const totalSales = custEntries
      .filter((e) => e.type === "sale")
      .reduce((sum, e) => sum + e.amount, 0);
    const totalPayments = custEntries
      .filter((e) => e.type === "payment")
      .reduce((sum, e) => sum + e.amount, 0);
    const debt = totalSales - totalPayments;
    console.log(
      `  - ${customer.name} (${customer.phone}): sales ${formatNaira(totalSales)}, paid ${formatNaira(totalPayments)}, owes ${formatNaira(debt)}`
    );
  }

  console.log("\nProducts and stock levels:");
  for (const product of products) {
    const flag =
      product.stock_quantity <= product.low_stock_threshold ? " [LOW STOCK]" : "";
    console.log(
      `  - ${product.name}: ${product.stock_quantity} ${product.unit}(s) (threshold ${product.low_stock_threshold})${flag}`
    );
  }
}

seed().catch((err) => {
  console.error("\nSeed failed:", err.message);
  process.exit(1);
});
