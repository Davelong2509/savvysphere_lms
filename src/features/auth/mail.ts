import "server-only";
import { accountOrigin } from "./config";
import { deliverAcademyEmail } from "@/features/communications/provider";
import { renderAcademyEmail } from "@/features/communications/templates";

export async function sendOnboardingEmail(recipient: string, token: string, invitationId: string) {
  const url = new URL("/onboarding", accountOrigin());
  url.searchParams.set("token", token);
  const message = renderAcademyEmail("enrolment_invitation", "", url);
  if (!message) throw new Error("Invitation template unavailable");
  const result = await deliverAcademyEmail(recipient, `academy-invitation-${invitationId}`, message);
  if (result.outcome !== "accepted") throw new Error("Invitation mail was not accepted");
  return result.receipt;
}
