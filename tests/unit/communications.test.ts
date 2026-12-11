import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { certificatePdf } from "@/features/certificates/pdf";
import { renderAcademyEmail, safeActionPath } from "@/features/communications/templates";
import { verifiedWebhook } from "@/features/communications/webhook";
import { formatPaymentMessage, whatsappContact } from "@/features/communications/whatsapp";

describe("Academy communications", () => {
  it("escapes dynamic titles and rejects unsafe navigation paths", () => {
    const mail = renderAcademyEmail("assignment_reminder", "<script>alert(1)</script>", new URL("https://example.com/student"));
    expect(mail?.html).toContain("&lt;script&gt;");
    expect(mail?.html).not.toContain("<script>");
    expect(safeActionPath("//example.com")).toBeNull();
    expect(safeActionPath("/learn/abc?enrolment=xyz")).toBe("/learn/abc?enrolment=xyz");
  });

  it("accepts only valid and timely provider signatures", () => {
    const key = Buffer.alloc(32, 10);
    const raw = '{"type":"email.delivered"}';
    const time = "1760000000";
    const signature = createHmac("sha256", key).update(`msg_test.${time}.${raw}`).digest("base64");
    const headers = new Headers({ "svix-id": "msg_test", "svix-timestamp": time, "svix-signature": `v1,${signature}` });
    const secret = `whsec_${key.toString("base64")}`;
    const now = Number(time)*1000;
    expect(verifiedWebhook(raw,headers,secret,now)).toBe(true);
    expect(verifiedWebhook(raw+" ",headers,secret,now)).toBe(false);
    expect(verifiedWebhook(raw,headers,secret,now+301_000)).toBe(false);
  });

  it("formats an optional click-to-chat contact without treating values as tokens", () => {
    const message = formatPaymentMessage("{name} paid for {programme} ({reference})", "Ada {reference}", "Governance", "AB-123");
    const link = new URL(whatsappContact("+2348001234567", message)!);
    expect(link.hostname).toBe("wa.me");
    expect(link.searchParams.get("text")).toBe("Ada {reference} paid for Governance (AB-123)");
    expect(whatsappContact("javascript:alert(1)", message)).toBeNull();
  });

  it("renders a real PDF using the deployed certificate font and QR destination", async () => {
    const font = await readFile("assets/certificates/Lato-Regular.ttf");
    const verification = new URL("https://example.com/verify/reference");
    const file = await certificatePdf({ recipient_name:"Áda Example", course_title:"Data Governance", verification_code:"reference",
      issued_at:"2026-12-11", completed_at:"2026-12-10", certificate_heading:"Certificate of completion",
      signatory:"Academy Signatory", signatory_title:"Programme Director" }, verification, font);
    expect(file.subarray(0, 5).toString()).toBe("%PDF-");
    expect(file.includes(verification.href)).toBe(true);
    expect(file.length).toBeGreaterThan(3000);
  });
});
