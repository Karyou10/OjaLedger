import { getSupabaseClient } from "@/lib/supabase";
import type { Customer, LedgerEntry, Product } from "@/lib/types";

export interface DebtorItem {
  id: string;
  name: string;
  phone: string | null;
  amountOwed: number;
  daysSinceLastEntry: number;
  lastEntryAt: string | null;
  reminderUrl: string | null;
}

export interface StockItem {
  id: string;
  name: string;
  unit: string;
  stockQuantity: number;
  lowStockThreshold: number;
  isLowStock: boolean;
}

export interface TodaySalesSummary {
  totalSales: number;
  totalCollected: number;
  salesCount: number;
  totalOutstandingDebt: number;
  debtorCount: number;
  lowStockCount: number;
}

export interface DashboardData {
  generatedAt: string;
  todaySales: TodaySalesSummary;
  debtors: DebtorItem[];
  stock: StockItem[];
}

const LAGOS_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getLagosDateKey(date: Date): string {
  return LAGOS_DATE_FORMATTER.format(date);
}

export function buildWhatsAppReminderUrl(
  customerName: string,
  phone: string | null,
  amountOwed: number
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;

  const formattedAmount = Math.round(amountOwed).toLocaleString("en-NG");
  const message = `Good day ${customerName}, this is a polite reminder regarding your remaining balance of ₦${formattedAmount} at our shop. Thank you for your patronage!`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Loads ledger data from Supabase and calculates debtors, stock flags, and today's sales.
 * Debts are always computed dynamically from entries (SUM(sales) - SUM(payments)).
 */
export async function getDashboardData(): Promise<DashboardData> {
  const supabase = getSupabaseClient();

  const [customersRes, productsRes, entriesRes] = await Promise.all([
    supabase.from("customers").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
    supabase
      .from("entries")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  if (customersRes.error) {
    throw new Error(`Failed loading customers: ${customersRes.error.message}`);
  }
  if (productsRes.error) {
    throw new Error(`Failed loading products: ${productsRes.error.message}`);
  }
  if (entriesRes.error) {
    throw new Error(`Failed loading entries: ${entriesRes.error.message}`);
  }

  const customers = (customersRes.data ?? []) as Customer[];
  const products = (productsRes.data ?? []) as Product[];
  const entries = (entriesRes.data ?? []) as LedgerEntry[];

  const now = new Date();
  const todayKey = getLagosDateKey(now);

  let totalSalesToday = 0;
  let totalCollectedToday = 0;
  let salesCountToday = 0;

  const customerStats = new Map<
    string,
    { sales: number; payments: number; lastEntryMs: number | null; lastEntryAt: string | null }
  >();

  for (const entry of entries) {
    const entryDate = new Date(entry.created_at);
    const entryKey = getLagosDateKey(entryDate);

    if (entryKey === todayKey) {
      if (entry.type === "sale") {
        totalSalesToday += entry.amount;
        salesCountToday += 1;
      } else if (entry.type === "payment") {
        totalCollectedToday += entry.amount;
      }
    }

    if (entry.customer_id && (entry.type === "sale" || entry.type === "payment")) {
      const current = customerStats.get(entry.customer_id) ?? {
        sales: 0,
        payments: 0,
        lastEntryMs: null,
        lastEntryAt: null,
      };

      if (entry.type === "sale") current.sales += entry.amount;
      if (entry.type === "payment") current.payments += entry.amount;

      const entryMs = entryDate.getTime();
      if (current.lastEntryMs === null || entryMs > current.lastEntryMs) {
        current.lastEntryMs = entryMs;
        current.lastEntryAt = entry.created_at;
      }

      customerStats.set(entry.customer_id, current);
    }
  }

  const debtors: DebtorItem[] = [];
  for (const customer of customers) {
    const stats = customerStats.get(customer.id);
    if (!stats) continue;

    const amountOwed = stats.sales - stats.payments;
    if (amountOwed <= 0) continue;

    const daysSinceLastEntry =
      stats.lastEntryMs !== null
        ? Math.max(0, Math.floor((now.getTime() - stats.lastEntryMs) / 86_400_000))
        : 0;

    debtors.push({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      amountOwed,
      daysSinceLastEntry,
      lastEntryAt: stats.lastEntryAt,
      reminderUrl: buildWhatsAppReminderUrl(customer.name, customer.phone, amountOwed),
    });
  }

  debtors.sort((a, b) => b.amountOwed - a.amountOwed);

  const stock: StockItem[] = products
    .map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      stockQuantity: p.stock_quantity,
      lowStockThreshold: p.low_stock_threshold,
      isLowStock: p.stock_quantity <= p.low_stock_threshold,
    }))
    .sort((a, b) => {
      if (a.isLowStock !== b.isLowStock) return a.isLowStock ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  const totalOutstandingDebt = debtors.reduce((sum, d) => sum + d.amountOwed, 0);
  const lowStockCount = stock.filter((s) => s.isLowStock).length;

  return {
    generatedAt: now.toISOString(),
    todaySales: {
      totalSales: totalSalesToday,
      totalCollected: totalCollectedToday,
      salesCount: salesCountToday,
      totalOutstandingDebt,
      debtorCount: debtors.length,
      lowStockCount,
    },
    debtors,
    stock,
  };
}
