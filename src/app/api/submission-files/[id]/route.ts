import { identity } from "@/features/auth/identity";
import { accessStatus, validUuid } from "@/features/auth/policy";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await identity();
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return new Response(null, { status, headers });
  const { id } = await params;
  if (!validUuid(id)) return new Response(null, { status: 404, headers });
  const { data, error } = await user.client.from("submission_files").select("object_key").eq("id", id)
    .eq("cleared_for_download", true).maybeSingle();
  if (error) return new Response(null, { status: 503, headers });
  if (!data) return new Response(null, { status: 404, headers });
  const object = await user.client.storage.from("lms-assignment-submissions").download(data.object_key);
  if (object.error || !object.data) return new Response(null, { status: 404, headers });
  const extension = data.object_key.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "";
  return new Response(object.data, { headers: {
    ...headers, "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="academy-submission${extension}"`,
  } });
}
