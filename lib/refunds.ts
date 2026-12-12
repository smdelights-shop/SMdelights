/*
 * Refund arithmetic, shared by the admin page, the refund action and the customer's order page.
 * Failed refunds never count; pending ones do, so the same money can't be refunded twice.
 */
export type RefundStatus = "pending" | "processed" | "failed";
export type RefundMethod = "razorpay" | "manual";

export type Refund = {
  id: string;
  amount_paise: number;
  method: RefundMethod;
  status: RefundStatus;
  razorpay_refund_id: string | null;
  reason: string | null;
  created_at: string;
};

export function refundedPaise(refunds: Pick<Refund, "amount_paise" | "status">[]) {
  return refunds.filter((r) => r.status !== "failed").reduce((sum, r) => sum + r.amount_paise, 0);
}

/** What can still be refunded: nothing until the order is paid, then the total less earlier refunds. */
export function refundablePaise(order: { paid_at: string | null; total_paise: number }, refunds: Pick<Refund, "amount_paise" | "status">[]) {
  if (!order.paid_at) return 0;
  return Math.max(0, order.total_paise - refundedPaise(refunds));
}

/** Razorpay's refund status ("pending" / "processed" / "failed") as ours; anything else is still pending. */
export function refundStatusFromRazorpay(status: string | undefined): RefundStatus {
  return status === "processed" || status === "failed" ? status : "pending";
}
