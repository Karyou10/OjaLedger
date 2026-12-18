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
