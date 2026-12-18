import {
  formatConfirmationMessage,
  loadCatalog,
  matchCustomer,
  matchProduct,
  resolveSaleAmounts,
  saveConfirmedAction,
} from "@/lib/ledger";
import { parseTraderMessage } from "@/lib/parser";
import { answerDebtorsQuery, answerStockQuery } from "@/lib/queries";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  ParsedMessage,
  PendingActionPayload,
  PendingConfirmationRow,
  PendingState,
} from "@/lib/types";

const YES_WORDS = new Set(["yes", "y", "ok", "okay", "confirm", "beeni", "bẹ́ẹ̀ni"]);
const NO_WORDS = new Set(["no", "n", "cancel", "stop", "rara", "rárá"]);

function normalizeReply(text: string): string {
  return text.trim().toLowerCase().replace(/[.!,?]+$/g, "");
}

async function getPending(senderId: string): Promise<PendingConfirmationRow | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("pending_confirmations")
    .select("*")
    .eq("sender_id", senderId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed reading pending state: ${error.message}`);
  }
  return (data as PendingConfirmationRow | null) ?? null;
}

async function setPending(
  senderId: string,
  state: PendingState,
  payload: PendingActionPayload,
  rawMessage: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("pending_confirmations").upsert(
    {
      sender_id: senderId,
      state,
      payload,
      raw_message: rawMessage,
      created_at: new Date().toISOString(),
    },
    { onConflict: "sender_id" }
  );

  if (error) {
    throw new Error(`Failed saving pending confirmation: ${error.message}`);
  }
}

async function clearPending(senderId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("pending_confirmations")
    .delete()
    .eq("sender_id", senderId);

  if (error) {
    throw new Error(`Failed clearing pending confirmation: ${error.message}`);
  }
}

export interface IncomingMessageResult {
  reply: string;
  status:
    | "awaiting_confirmation"
    | "awaiting_customer_choice"
    | "saved"
    | "cancelled"
    | "query"
    | "clarify";
  parsed?: ParsedMessage;
}

/**
 * Shared backend entry point for both Web Chat (/api/chat) and WhatsApp (/api/webhook/twilio).
 */
export async function handleIncomingMessage(input: {
  senderId: string;
  text: string;
  transcript?: string | null;
}): Promise<IncomingMessageResult> {
  const senderId = input.senderId.trim();
  const text = input.text.trim();

  if (!senderId || !text) {
    return {
      status: "clarify",
      reply: "Please type a message to record a sale, payment, restock, or question.",
    };
  }

  const pending = await getPending(senderId);
  const normalized = normalizeReply(text);

  // Step 1: Handle an active YES/NO confirmation
  if (pending?.state === "awaiting_confirmation") {
    if (YES_WORDS.has(normalized)) {
      const saved = await saveConfirmedAction(pending.payload, pending.raw_message);
      await clearPending(senderId);
      return {
        status: "saved",
        reply: saved.reply,
      };
    }

    if (NO_WORDS.has(normalized)) {
      await clearPending(senderId);
      return {
        status: "cancelled",
        reply: "Cancelled. Nothing was saved.",
      };
    }

    return {
      status: "awaiting_confirmation",
      reply: `You have a pending entry waiting:\n${formatConfirmationMessage(pending.payload)}`,
    };
  }

  // Step 2: Handle an active ambiguous-customer disambiguation
  if (pending?.state === "awaiting_customer_choice") {
    if (NO_WORDS.has(normalized)) {
      await clearPending(senderId);
      return {
        status: "cancelled",
        reply: "Cancelled. Nothing was saved.",
      };
    }

    const candidates = pending.payload.candidate_customers ?? [];
    const numChoice = Number.parseInt(normalized, 10);
    let chosen =
      Number.isInteger(numChoice) &&
      numChoice >= 1 &&
      numChoice <= candidates.length
        ? candidates[numChoice - 1]
        : candidates.find((c) => c.name.toLowerCase() === normalized);

    if (!chosen) {
      const partialMatches = candidates.filter((c) =>
        c.name.toLowerCase().includes(normalized)
      );
      if (partialMatches.length === 1) {
        chosen = partialMatches[0];
      }
    }

    if (!chosen) {
      const options = candidates.map((c, idx) => `${idx + 1}. ${c.name}`).join("\n");
      return {
        status: "awaiting_customer_choice",
        reply: `Please pick one customer (name or number), or reply NO to cancel:\n${options}`,
      };
    }

    const updatedPayload: PendingActionPayload = {
      ...pending.payload,
      customer_id: chosen.id,
      customer_name: chosen.name,
      is_new_customer: false,
      candidate_customers: undefined,
    };

    await setPending(senderId, "awaiting_confirmation", updatedPayload, pending.raw_message);
    return {
      status: "awaiting_confirmation",
      reply: formatConfirmationMessage(updatedPayload),
    };
  }

  // Step 3: Parse a brand-new trader message
  const catalog = await loadCatalog();
  const parsed = await parseTraderMessage(text, {
    customers: catalog.customers,
    products: catalog.products,
  });

  if (parsed.intent === "unclear") {
    return {
      status: "clarify",
      parsed,
      reply:
        parsed.follow_up_question ??
        "I did not catch all the details. Please state the customer, item, quantity, and amount.",
    };
  }

  if (parsed.intent === "query_debtors") {
    const reply = await answerDebtorsQuery(parsed.customer_name, catalog.customers);
    return {
      status: "query",
      parsed,
      reply,
    };
  }

  if (parsed.intent === "query_stock") {
    const reply = await answerStockQuery(parsed.product_name, catalog.products);
    return {
      status: "query",
      parsed,
      reply,
    };
  }

  if (parsed.intent === "record_sale") {
    if (!parsed.product_name) {
      return {
        status: "clarify",
        parsed,
        reply: "Which item did the customer buy?",
      };
    }

    const productMatch = matchProduct(parsed.product_name, catalog.products);
    if (productMatch.status === "not_found") {
      const known = catalog.products.map((p) => p.name).join(", ");
      return {
        status: "clarify",
        parsed,
        reply: `I don't have "${parsed.product_name}" in your stock list. Available items: ${known}.`,
      };
    }
    if (productMatch.status === "ambiguous") {
      const names = productMatch.candidates.map((p) => p.name).join(" or ");
      return {
        status: "clarify",
        parsed,
        reply: `Which item did you mean: ${names}?`,
      };
    }

    const quantity = parsed.quantity;
    if (!quantity || quantity <= 0) {
      return {
        status: "clarify",
        parsed,
        reply: `How many ${productMatch.product.unit}s of ${productMatch.product.name} were sold?`,
      };
    }

    const amounts = resolveSaleAmounts(parsed);
    if (!amounts.ok) {
      return {
        status: "clarify",
        parsed,
        reply: amounts.question,
      };
    }

    // Credit sales require a customer so debt can be tracked
    if (amounts.owed > 0 && !parsed.customer_name) {
      return {
        status: "clarify",
        parsed,
        reply: "Who took the goods on credit? Please include the customer's name.",
      };
    }

    let customerId: string | null = null;
    let customerName: string | null = null;
    let isNewCustomer = false;

    if (parsed.customer_name) {
      const custMatch = matchCustomer(parsed.customer_name, catalog.customers);
      if (custMatch.status === "ambiguous") {
        const draftPayload: PendingActionPayload = {
          intent: "record_sale",
          customer_id: null,
          customer_name: null,
          is_new_customer: false,
          candidate_customers: custMatch.candidates.map((c) => ({
            id: c.id,
            name: c.name,
          })),
          product_id: productMatch.product.id,
          product_name: productMatch.product.name,
          product_unit: productMatch.product.unit,
          quantity,
          total_amount: amounts.total,
          amount_paid: amounts.paid,
          amount_owed: amounts.owed,
          transcript: input.transcript ?? null,
        };
        await setPending(senderId, "awaiting_customer_choice", draftPayload, text);
        const options = custMatch.candidates
          .map((c, idx) => `${idx + 1}. ${c.name}`)
          .join("\n");
        return {
          status: "awaiting_customer_choice",
          parsed,
          reply: `Which customer did you mean?\n${options}\nReply with the name or number (or NO to cancel).`,
        };
      }
      if (custMatch.status === "matched") {
        customerId = custMatch.customer.id;
        customerName = custMatch.customer.name;
      } else {
        customerName = custMatch.name;
        isNewCustomer = true;
      }
    }

    const payload: PendingActionPayload = {
      intent: "record_sale",
      customer_id: customerId,
      customer_name: customerName,
      is_new_customer: isNewCustomer,
      product_id: productMatch.product.id,
      product_name: productMatch.product.name,
      product_unit: productMatch.product.unit,
      quantity,
      total_amount: amounts.total,
      amount_paid: amounts.paid,
      amount_owed: amounts.owed,
      transcript: input.transcript ?? null,
    };

    await setPending(senderId, "awaiting_confirmation", payload, text);
    return {
      status: "awaiting_confirmation",
      parsed,
      reply: formatConfirmationMessage(payload),
    };
  }

  if (parsed.intent === "record_payment") {
    const amountPaid = parsed.amount_paid ?? parsed.total_amount;
    if (!amountPaid || amountPaid <= 0) {
      return {
        status: "clarify",
        parsed,
        reply: "How much did the customer pay?",
      };
    }

    if (!parsed.customer_name) {
      return {
        status: "clarify",
        parsed,
        reply: "Which customer made this payment?",
      };
    }

    const custMatch = matchCustomer(parsed.customer_name, catalog.customers);
    if (custMatch.status === "ambiguous") {
      const draftPayload: PendingActionPayload = {
        intent: "record_payment",
        customer_id: null,
        customer_name: null,
        is_new_customer: false,
        candidate_customers: custMatch.candidates.map((c) => ({
          id: c.id,
          name: c.name,
        })),
        product_id: null,
        product_name: null,
        product_unit: null,
        quantity: null,
        total_amount: amountPaid,
        amount_paid: amountPaid,
        amount_owed: 0,
        transcript: input.transcript ?? null,
      };
      await setPending(senderId, "awaiting_customer_choice", draftPayload, text);
      const options = custMatch.candidates
        .map((c, idx) => `${idx + 1}. ${c.name}`)
        .join("\n");
      return {
        status: "awaiting_customer_choice",
        parsed,
        reply: `Which customer made this payment?\n${options}\nReply with the name or number (or NO to cancel).`,
      };
    }

    const payload: PendingActionPayload = {
      intent: "record_payment",
      customer_id: custMatch.status === "matched" ? custMatch.customer.id : null,
      customer_name:
        custMatch.status === "matched" ? custMatch.customer.name : custMatch.name,
      is_new_customer: custMatch.status === "new",
      product_id: null,
      product_name: null,
      product_unit: null,
      quantity: null,
      total_amount: amountPaid,
      amount_paid: amountPaid,
      amount_owed: 0,
      transcript: input.transcript ?? null,
    };

    await setPending(senderId, "awaiting_confirmation", payload, text);
    return {
      status: "awaiting_confirmation",
      parsed,
      reply: formatConfirmationMessage(payload),
    };
  }

  // restock
  if (!parsed.product_name) {
    return {
      status: "clarify",
      parsed,
      reply: "Which item did you restock?",
    };
  }

  const productMatch = matchProduct(parsed.product_name, catalog.products);
  if (productMatch.status === "not_found") {
    const known = catalog.products.map((p) => p.name).join(", ");
    return {
      status: "clarify",
      parsed,
      reply: `I don't have "${parsed.product_name}" in your stock list. Available items: ${known}.`,
    };
  }
  if (productMatch.status === "ambiguous") {
    const names = productMatch.candidates.map((p) => p.name).join(" or ");
    return {
      status: "clarify",
      parsed,
      reply: `Which item did you restock: ${names}?`,
    };
  }

  if (!parsed.quantity || parsed.quantity <= 0) {
    return {
      status: "clarify",
      parsed,
      reply: `How many ${productMatch.product.unit}s of ${productMatch.product.name} did you restock?`,
    };
  }

  const restockCost = parsed.total_amount ?? parsed.amount_paid ?? 0;
  const payload: PendingActionPayload = {
    intent: "restock",
    customer_id: null,
    customer_name: null,
    is_new_customer: false,
    product_id: productMatch.product.id,
    product_name: productMatch.product.name,
    product_unit: productMatch.product.unit,
    quantity: parsed.quantity,
    total_amount: restockCost,
    amount_paid: restockCost,
    amount_owed: 0,
    transcript: input.transcript ?? null,
  };

  await setPending(senderId, "awaiting_confirmation", payload, text);
  return {
    status: "awaiting_confirmation",
    parsed,
    reply: formatConfirmationMessage(payload),
  };
}
