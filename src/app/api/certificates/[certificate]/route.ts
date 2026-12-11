import { readFile } from "node:fs/promises";
import { accountOrigin } from "@/features/auth/config";
import { ownedCertificate } from "@/features/certificates/record";
import { certificatePdf } from "@/features/certificates/pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ certificate: string }> }) {
  const { certificate } = await context.params;
  const record = await ownedCertificate(certificate, true);
  if (!record) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const font = await readFile("assets/certificates/Lato-Regular.ttf");
  const pdf = await certificatePdf(record, new URL(`/verify/${record.verification_code}`, accountOrigin()), font);
  return new Response(new Uint8Array(pdf), { headers: {
    "Cache-Control": "private, no-store", "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename="savvysphere-certificate-${record.verification_code}.pdf"`,
  } });
}
