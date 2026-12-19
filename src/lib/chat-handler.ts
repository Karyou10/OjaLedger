import {
  formatConfirmationMessage,
  loadCatalog,
  matchCustomer,
  matchProduct,
  resolveSaleAmounts,
  saveConfirmedAction,
} from "@/lib/ledger";
import { parseTraderAudioMessage, parseTraderMessage } from "@/lib/parser";
import { answerDebtorsQuery, answerStockQuery } from "@/lib/queries";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  Customer,
  ParsedMessage,
  PendingActionPayload,
  PendingConfirmationRow,
  PendingState,
  Product,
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
  transcript?: string;
}

function withTranscriptPrefix(reply: string, transcript?: string | null): string {
  if (!transcript) return reply;
  if (reply.startsWith('Heard: "')) return reply;
  return `Heard: "${transcript}"\n\n${reply}`;
}

async function handlePendingState(
  senderId: string,
  pending: PendingConfirmationRow,
  text: string,
  transcript?: string | null
): Promise<IncomingMessageResult> {
  const normalized = normalizeReply(text);

  if (pending.state === "awaiting_confirmation") {
    if (YES_WORDS.has(normalized)) {
      const saved = await saveConfirmedAction(pending.payload, pending.raw_message);
      await clearPending(senderId);
      return {
        status: "saved",
        reply: withTranscriptPrefix(saved.reply, transcript),
        transcript: transcript ?? undefined,
      };
    }

    if (NO_WORDS.has(normalized)) {
      await clearPending(senderId);
      return {
        status: "cancelled",
        reply: withTranscriptPrefix("Cancelled. Nothing was saved.", transcript),
        transcript: transcript ?? undefined,
      };
    }

    return {
      status: "awaiting_confirmation",
      reply: withTranscriptPrefix(
        `You have a pending entry waiting:\n${formatConfirmationMessage(pending.payload)}`,
        transcript
      ),
      transcript: transcript ?? undefined,
    };
  }

  // awaiting_customer_choice
  if (NO_WORDS.has(normalized)) {
    await clearPending(senderId);
    return {
      status: "cancelled",
      reply: withTranscriptPrefix("Cancelled. Nothing was saved.", transcript),
      transcript: transcript ?? undefined,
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
      reply: withTranscriptPrefix(
        `Please pick one customer (name or number), or reply NO to cancel:\n${options}`,
        transcript
      ),
      transcript: transcript ?? undefined,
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
    transcript: transcript ?? undefined,
  };
}

/**
 * Shared downstream pipeline for both text messages and transcribed voice notes.
 */
async function processParsedMessage(args: {
  senderId: string;
  rawMessage: string;
  parsed: ParsedMessage;
  catalog: { customers: Customer[]; products: Product[] };
  transcript?: string | null;
}): Promise<IncomingMessageResult> {
  const { senderId, rawMessage, parsed, catalog, transcript } = args;

  if (parsed.intent === "unclear") {
    const baseReply =
      parsed.follow_up_question ??
      "I did not catch all the details. Please state the customer, item, quantity, and amount.";
    return {
      status: "clarify",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(baseReply, transcript),
    };
  }

  if (parsed.intent === "query_debtors") {
    const reply = await answerDebtorsQuery(parsed.customer_name, catalog.customers);
    return {
      status: "query",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(reply, transcript),
    };
  }

  if (parsed.intent === "query_stock") {
    const reply = await answerStockQuery(parsed.product_name, catalog.products);
    return {
      status: "query",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(reply, transcript),
    };
  }

  if (parsed.intent === "record_sale") {
    if (!parsed.product_name) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix("Which item did the customer buy?", transcript),
      };
    }

    const productMatch = matchProduct(parsed.product_name, catalog.products);
    if (productMatch.status === "not_found") {
      const known = catalog.products.map((p) => p.name).join(", ");
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(
          `I don't have "${parsed.product_name}" in your stock list. Available items: ${known}.`,
          transcript
        ),
      };
    }
    if (productMatch.status === "ambiguous") {
      const names = productMatch.candidates.map((p) => p.name).join(" or ");
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(`Which item did you mean: ${names}?`, transcript),
      };
    }

    const quantity = parsed.quantity;
    if (!quantity || quantity <= 0) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(
          `How many ${productMatch.product.unit}s of ${productMatch.product.name} were sold?`,
          transcript
        ),
      };
    }

    const amounts = resolveSaleAmounts(parsed);
    if (!amounts.ok) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(amounts.question, transcript),
      };
    }

    // Credit sales require a customer so debt can be tracked
    if (amounts.owed > 0 && !parsed.customer_name) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(
          "Who took the goods on credit? Please include the customer's name.",
          transcript
        ),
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
          transcript: transcript ?? null,
        };
        await setPending(senderId, "awaiting_customer_choice", draftPayload, rawMessage);
        const options = custMatch.candidates
          .map((c, idx) => `${idx + 1}. ${c.name}`)
          .join("\n");
        return {
          status: "awaiting_customer_choice",
          parsed,
          transcript: transcript ?? undefined,
          reply: withTranscriptPrefix(
            `Which customer did you mean?\n${options}\nReply with the name or number (or NO to cancel).`,
            transcript
          ),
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
      transcript: transcript ?? null,
    };

    await setPending(senderId, "awaiting_confirmation", payload, rawMessage);
    return {
      status: "awaiting_confirmation",
      parsed,
      transcript: transcript ?? undefined,
      reply: formatConfirmationMessage(payload),
    };
  }

  if (parsed.intent === "record_payment") {
    const amountPaid = parsed.amount_paid ?? parsed.total_amount;
    if (!amountPaid || amountPaid <= 0) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix("How much did the customer pay?", transcript),
      };
    }

    if (!parsed.customer_name) {
      return {
        status: "clarify",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix("Which customer made this payment?", transcript),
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
        transcript: transcript ?? null,
      };
      await setPending(senderId, "awaiting_customer_choice", draftPayload, rawMessage);
      const options = custMatch.candidates
        .map((c, idx) => `${idx + 1}. ${c.name}`)
        .join("\n");
      return {
        status: "awaiting_customer_choice",
        parsed,
        transcript: transcript ?? undefined,
        reply: withTranscriptPrefix(
          `Which customer made this payment?\n${options}\nReply with the name or number (or NO to cancel).`,
          transcript
        ),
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
      transcript: transcript ?? null,
    };

    await setPending(senderId, "awaiting_confirmation", payload, rawMessage);
    return {
      status: "awaiting_confirmation",
      parsed,
      transcript: transcript ?? undefined,
      reply: formatConfirmationMessage(payload),
    };
  }

  // restock
  if (!parsed.product_name) {
    return {
      status: "clarify",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix("Which item did you restock?", transcript),
    };
  }

  const productMatch = matchProduct(parsed.product_name, catalog.products);
  if (productMatch.status === "not_found") {
    const known = catalog.products.map((p) => p.name).join(", ");
    return {
      status: "clarify",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(
        `I don't have "${parsed.product_name}" in your stock list. Available items: ${known}.`,
        transcript
      ),
    };
  }
  if (productMatch.status === "ambiguous") {
    const names = productMatch.candidates.map((p) => p.name).join(" or ");
    return {
      status: "clarify",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(`Which item did you restock: ${names}?`, transcript),
    };
  }

  if (!parsed.quantity || parsed.quantity <= 0) {
    return {
      status: "clarify",
      parsed,
      transcript: transcript ?? undefined,
      reply: withTranscriptPrefix(
        `How many ${productMatch.product.unit}s of ${productMatch.product.name} did you restock?`,
        transcript
      ),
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
    transcript: transcript ?? null,
  };

  await setPending(senderId, "awaiting_confirmation", payload, rawMessage);
  return {
    status: "awaiting_confirmation",
    parsed,
    transcript: transcript ?? undefined,
    reply: formatConfirmationMessage(payload),
  };
}

/**
 * Shared backend entry point for text messages (Web Chat & Twilio WhatsApp).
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
  if (pending) {
    return handlePendingState(senderId, pending, text, input.transcript);
  }

  const catalog = await loadCatalog();
  const parsed = await parseTraderMessage(text, {
    customers: catalog.customers,
    products: catalog.products,
  });

  return processParsedMessage({
    senderId,
    rawMessage: text,
    parsed,
    catalog,
    transcript: input.transcript,
  });
}

/**
 * Shared backend entry point for voice notes (Web Chat audio & Twilio MediaUrl0).
 * Uses a single Gemini call to transcribe and extract JSON, then runs the exact
 * same confirmation, matching, and save pipeline as text messages.
 */
export async function handleIncomingAudioMessage(input: {
  senderId: string;
  audioBuffer: Buffer;
  mimeType: string;
}): Promise<IncomingMessageResult> {
  const senderId = input.senderId.trim();
  if (!senderId) {
    return {
      status: "clarify",
      reply: "Missing sender ID for voice note.",
    };
  }

  const [pending, catalog] = await Promise.all([
    getPending(senderId),
    loadCatalog(),
  ]);

  const { transcript, parsed } = await parseTraderAudioMessage(
    input.audioBuffer,
    input.mimeType,
    {
      customers: catalog.customers,
      products: catalog.products,
    }
  );

  // Allow confirming or cancelling a pending entry by voice too
  if (pending) {
    return handlePendingState(senderId, pending, transcript, transcript);
  }

  return processParsedMessage({
    senderId,
    rawMessage: `[voice] ${transcript}`,
    parsed,
    catalog,
    transcript,
  });
}
