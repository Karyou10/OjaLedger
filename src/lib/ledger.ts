import { getSupabaseClient } from "@/lib/supabase";
import type {
  Customer,
  ParsedMessage,
  PendingActionPayload,
  Product,
} from "@/lib/types";

export function formatNairaNumber(amount: number): string {
  return Math.round(amount).toLocaleString("en-NG");
}

export function formatNaira(amount: number): string {
  return `₦${formatNairaNumber(amount)}`;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function loadCatalog(): Promise<{
  customers: Customer[];
  products: Product[];
}> {
  const supabase = getSupabaseClient();

  const [customersRes, productsRes] = await Promise.all([
    supabase.from("customers").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
  ]);

  if (customersRes.error) {
    throw new Error(`Failed loading customers: ${customersRes.error.message}`);
  }
  if (productsRes.error) {
    throw new Error(`Failed loading products: ${productsRes.error.message}`);
  }

  return {
    customers: (customersRes.data ?? []) as Customer[],
    products: (productsRes.data ?? []) as Product[],
  };
}

export type CustomerMatchResult =
  | { status: "matched"; customer: Customer }
  | { status: "ambiguous"; candidates: Customer[] }
  | { status: "new"; name: string };

/**
 * Matches a customer name loosely against existing customers.
 * Example: "Mama T" matches both "Mama Tunde" and "Mama Tope" -> returns ambiguous.
 */
export function matchCustomer(
  rawName: string,
  customers: Customer[]
): CustomerMatchResult {
  const query = normalizeText(rawName);
  if (!query) {
    return { status: "new", name: rawName.trim() };
  }

  // 1. Exact normalized match
  const exact = customers.find((c) => normalizeText(c.name) === query);
  if (exact) {
    return { status: "matched", customer: exact };
  }

  // 2. Prefix match on full name (e.g. "mama t" -> "mama tunde", "mama tope")
  const prefixMatches = customers.filter((c) =>
    normalizeText(c.name).startsWith(query)
  );
  if (prefixMatches.length === 1) {
    return { status: "matched", customer: prefixMatches[0] };
  }
  if (prefixMatches.length > 1) {
    return { status: "ambiguous", candidates: prefixMatches };
  }

  // 3. Token match: every query word matches the start of a word in customer's name
  const queryTokens = query.split(" ");
  const tokenMatches = customers.filter((c) => {
    const nameTokens = normalizeText(c.name).split(" ");
    return queryTokens.every((qt) =>
      nameTokens.some((nt) => nt.startsWith(qt))
    );
  });
  if (tokenMatches.length === 1) {
    return { status: "matched", customer: tokenMatches[0] };
  }
  if (tokenMatches.length > 1) {
    return { status: "ambiguous", candidates: tokenMatches };
  }

  // 4. Reverse containment (e.g. trader typed full name when DB has shorter name)
  const contained = customers.filter((c) =>
    query.includes(normalizeText(c.name))
  );
  if (contained.length === 1) {
    return { status: "matched", customer: contained[0] };
  }
  if (contained.length > 1) {
    return { status: "ambiguous", candidates: contained };
  }

  return { status: "new", name: rawName.trim() };
}

const PRODUCT_ALIASES: Record<string, string> = {
  iresi: "rice",
  gari: "garri",
  ewa: "beans",
  ororo: "groundnut oil",
  epo: "groundnut oil",
  oil: "groundnut oil",
  "veg oil": "groundnut oil",
  "vegetable oil": "groundnut oil",
  indomie: "noodles",
  noodle: "noodles",
};

export type ProductMatchResult =
  | { status: "matched"; product: Product }
  | { status: "ambiguous"; candidates: Product[] }
  | { status: "not_found"; query: string };

export function matchProduct(
  rawName: string,
  products: Product[]
): ProductMatchResult {
  const norm = normalizeText(rawName);
  const query = PRODUCT_ALIASES[norm] ?? norm;

  const exact = products.find((p) => normalizeText(p.name) === query);
  if (exact) {
    return { status: "matched", product: exact };
  }

  const partial = products.filter((p) => {
    const pNorm = normalizeText(p.name);
    return pNorm.includes(query) || query.includes(pNorm);
  });

  if (partial.length === 1) {
    return { status: "matched", product: partial[0] };
  }
  if (partial.length > 1) {
    return { status: "ambiguous", candidates: partial };
  }

  return { status: "not_found", query: rawName.trim() };
}

export type ResolvedAmounts =
  | { ok: true; total: number; paid: number; owed: number }
  | { ok: false; question: string };

/**
 * Resolves sale amounts according to OjaLedger ledger rules:
 * - If total is not stated, total = paid + owed.
 * - Never invent values when no amount is provided.
 */
export function resolveSaleAmounts(parsed: ParsedMessage): ResolvedAmounts {
  const { total_amount, amount_paid, amount_owed } = parsed;

  if (total_amount === null && amount_paid === null && amount_owed === null) {
    return {
      ok: false,
      question: "How much was the sale, and how much did the customer pay?",
    };
  }

  let total: number;
  let paid: number;
  let owed: number;

  if (total_amount !== null && amount_paid !== null && amount_owed !== null) {
    if (amount_paid + amount_owed !== total_amount) {
      return {
        ok: false,
        question: `The amounts do not add up (paid ${formatNairaNumber(amount_paid)} + owes ${formatNairaNumber(amount_owed)} ≠ total ${formatNairaNumber(total_amount)}). Please confirm the correct amounts.`,
      };
    }
    total = total_amount;
    paid = amount_paid;
    owed = amount_owed;
  } else if (total_amount === null && amount_paid !== null && amount_owed !== null) {
    paid = amount_paid;
    owed = amount_owed;
    total = paid + owed;
  } else if (total_amount !== null && amount_paid !== null && amount_owed === null) {
    if (amount_paid > total_amount) {
      return {
        ok: false,
        question: `Amount paid (${formatNairaNumber(amount_paid)}) is more than the total (${formatNairaNumber(total_amount)}). Please confirm the amounts.`,
      };
    }
    total = total_amount;
    paid = amount_paid;
    owed = total - paid;
  } else if (total_amount !== null && amount_paid === null && amount_owed !== null) {
    if (amount_owed > total_amount) {
      return {
        ok: false,
        question: `Amount owed (${formatNairaNumber(amount_owed)}) is more than the total (${formatNairaNumber(total_amount)}). Please confirm the amounts.`,
      };
    }
    total = total_amount;
    owed = amount_owed;
    paid = total - owed;
  } else if (total_amount !== null) {
    // Only total stated -> paid in full
    total = total_amount;
    paid = total_amount;
    owed = 0;
  } else if (amount_paid !== null) {
    // Only paid stated -> paid in full
    total = amount_paid;
    paid = amount_paid;
    owed = 0;
  } else {
    // Only owed stated -> full credit sale
    total = amount_owed as number;
    paid = 0;
    owed = amount_owed as number;
  }

  if (total <= 0) {
    return {
      ok: false,
      question: "Please state the sale amount in naira.",
    };
  }

  return { ok: true, total, paid, owed };
}

function pluralizeUnit(quantity: number, unit: string): string {
  return quantity === 1 ? unit : `${unit}s`;
}

export function formatConfirmationMessage(payload: PendingActionPayload): string {
  const prefix = payload.transcript ? `Heard: "${payload.transcript}"\n\n` : "";

  if (payload.intent === "record_sale") {
    const customerPart = payload.customer_name
      ? payload.is_new_customer
        ? `${payload.customer_name} (new customer)`
        : payload.customer_name
      : "Walk-in customer";
    const qty = payload.quantity ?? 1;
    const unit = payload.product_unit ?? "unit";
    const itemPart = `${qty} ${pluralizeUnit(qty, unit)} of ${payload.product_name}`;

    const paymentPart =
      payload.amount_owed === 0
        ? `paid ${formatNairaNumber(payload.amount_paid)} in full`
        : `paid ${formatNairaNumber(payload.amount_paid)}, owes ${formatNairaNumber(payload.amount_owed)}`;

    return `${prefix}${customerPart}, ${itemPart}, ${paymentPart}. Reply YES to save or NO to cancel.`;
  }

  if (payload.intent === "record_payment") {
    const customerPart = payload.is_new_customer
      ? `${payload.customer_name} (new customer)`
      : payload.customer_name;
    return `${prefix}Payment from ${customerPart}: ${formatNairaNumber(payload.amount_paid)}. Reply YES to save or NO to cancel.`;
  }

  // restock
  const qty = payload.quantity ?? 1;
  const unit = payload.product_unit ?? "unit";
  const costPart =
    payload.total_amount > 0
      ? ` for ${formatNairaNumber(payload.total_amount)}`
      : " (cost not stated)";
  return `${prefix}Restock: ${qty} ${pluralizeUnit(qty, unit)} of ${payload.product_name}${costPart}. Reply YES to save or NO to cancel.`;
}

export async function getCustomerDebt(customerId: string): Promise<number> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("entries")
    .select("type, amount")
    .eq("customer_id", customerId)
    .in("type", ["sale", "payment"]);

  if (error) {
    throw new Error(`Failed calculating customer debt: ${error.message}`);
  }

  let sales = 0;
  let payments = 0;
  for (const row of data ?? []) {
    if (row.type === "sale") sales += row.amount;
    if (row.type === "payment") payments += row.amount;
  }
  return sales - payments;
}

/**
 * Commits a confirmed action to Supabase following the ledger design:
 * - record_sale: 1 sale entry (full total) + 1 payment entry (if paid > 0), decrements stock.
 * - record_payment: 1 payment entry.
 * - restock: 1 restock entry, increments stock.
 */
export async function saveConfirmedAction(
  payload: PendingActionPayload,
  rawMessage: string
): Promise<{ reply: string; savedEntryIds: string[] }> {
  const supabase = getSupabaseClient();
  let customerId = payload.customer_id;

  if (payload.is_new_customer && payload.customer_name) {
    const { data: newCust, error: custErr } = await supabase
      .from("customers")
      .insert({ name: payload.customer_name, phone: null })
      .select("id")
      .single();

    if (custErr || !newCust) {
      throw new Error(
        `Failed creating customer ${payload.customer_name}: ${custErr?.message ?? "unknown error"}`
      );
    }
    customerId = newCust.id;
  }

  const savedEntryIds: string[] = [];

  if (payload.intent === "record_sale") {
    const { data: saleRow, error: saleErr } = await supabase
      .from("entries")
      .insert({
        type: "sale",
        customer_id: customerId,
        product_id: payload.product_id,
        quantity: payload.quantity,
        amount: payload.total_amount,
        raw_message: rawMessage,
      })
      .select("id")
      .single();

    if (saleErr || !saleRow) {
      throw new Error(`Failed saving sale entry: ${saleErr?.message ?? "unknown error"}`);
    }
    savedEntryIds.push(saleRow.id);

    if (payload.amount_paid > 0) {
      const { data: payRow, error: payErr } = await supabase
        .from("entries")
        .insert({
          type: "payment",
          customer_id: customerId,
          product_id: payload.product_id,
          quantity: null,
          amount: payload.amount_paid,
          raw_message: rawMessage,
        })
        .select("id")
        .single();

      if (payErr || !payRow) {
        throw new Error(
          `Sale saved, but failed saving payment entry: ${payErr?.message ?? "unknown error"}`
        );
      }
      savedEntryIds.push(payRow.id);
    }

    let stockNote = "";
    if (payload.product_id && payload.quantity) {
      const { data: prod, error: prodErr } = await supabase
        .from("products")
        .select("stock_quantity, low_stock_threshold, unit, name")
        .eq("id", payload.product_id)
        .single();

      if (!prodErr && prod) {
        const nextStock = Math.max(0, prod.stock_quantity - payload.quantity);
        const { error: updErr } = await supabase
          .from("products")
          .update({ stock_quantity: nextStock })
          .eq("id", payload.product_id);

        if (updErr) {
          throw new Error(`Sale saved, but stock update failed: ${updErr.message}`);
        }
        const lowWarning =
          nextStock <= prod.low_stock_threshold ? " (LOW STOCK)" : "";
        stockNote = ` ${prod.name} remaining: ${nextStock} ${pluralizeUnit(nextStock, prod.unit)}${lowWarning}.`;
      }
    }

    let debtNote = "";
    if (customerId && payload.customer_name) {
      const currentDebt = await getCustomerDebt(customerId);
      debtNote =
        currentDebt > 0
          ? ` ${payload.customer_name}'s total debt is now ${formatNaira(currentDebt)}.`
          : ` ${payload.customer_name} now owes ${formatNaira(0)}.`;
    }

    return {
      reply: `Saved!${debtNote}${stockNote}`,
      savedEntryIds,
    };
  }

  if (payload.intent === "record_payment") {
    const { data: payRow, error: payErr } = await supabase
      .from("entries")
      .insert({
        type: "payment",
        customer_id: customerId,
        product_id: null,
        quantity: null,
        amount: payload.amount_paid,
        raw_message: rawMessage,
      })
      .select("id")
      .single();

    if (payErr || !payRow) {
      throw new Error(`Failed saving payment entry: ${payErr?.message ?? "unknown error"}`);
    }
    savedEntryIds.push(payRow.id);

    const currentDebt = customerId ? await getCustomerDebt(customerId) : 0;
    const debtText =
      currentDebt > 0
        ? `${payload.customer_name} now owes ${formatNaira(currentDebt)}.`
        : `${payload.customer_name} has cleared their debt (${formatNaira(0)} owed).`;

    return {
      reply: `Saved payment of ${formatNaira(payload.amount_paid)}. ${debtText}`,
      savedEntryIds,
    };
  }

  // restock
  const { data: restockRow, error: restockErr } = await supabase
    .from("entries")
    .insert({
      type: "restock",
      customer_id: null,
      product_id: payload.product_id,
      quantity: payload.quantity,
      amount: payload.total_amount,
      raw_message: rawMessage,
    })
    .select("id")
    .single();

  if (restockErr || !restockRow) {
    throw new Error(`Failed saving restock entry: ${restockErr?.message ?? "unknown error"}`);
  }
  savedEntryIds.push(restockRow.id);

  let stockNote = "";
  if (payload.product_id && payload.quantity) {
    const { data: prod, error: prodErr } = await supabase
      .from("products")
      .select("stock_quantity, unit, name")
      .eq("id", payload.product_id)
      .single();

    if (!prodErr && prod) {
      const nextStock = prod.stock_quantity + payload.quantity;
      const { error: updErr } = await supabase
        .from("products")
        .update({ stock_quantity: nextStock })
        .eq("id", payload.product_id);

      if (updErr) {
        throw new Error(`Restock saved, but stock update failed: ${updErr.message}`);
      }
      stockNote = ` ${prod.name} stock is now ${nextStock} ${pluralizeUnit(nextStock, prod.unit)}.`;
    }
  }

  return {
    reply: `Saved restock!${stockNote}`,
    savedEntryIds,
  };
}
