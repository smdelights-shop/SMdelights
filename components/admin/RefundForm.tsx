"use client";

import { useActionState, useState } from "react";
import { refundOrder, type AdminState } from "@/app/admin/actions";
import { Button } from "@/components/ui/Button";
import { formatPrice } from "@/lib/format";

/** Full or partial refund. Online orders are refunded through Razorpay; others are paid back by hand and recorded. */
export function RefundForm({ id, refundablePaise, online }: { id: string; refundablePaise: number; online: boolean }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(refundOrder, null);
  const [amount, setAmount] = useState(String(refundablePaise / 100));
  const max = refundablePaise / 100;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        const what = online ? `Refund ₹${amount} to the customer through Razorpay?` : `Record that you paid ₹${amount} back to the customer?`;
        if (!window.confirm(`${what} This can't be undone.`)) e.preventDefault();
      }}
      className="mt-3 space-y-3 border-t border-line pt-3"
    >
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-muted">
        {online
          ? "Goes back to the customer's UPI, card or bank through Razorpay. Their bank usually shows it in 5–7 working days."
          : "Pay the customer back by UPI or cash first, then record it here."}
      </p>
      <div>
        <label htmlFor="refund-amount" className="label">Amount (₹) — up to {formatPrice(refundablePaise)}</label>
        <input
          id="refund-amount"
          name="amount"
          className="field"
          inputMode="decimal"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-describedby="refund-amount-hint"
        />
        <p id="refund-amount-hint" className="mt-1 text-xs text-muted">Lower it for a partial refund, e.g. one damaged item.</p>
      </div>
      <div>
        <label htmlFor="refund-reason" className="label">Reason (optional)</label>
        <input id="refund-reason" name="reason" className="field" maxLength={300} placeholder="e.g. Cancelled by customer, damaged in transit" />
      </div>
      {Number(amount) === max && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="cancel" defaultChecked className="size-4 accent-chocolate" />
          Also mark the order as cancelled
        </label>
      )}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Refunding…" : online ? "Refund through Razorpay" : "Record refund"}
      </Button>
      {state?.ok && <p className="text-sm text-success" role="status">{state.ok}</p>}
      {state?.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
    </form>
  );
}
