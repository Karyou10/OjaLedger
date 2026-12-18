import { getDashboardData, type DebtorItem, type StockItem } from "@/lib/dashboard";
import { formatNaira, matchCustomer, matchProduct } from "@/lib/ledger";
import type { Customer, Product } from "@/lib/types";

function formatDaysAgo(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function pluralizeUnit(quantity: number, unit: string): string {
  return quantity === 1 ? unit : `${unit}s`;
}

function formatSingleDebtor(
  name: string,
  debtorById: Map<string, DebtorItem>,
  customerId: string
): string {
  const debtor = debtorById.get(customerId);
  if (!debtor || debtor.amountOwed <= 0) {
    return `${name} owes you ${formatNaira(0)} (all paid up).`;
  }
  return `${name} owes you ${formatNaira(debtor.amountOwed)} (last entry: ${formatDaysAgo(debtor.daysSinceLastEntry)}).`;
}

/**
 * Answers `query_debtors` in plain language using live ledger totals.
 */
export async function answerDebtorsQuery(
  customerName: string | null,
  customers: Customer[]
): Promise<string> {
  const dashboard = await getDashboardData();
  const debtorById = new Map(dashboard.debtors.map((d) => [d.id, d]));

  if (customerName) {
    const match = matchCustomer(customerName, customers);

    if (match.status === "matched") {
      return formatSingleDebtor(match.customer.name, debtorById, match.customer.id);
    }

    if (match.status === "ambiguous") {
      const lines = match.candidates.map((c) => {
        const d = debtorById.get(c.id);
        const amount = d ? formatNaira(d.amountOwed) : formatNaira(0);
        const last = d ? ` (${formatDaysAgo(d.daysSinceLastEntry)})` : " (paid up)";
        return `- ${c.name}: ${amount}${last}`;
      });
      return `Multiple customers match "${customerName}":\n${lines.join("\n")}`;
    }

    return `I don't have a customer named "${customerName}" in your ledger.`;
  }

  if (dashboard.debtors.length === 0) {
    return "Good news! Nobody owes you money right now.";
  }

  const count = dashboard.debtors.length;
  const total = formatNaira(dashboard.todaySales.totalOutstandingDebt);
  const lines = dashboard.debtors.map(
    (d) =>
      `- ${d.name}: ${formatNaira(d.amountOwed)} (last entry: ${formatDaysAgo(d.daysSinceLastEntry)})`
  );

  return `${count} ${count === 1 ? "customer owes" : "customers owe"} you a total of ${total}:\n${lines.join("\n")}`;
}

function formatSingleStock(item: StockItem): string {
  const qtyText = `${item.stockQuantity} ${pluralizeUnit(item.stockQuantity, item.unit)}`;
  if (item.isLowStock) {
    return `You have ${qtyText} of ${item.name} remaining (LOW STOCK — alert threshold is ${item.lowStockThreshold} ${pluralizeUnit(item.lowStockThreshold, item.unit)}).`;
  }
  return `You have ${qtyText} of ${item.name} remaining.`;
}

/**
 * Answers `query_stock` in plain language using live product stock quantities.
 */
export async function answerStockQuery(
  productName: string | null,
  products: Product[]
): Promise<string> {
  const dashboard = await getDashboardData();
  const stockById = new Map(dashboard.stock.map((s) => [s.id, s]));

  if (productName) {
    const match = matchProduct(productName, products);

    if (match.status === "matched") {
      const item = stockById.get(match.product.id);
      if (item) {
        return formatSingleStock(item);
      }
    }

    if (match.status === "ambiguous") {
      const lines = match.candidates
        .map((p) => stockById.get(p.id))
        .filter((s): s is StockItem => Boolean(s))
        .map(
          (s) =>
            `- ${s.name}: ${s.stockQuantity} ${pluralizeUnit(s.stockQuantity, s.unit)}${s.isLowStock ? " [LOW STOCK]" : ""}`
        );
      return `Multiple items match "${productName}":\n${lines.join("\n")}`;
    }

    const available = dashboard.stock.map((s) => s.name).join(", ");
    return `I don't have "${productName}" in your stock list. Available items: ${available}.`;
  }

  if (dashboard.stock.length === 0) {
    return "You have no products recorded in your stock list yet.";
  }

  const lines = dashboard.stock.map(
    (s) =>
      `- ${s.name}: ${s.stockQuantity} ${pluralizeUnit(s.stockQuantity, s.unit)}${s.isLowStock ? " [LOW STOCK]" : ""}`
  );
  const lowCount = dashboard.todaySales.lowStockCount;
  const footer =
    lowCount > 0
      ? `\n\n${lowCount} ${lowCount === 1 ? "item is" : "items are"} low on stock.`
      : "\n\nAll items are above low-stock levels.";

  return `Current stock levels:\n${lines.join("\n")}${footer}`;
}
