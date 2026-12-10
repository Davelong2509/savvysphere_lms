import { afterEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { allowedCurrencies, checkoutState, discountCode, isStripeTestKey, isTestSession, stripeReceiptUrl, whatsappLink } from "@/features/payments/policy";
import { checkoutServiceIssue, paymentConfigurationChecks } from "@/features/payments/stripe";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("Stripe sandbox policy", () => {
  it("requires test keys and test session identifiers", () => {
    expect(isStripeTestKey("sk_test_" + "a".repeat(24))).toBe(true);
    expect(isStripeTestKey("rk_test_" + "a".repeat(24))).toBe(true);
    expect(isStripeTestKey("sk_live_" + "a".repeat(24))).toBe(false);
    expect(isStripeTestKey(undefined)).toBe(false);
    expect(isTestSession("cs_test_local123")).toBe(true);
    expect(isTestSession("cs_live_local123")).toBe(false);
  });

  it("uses GBP as default and normalises configured currencies and codes", () => {
    expect([...allowedCurrencies(undefined)]).toEqual(["GBP"]);
    expect([...allowedCurrencies("GBP, eur,GBP,invalid,usd")]).toEqual(["GBP", "EUR", "USD"]);
    expect(discountCode(" academy-25 ")).toBe("ACADEMY-25");
    expect(discountCode("a")).toBeNull();
  });

  it("reports only sandbox setup states and detects mismatched test projects", () => {
    for (const [key, value] of Object.entries({
      LMS_PREVIEW_MODE: "false", STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_" + "a".repeat(24),
      STRIPE_WEBHOOK_SECRET: "whsec_fixture", SUPABASE_SECRET_KEY: "server-only-fixture",
      NEXT_PUBLIC_SUPABASE_URL: "https://academy-test.supabase.co", STRIPE_TEST_SUPABASE_URL: "https://academy-test.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-fixture", APP_URL: "https://academy-preview.example",
    })) vi.stubEnv(key, value);
    expect(paymentConfigurationChecks().every((item) => item.ready)).toBe(true);
    vi.stubEnv("STRIPE_TEST_SUPABASE_URL", "https://other-test.supabase.co");
    expect(paymentConfigurationChecks().find((item) => item.key === "database")?.ready).toBe(false);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_" + "a".repeat(24));
    expect(paymentConfigurationChecks().find((item) => item.key === "stripe-key")?.ready).toBe(false);
  });

  it("classifies checkout service failures without exposing provider error text", () => {
    expect(checkoutServiceIssue(null)).toBe("connected");
    expect(checkoutServiceIssue({ code: "PGRST301", status: 401 })).toBe("key_rejected");
    expect(checkoutServiceIssue({ code: "PGRST202", status: 404 })).toBe("migration_needed");
    expect(checkoutServiceIssue({ code: "42501", status: 403 })).toBe("permission_denied");
    expect(checkoutServiceIssue({ code: "XX000", status: 500 })).toBe("unavailable");
  });

  it("distinguishes pending, failed, cancelled, paid, refunded and disputed snapshots", () => {
    expect(checkoutState("open", undefined, "unpaid", 0, 2500, null, false)).toBe("open");
    expect(checkoutState("complete", "processing", "unpaid", 0, 2500, null, false)).toBe("processing");
    expect(checkoutState("complete", "succeeded", "unpaid", 0, 2500, null, false)).toBe("processing");
    expect(checkoutState("open", "requires_payment_method", "unpaid", 0, 2500, null, true)).toBe("failed");
    expect(checkoutState("expired", "canceled", "unpaid", 0, 2500, null, false)).toBe("expired");
    expect(checkoutState("complete", "succeeded", "paid", 0, 2500, null, false)).toBe("paid");
    expect(checkoutState("complete", "succeeded", "paid", 750, 2500, null, false)).toBe("partially_refunded");
    expect(checkoutState("complete", "succeeded", "paid", 2500, 2500, null, false)).toBe("refunded");
    expect(checkoutState("complete", "succeeded", "paid", 0, 2500, "needs_response", false)).toBe("disputed");
    expect(checkoutState("complete", "succeeded", "paid", 0, 2500, "lost", false)).toBe("dispute_lost");
    expect(checkoutState("complete", "succeeded", "paid", 0, 2500, "won", false)).toBe("paid");
  });

  it("only accepts Stripe receipt links and only pre-fills the required WhatsApp fields", () => {
    expect(stripeReceiptUrl("https://pay.stripe.com/receipts/payment/example")).toBeTruthy();
    expect(stripeReceiptUrl("https://pay.stripe.com.example.com/receipts/payment/example")).toBeNull();
    expect(stripeReceiptUrl("https://example.net@pay.stripe.com/receipts/example")).toBeNull();
    expect(whatsappLink("https://example.com", "A", "B", "C")).toBeNull();
    const link = new URL(whatsappLink("+447700900123", "Test Name", "Data & Quality", "reference-id")!);
    expect(link.origin).toBe("https://wa.me");
    expect(link.pathname).toBe("/447700900123");
    expect(link.searchParams.get("text")).toBe("Hello SavvySphere Academy, I have successfully completed my programme payment.\n\nName: Test Name\nProgramme: Data & Quality\nPayment Reference: reference-id\n\nPlease advise me on the next steps.");
  });

  it("uses Stripe's real signature verifier and rejects signed live events before provider access", async () => {
    const example = "unitFixtureNotAProviderCredential";
    const secret = "whsec_" + example;
    for (const [key, value] of Object.entries({
      LMS_PREVIEW_MODE: "false", STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_" + example,
      STRIPE_WEBHOOK_SECRET: secret, SUPABASE_SECRET_KEY: example, NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
      STRIPE_TEST_SUPABASE_URL: "http://localhost:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: example, APP_URL: "http://localhost:3000",
    })) vi.stubEnv(key, value);
    const { POST } = await import("@/app/api/payments/stripe-webhook/route");
    const stripe = new Stripe("sk_test_" + example);
    const payload = (livemode: boolean) => JSON.stringify({ id: "evt_fixture", type: "unhandled.fixture", livemode, data: { object: {} } });
    const post = (body: string, signature: string) => POST(new Request("http://localhost/api/payments/stripe-webhook", {
      method: "POST", body, headers: { "stripe-signature": signature },
    }));
    const test = payload(false);
    const live = payload(true);
    const sign = (body: string, timestamp?: number) => stripe.webhooks.generateTestHeaderString({ payload: body, secret, timestamp });
    expect((await post(test, sign(test))).status).toBe(204);
    expect((await post(test + " ", sign(test))).status).toBe(400);
    expect((await post(test, sign(test, Math.floor(Date.now() / 1000) - 3600))).status).toBe(400);
    expect((await post(live, sign(live))).status).toBe(400);
    vi.stubEnv("STRIPE_TEST_SUPABASE_URL", "https://different-project.example.org");
    expect((await post(test, sign(test))).status).toBe(503);
    vi.stubEnv("STRIPE_TEST_SUPABASE_URL", "http://localhost:54321");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_" + example);
    expect((await post(test, sign(test))).status).toBe(503);
  });
});
