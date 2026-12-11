import "server-only";
import { requireIdentity } from "@/features/auth/identity";
import { validUuid } from "@/features/auth/policy";

export async function ownedCertificate(id: string, includeSignature = false) {
  if (!validUuid(id)) return null;
  const user = await requireIdentity("student");
  const { data, error } = await user.client.from("certificates").select(
    "recipient_name,course_title,verification_code,issued_at,completed_at,certificate_heading,signatory,signatory_title,enrolments!inner(student_id)",
  ).eq("id", id).eq("enrolments.student_id", user.id).is("revoked_at", null).maybeSingle();
  if (error) throw new Error("Certificate unavailable");
  if (!data || !includeSignature) return data;
  const image = await user.client.from("certificates").select("signature_png")
    .eq("id", id).is("revoked_at", null).maybeSingle();
  if (image.error) throw new Error("Certificate unavailable");
  if (!image.data) return null;
  return { ...data, signature_png: image.data.signature_png };
}
