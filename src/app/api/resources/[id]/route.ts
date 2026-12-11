import { previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { accessStatus, resourceAccessStatus } from "@/features/auth/policy";
import { visibleResource } from "@/features/learning/access";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = !previewMode() ? await identity() : null;
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return Response.json({ error: "Access denied" }, { status, headers });
  const { id } = await params;
  try {
    const resource = await visibleResource(user.client, id);
    if (!resource) return Response.json({ error: "Resource not found" }, { status: resourceAccessStatus(user.context, false), headers });
    const { data, error } = await user.client.storage.from("lms-learning-resources").download(resource.object_key);
    if (error || !data) return Response.json({ error: "Resource not found" }, { status: 404, headers });
    // Fixed ASCII filename and attachment disposition prevent untrusted metadata becoming a header or a page.
    const extension = resource.object_key.match(/\.(pdf|docx|doc|xls|xlsx|csv|sql|pbix|png|jpg|jpeg|webp|zip)$/i)?.[1]?.toLowerCase() ?? "bin";
    return new Response(data, {
      headers: { ...headers, "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="academy-resource.${extension}"` },
    });
  } catch {
    return Response.json({ error: "Resource unavailable" }, { status: 503, headers });
  }
}
