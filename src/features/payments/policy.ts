export const checkoutTerms = "sandbox-2026-12-09";

export function isStripeTestKey(key: string | undefined) {
  return /^(sk|rk)_test_[A-Za-z0-9]{12,}$/.test(key ?? "");
}

export function isTestSession(id: string) {
  return /^cs_test_[A-Za-z0-9_]+$/.test(id);
}

export function allowedCurrencies(value: string | undefined) {
  return new Set((value ?? "GBP").split(",").map((entry) => entry.trim().toUpperCase())
    .filter((currency) => /^[A-Z]{3}$/.test(currency)));
}

export function discountCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) ? code : null;
}

export function stripeReceiptUrl(value: string | null | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.origin === "https://pay.stripe.com" && url.pathname.startsWith("/receipts/") && !url.username && !url.password
      ? url.href : null;
  } catch { return null; }
}

export function whatsappLink(number: string | undefined, name: string, programme: string, reference: string) {
  const digits = number?.replace(/^\+/, "");
  if (!digits || !/^[1-9][0-9]{7,14}$/.test(digits)) return null;
  const message = `Hello SavvySphere Academy, I have successfully completed my programme payment.\n\nName: ${name}\nProgramme: ${programme}\nPayment Reference: ${reference}\n\nPlease advise me on the next steps.`;
  return `https://wa.me/${digits}?${new URLSearchParams({ text: message })}`;
}

export function checkoutState(sessionStatus: string | null, intentStatus: string | undefined,
  paymentStatus: string, refunded: number, total: number, dispute: string | null, previouslyFailed: boolean) {
  if (dispute === "lost") return "dispute_lost";
  if (dispute && !["won", "warning_closed"].includes(dispute)) return "disputed";
  if (intentStatus === "succeeded" && paymentStatus === "paid") {
    if (refunded === total && total > 0) return "refunded";
    return refunded > 0 ? "partially_refunded" : "paid";
  }
  if (intentStatus === "processing" || intentStatus === "requires_capture") return "processing";
  if (sessionStatus === "expired" || intentStatus === "canceled") return "expired";
  if (intentStatus === "requires_payment_method" && previouslyFailed) return "failed";
  if (sessionStatus === "complete") return "processing";
  return "open";
}
