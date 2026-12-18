export type EntryType = "sale" | "payment" | "restock";

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  unit: string;
  stock_quantity: number;
  low_stock_threshold: number;
}

export interface LedgerEntry {
  id: string;
  type: EntryType;
  customer_id: string | null;
  product_id: string | null;
  quantity: number | null;
  amount: number; // Whole naira integer
  created_at: string;
  raw_message: string | null;
}

export type ParsedIntent =
  | "record_sale"
  | "record_payment"
  | "restock"
  | "query_debtors"
  | "query_stock"
  | "unclear";

export interface ParsedMessage {
  intent: ParsedIntent;
  customer_name: string | null;
  product_name: string | null;
  quantity: number | null;
  total_amount: number | null;
  amount_paid: number | null;
  amount_owed: number | null;
  follow_up_question: string | null;
}

export type PendingState = "awaiting_confirmation" | "awaiting_customer_choice";

export interface PendingActionPayload {
  intent: "record_sale" | "record_payment" | "restock";
  customer_id: string | null;
  customer_name: string | null;
  is_new_customer: boolean;
  candidate_customers?: Array<{ id: string; name: string }>;
  product_id: string | null;
  product_name: string | null;
  product_unit: string | null;
  quantity: number | null;
  total_amount: number;
  amount_paid: number;
  amount_owed: number;
  transcript?: string | null;
}

export interface PendingConfirmationRow {
  sender_id: string;
  state: PendingState;
  payload: PendingActionPayload;
  raw_message: string;
  created_at: string;
}
