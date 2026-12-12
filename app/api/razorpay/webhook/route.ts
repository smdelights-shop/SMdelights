import { NextResponse } from "next/server";
import { markOrderPaid } from "@/lib/orders";
import { formatPrice } from "@/lib/format";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { refundStatusFromRazorpay } from "@/lib/refunds";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Razorpay webhook (Dashboard -> Webhooks -> URL: https://<site>/api/razorpay/webhook,
 * events: payment.captured, order.paid, payment.failed, refund.created, refund.processed, refund.failed).
 * A safety net: if the customer closes the tab before the browser calls /verify,
 * the order is still marked paid here. Refunds update their status here, and refunds made
 * in the Razorpay dashboard are recorded on the order. Safe to receive the same event many times.
 */
type PaymentEntity = { id: string; order_id: string; amount: number; method?: string; status: string };
type RefundEntity = { id: string; payment_id: string; amount: number; status: string; notes?: Record<string, string> | unknown[] };

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: { event: string; payload?: { payment?: { entity?: PaymentEntity }; refund?: { entity?: RefundEntity } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id) return NextResponse.json({ ok: true, ignored: true });

  const db = createAdminClient();
  const { data: order } = await db
    .from("orders")
    .select("id, total_paise")
    .eq("razorpay_order_id", payment.order_id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: true, ignored: "unknown order" });

  const refund = event.payload?.refund?.entity;
  if (event.event.startsWith("refund.") && refund?.id) {
    await recordRefund(db, order.id, refund);
    return NextResponse.json({ ok: true });
  }

  if (event.event === "payment.captured" || event.event === "order.paid") {
    if (payment.amount !== order.total_paise) {
      console.error(`Webhook amount mismatch for order ${order.id}: ${payment.amount} vs ${order.total_paise}`);
      await db.from("orders").update({ admin_note: "⚠ Payment amount did not match order total — check Razorpay." }).eq("id", order.id);
      return NextResponse.json({ ok: true, flagged: true });
    }
    await markOrderPaid({
      orderId: order.id,
      amountPaise: payment.amount,
      source: "webhook",
      razorpayOrderId: payment.order_id,
      razorpayPaymentId: payment.id,
      method: payment.method,
      raw: event,
    });
  } else if (event.event === "payment.failed") {
    await db.from("payments").upsert(
      {
        order_id: order.id,
        razorpay_payment_id: payment.id,
        razorpay_order_id: payment.order_id,
        amount_paise: payment.amount,
        status: "failed",
        method: payment.method ?? null,
        source: "webhook",
        raw: event,
      },
      { onConflict: "razorpay_payment_id", ignoreDuplicates: true },
    );
  }

  return NextResponse.json({ ok: true });
}

/** Updates a refund made from admin, or records one made in the Razorpay dashboard. Never moves "processed" back. */
async function recordRefund(db: ReturnType<typeof createAdminClient>, orderId: string, refund: RefundEntity) {
  const status = refundStatusFromRazorpay(refund.status);
  const { data: existing } = await db.from("refunds").select("id, status").eq("razorpay_refund_id", refund.id).maybeSingle();
  if (existing) {
    if (existing.status !== "processed" && existing.status !== status) await db.from("refunds").update({ status }).eq("id", existing.id);
    return;
  }
  // Refunds sent from admin are saved by the admin action itself.
  if (!Array.isArray(refund.notes) && refund.notes?.source === "admin") return;
  const { error } = await db.from("refunds").insert({
    order_id: orderId,
    amount_paise: refund.amount,
    method: "razorpay",
    status,
    razorpay_refund_id: refund.id,
    razorpay_payment_id: refund.payment_id,
    reason: "Made in the Razorpay dashboard",
  });
  // 23505: the admin refund action saved it at the same moment.
  if (error && error.code !== "23505") {
    console.error(`webhook: refund ${refund.id} not saved`, error.message);
    return;
  }
  if (!error) {
    const { data: order } = await db.from("orders").select("status").eq("id", orderId).single();
    if (order) {
      await db.from("order_status_history").insert({
        order_id: orderId,
        status: order.status,
        note: `Refunded ${formatPrice(refund.amount)} in the Razorpay dashboard`,
      });
    }
  }
}
