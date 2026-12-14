import { formatDateTime } from "@/lib/format";
import { addressLine, itemsSummary } from "@/lib/notify/messages";
import { FULFILMENT_LABEL, ORDER_STATUS_LABEL, type Order, type OrderItem } from "@/lib/types";

export type CsvOrder = Order & { order_items: OrderItem[] };

const PAYMENT_LABEL: Record<Order["payment_method"], string> = {
  razorpay: "Online (Razorpay)",
  pay_at_pickup: "Pay at pickup",
  whatsapp: "WhatsApp",
  demo: "Demo",
};

/** Quotes a cell, and stops Excel/Sheets reading a customer's text as a formula. */
function cell(value: string | number | null | undefined) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s]+$/.test(s)) s = `'${s}`; // phone numbers stay as they are
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);

/** One row per order, for the owner's accounts. Starts with a BOM so Excel reads ₹ and Tamil names correctly. */
export function ordersCsv(orders: CsvOrder[]) {
  const header = [
    "Order", "Placed", "Status", "Customer", "Phone", "Email", "Fulfilment", "Delivery / pickup date",
    "Address", "Items", "Subtotal (₹)", "Delivery (₹)", "Total (₹)", "Payment", "Paid at", "Customer note",
  ];
  const rows = orders.map((o) => [
    o.order_number,
    formatDateTime(o.created_at),
    ORDER_STATUS_LABEL[o.status],
    o.customer_name,
    o.customer_phone,
    o.customer_email,
    FULFILMENT_LABEL[o.fulfilment],
    o.delivery_date,
    o.fulfilment === "pickup" ? "" : addressLine(o),
    itemsSummary(o.order_items, true),
    rupees(o.subtotal_paise),
    rupees(o.delivery_fee_paise),
    rupees(o.total_paise),
    PAYMENT_LABEL[o.payment_method],
    o.paid_at ? formatDateTime(o.paid_at) : "",
    o.customer_note,
  ]);
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
