import { previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { accessStatus, resourceAccessStatus } from "@/features/auth/policy";
import { visibleLesson } from "@/features/learning/access";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = !previewMode() ? await identity() : null;
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return Response.json({ error: "Access denied" }, { status, headers });
  const { id } = await params;
  try {
    const lesson = await visibleLesson(user.client, id);
    return Response.json(lesson ?? { error: "Lesson not found" }, {
      status: resourceAccessStatus(user.context, !!lesson), headers,
    });
  } catch {
    return Response.json({ error: "Lesson unavailable" }, { status: 503, headers });
  }
}
