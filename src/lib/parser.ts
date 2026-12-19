import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { Customer, ParsedIntent, ParsedMessage, Product } from "@/lib/types";

const ALLOWED_INTENTS: readonly ParsedIntent[] = [
  "record_sale",
  "record_payment",
  "restock",
  "query_debtors",
  "query_stock",
  "unclear",
];

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

const BASE_MESSAGE_PROPERTIES: Record<string, Schema> = {
  intent: {
    type: Type.STRING,
    enum: [...ALLOWED_INTENTS],
    description: "The bookkeeping intent of the trader's message.",
  },
  customer_name: {
    type: Type.STRING,
    nullable: true,
    description:
      "Customer name as mentioned by the trader. If ambiguous between multiple known customers (e.g. 'Mama T' when both Mama Tunde and Mama Tope exist), return the short name as written instead of guessing.",
  },
  product_name: {
    type: Type.STRING,
    nullable: true,
    description:
      "Product name mapped to a known product if clearly matching (e.g. 'iresi' -> 'Rice', 'ewa' -> 'Beans', 'ororo' -> 'Groundnut Oil', 'indomie' -> 'Noodles'), otherwise the product name written.",
  },
  quantity: {
    type: Type.INTEGER,
    nullable: true,
    description: "Whole integer quantity of items (e.g. bags, kegs, cartons). Null if not stated.",
  },
  total_amount: {
    type: Type.INTEGER,
    nullable: true,
    description:
      "Full sale or restock value in whole naira integers (e.g. 65000). Null if not explicitly stated.",
  },
  amount_paid: {
    type: Type.INTEGER,
    nullable: true,
    description:
      "Amount paid now in whole naira integers (e.g. 40000). Use 0 if explicitly on full credit / paid nothing. Null if not stated.",
  },
  amount_owed: {
    type: Type.INTEGER,
    nullable: true,
    description:
      "Remaining balance owed in whole naira integers (e.g. 25000). Use 0 if explicitly paid in full. Null if not stated.",
  },
  follow_up_question: {
    type: Type.STRING,
    nullable: true,
    description:
      "One short plain-language follow-up question ONLY when intent is 'unclear'. Null otherwise.",
  },
};

const BASE_REQUIRED_FIELDS = [
  "intent",
  "customer_name",
  "product_name",
  "quantity",
  "total_amount",
  "amount_paid",
  "amount_owed",
  "follow_up_question",
];

const PARSED_MESSAGE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: BASE_MESSAGE_PROPERTIES,
  required: BASE_REQUIRED_FIELDS,
};

const PARSED_AUDIO_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description:
        "Exact plain-text transcription of what the trader spoke in the audio (in the original language—English, Yoruba, Pidgin, or mixed).",
    },
    ...BASE_MESSAGE_PROPERTIES,
  },
  required: ["transcript", ...BASE_REQUIRED_FIELDS],
};

function sanitizeNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function sanitizeNullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeProductName(value: unknown): string | null {
  const cleaned = sanitizeNullableString(value);
  if (!cleaned) return null;
  // Strip accidental parenthetical unit suffixes like "Garri (bag)" -> "Garri"
  const withoutUnit = cleaned.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return withoutUnit.length > 0 ? withoutUnit : null;
}

export function validateParsedMessage(raw: unknown): ParsedMessage {
  if (!raw || typeof raw !== "object") {
    return {
      intent: "unclear",
      customer_name: null,
      product_name: null,
      quantity: null,
      total_amount: null,
      amount_paid: null,
      amount_owed: null,
      follow_up_question:
        "I could not read that message clearly. Please repeat the sale, payment, or question.",
    };
  }

  const obj = raw as Record<string, unknown>;
  const intent = ALLOWED_INTENTS.includes(obj.intent as ParsedIntent)
    ? (obj.intent as ParsedIntent)
    : "unclear";

  return {
    intent,
    customer_name: sanitizeNullableString(obj.customer_name),
    product_name: sanitizeProductName(obj.product_name),
    quantity: sanitizeNullableInt(obj.quantity),
    total_amount: sanitizeNullableInt(obj.total_amount),
    amount_paid: sanitizeNullableInt(obj.amount_paid),
    amount_owed: sanitizeNullableInt(obj.amount_owed),
    follow_up_question: sanitizeNullableString(obj.follow_up_question),
  };
}

export interface ParseContext {
  customers: Pick<Customer, "name">[];
  products: Pick<Product, "name" | "unit">[];
}

function buildSystemPrompt(context: ParseContext): string {
  const customerList =
    context.customers.length > 0
      ? context.customers.map((c) => c.name).join(", ")
      : "(none yet)";
  const productList =
    context.products.length > 0
      ? context.products.map((p) => p.name).join(", ")
      : "(none yet)";

  return `You are the message parser for OjaLedger, a bookkeeping assistant for a market trader in Ilorin, Nigeria.
Convert the trader's message (English, Yoruba, Nigerian Pidgin, or mixed) into strict JSON matching the schema.

Known customers: ${customerList}
Known products: ${productList}

Intent rules:
- record_sale: a customer took or bought goods (cash, part payment, or credit).
- record_payment: a customer paid money toward existing debt (no new goods taken).
- restock: the trader bought, brought, or added new stock to the shop.
- query_debtors: the trader asks who owes money, list of debtors, or how much someone owes.
- query_stock: the trader asks how many items/bags remain or current stock levels.
- unclear: greetings, unrelated chatter, or a transaction missing critical info (such as a sale with no price/amount at all, a payment with no amount or no customer, or a restock with no item or quantity).

Number and currency rules (always return whole naira integers):
- "40k" -> 40000, "2.5k" -> 2500, "40,000" -> 40000, "forty thousand" -> 40000, "N40000" or "₦40,000" -> 40000, "1.2m" -> 1200000.
- Pidgin: "ten five" -> 10500, "drop 20k" / "bring 20k" / "pay 20k" -> amount_paid: 20000; "remain 15k" / "balance 15k" -> amount_owed: 15000; "collect on credit" / "no pay" / "go pay later" -> amount_paid: 0.
- Yoruba numbers & words:
  - Quantities: kan=1, meji=2, meta=3, merin=4, marun=5, mefa=6, meje=7, mejo=8, mesan=9, mewa=10.
  - Amounts: egberun=1000, egberun marun=5000, egberun mewa=10000, egberun meedogun=15000, egberun ogun / oke kan=20000, egberun ogbon=30000, egberun ogoji=40000, egberun aadota=50000, egberun ogorun=100000.
  - Verbs: gba/ra=took/bought, san/sanwo=paid, ku/gbese/je gbese=owes/remaining, ko wole/ra sile=restocked.
  - Items: iresi=Rice, gari=Garri, ewa=Beans, ororo/epo=Groundnut Oil, indomie=Noodles.

Strict accuracy rules:
- NEVER invent missing numbers, items, or customer names. Return null when not stated.
- Return ONLY the bare product name in product_name (e.g. "Garri", "Noodles", "Rice")—never include units like "(bag)" or "(carton)".
- If a message mentions a partial name like "Mama T" that could match MORE THAN ONE known customer (e.g. Mama Tunde AND Mama Tope), return "Mama T" as customer_name—do NOT pick one yourself.
- If a sale states paid and owed (e.g. "paid 40k, owes 25k"), set amount_paid=40000, amount_owed=25000, and total_amount=65000 (or null so backend sums it).
- If a sale states full price and cash/paid in full (e.g. "bought 1 bag of beans for 75k"), set total_amount=75000, amount_paid=75000, amount_owed=0.
- If a sale says "on credit" for 30k (no money paid), set total_amount=30000, amount_paid=0, amount_owed=30000.
- If intent is unclear, set follow_up_question to ONE short, clear question asking only for what is missing.`;
}

function isTransientUnavailableError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes("503") ||
    message.includes("UNAVAILABLE") ||
    message.includes("high demand")
  );
}

function getGeminiClient(): { ai: GoogleGenAI; model: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in .env.local.");
  }
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  return { ai: new GoogleGenAI({ apiKey }), model };
}

const RETRY_DELAYS_MS = [1500, 3000, 5000];

async function generateWithRetry(
  ai: GoogleGenAI,
  request: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await ai.models.generateContent(request);
    } catch (err) {
      lastError = err;
      if (!isTransientUnavailableError(err) || attempt === RETRY_DELAYS_MS.length) {
        throw err;
      }
      const delayMs = RETRY_DELAYS_MS[attempt];
      console.warn(
        `[parser] Transient Gemini 503 (attempt ${attempt + 1}/${RETRY_DELAYS_MS.length}); retrying after ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export async function parseTraderMessage(
  text: string,
  context: ParseContext
): Promise<ParsedMessage> {
  const { ai, model } = getGeminiClient();

  const response = await generateWithRetry(ai, {
    model,
    contents: text,
    config: {
      systemInstruction: buildSystemPrompt(context),
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: PARSED_MESSAGE_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("AI parser returned an empty response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    console.error("[parser] Failed to parse model JSON:", rawText);
    throw new Error("AI parser returned invalid JSON.");
  }

  return validateParsedMessage(parsedJson);
}

/**
 * Strips codec parameters (e.g. "audio/ogg; codecs=opus" -> "audio/ogg")
 * because Gemini inlineData expects clean MIME types.
 */
export function normalizeAudioMimeType(rawMimeType: string): string {
  const base = rawMimeType.split(";")[0]?.trim().toLowerCase() || "";
  if (base === "audio/x-wav" || base === "audio/wave") return "audio/wav";
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  return base;
}

export interface ParsedAudioResult {
  transcript: string;
  parsed: ParsedMessage;
}

/**
 * Single-call Gemini multimodal parser: transcribes spoken audio (English, Yoruba,
 * Pidgin, or mixed) AND extracts strict bookkeeping JSON in one model request.
 */
export async function parseTraderAudioMessage(
  audioBuffer: Buffer,
  rawMimeType: string,
  context: ParseContext
): Promise<ParsedAudioResult> {
  if (!audioBuffer || audioBuffer.byteLength === 0) {
    throw new Error("Audio file is empty.");
  }
  if (audioBuffer.byteLength > MAX_AUDIO_BYTES) {
    throw new Error("Audio file is too large (max 10 MB).");
  }

  const mimeType = normalizeAudioMimeType(rawMimeType);
  if (!mimeType.startsWith("audio/")) {
    throw new Error(`Unsupported audio content type: ${rawMimeType || "unknown"}`);
  }

  const { ai, model } = getGeminiClient();

  const response = await generateWithRetry(ai, {
    model,
    contents: [
      {
        inlineData: {
          data: audioBuffer.toString("base64"),
          mimeType,
        },
      },
      {
        text: "Listen carefully to this voice note from a market trader in Ilorin, Nigeria (English, Yoruba, Nigerian Pidgin, or mixed). Put the exact words spoken in `transcript`, and extract the structured bookkeeping fields into JSON. Never invent missing amounts or names.",
      },
    ],
    config: {
      systemInstruction: buildSystemPrompt(context),
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: PARSED_AUDIO_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("AI audio parser returned an empty response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    console.error("[parser] Failed to parse audio model JSON:", rawText);
    throw new Error("AI audio parser returned invalid JSON.");
  }

  const obj =
    parsedJson && typeof parsedJson === "object"
      ? (parsedJson as Record<string, unknown>)
      : {};
  const transcript = sanitizeNullableString(obj.transcript) ?? "(inaudible)";
  const parsed = validateParsedMessage(parsedJson);

  return { transcript, parsed };
}
