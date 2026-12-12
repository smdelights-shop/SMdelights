import "server-only";
import crypto from "node:crypto";

/*
 * Razorpay, server side. Keys come from env vars only.
 * DEMO MODE: when RAZORPAY_KEY_ID is empty, checkout simulates a successful payment.
 * Adding real keys switches to live Razorpay checkout — no code changes needed.
 */
const keyId = process.env.RAZORPAY_KEY_ID ?? "";
const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";

export const isDemoMode = !keyId;

/** The public key id — safe to send to the browser (it's needed to open Razorpay Checkout). */
export const razorpayKeyId = keyId;

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
export type RazorpayRefund = { id: string; payment_id: string; amount: number; status: string };

function authHeaders() {
  if (!keyId || !keySecret) throw new Error("Razorpay keys are not configured");
  return {
    Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    "Content-Type": "application/json",
  };
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrder> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt.slice(0, 40),
      notes: params.notes,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Razorpay order creation failed (${res.status}): ${detail.slice(0, 300)}`);
  }
  return res.json();
}

/** Refunds (part of) a captured payment to the customer's original payment method. */
export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise: number;
  notes: Record<string, string>;
}): Promise<RazorpayRefund> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/refund`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ amount: params.amountPaise, speed: "normal", notes: params.notes }),
    cache: "no-store",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
    throw new Error(data.error?.description ?? `Razorpay refund failed (${res.status})`);
  }
  return res.json();
}

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  if (!keySecret) return false;
  const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
