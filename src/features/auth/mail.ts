import "server-only";
import { accountOrigin } from "./config";

export async function sendOnboardingEmail(recipient: string, token: string, invitationId: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const sender = process.env.EMAIL_FROM;
  if (!apiKey || !sender) throw new Error("Invitation delivery is not configured");
  const url = new URL("/onboarding", accountOrigin());
  url.searchParams.set("token", token);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `academy-invitation-${invitationId}`,
    },
    body: JSON.stringify({
      from: sender,
      to: [recipient],
      subject: "Your SavvySphere Academy enrolment",
      text: `Your enrolment is ready. Open this private invitation within 24 hours:\n\n${url}\n\nIf you already have an Academy account, use your existing password. If you did not expect this email, ignore it.`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Invitation mail was not accepted");
  const result: { id?: unknown } = await response.json();
  if (typeof result.id !== "string") throw new Error("Invitation mail returned no delivery reference");
  return result.id;
}
