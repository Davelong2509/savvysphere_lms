import "server-only";
import type { sessionClient } from "@/features/auth/client";
import { validUuid } from "@/features/auth/policy";

type Client = Awaited<ReturnType<typeof sessionClient>>;

export async function visibleLesson(client: Client, id: string) {
  if (!validUuid(id)) return null;
  const { data, error } = await client.from("lessons").select("id,title,body,summary,course_id,kind").eq("id", id).maybeSingle();
  if (error) throw new Error("Lesson lookup failed");
  return data;
}

export async function visibleResource(client: Client, id: string) {
  if (!validUuid(id)) return null;
  const { data, error } = await client.from("learning_resources").select("id,object_key,title").eq("id", id).maybeSingle();
  if (error) throw new Error("Resource lookup failed");
  return data;
}
