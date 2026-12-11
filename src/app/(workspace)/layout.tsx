import type { ReactNode } from "react";
import { Workspace } from "@/components/workspace";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  if (previewMode()) return <Workspace>{children}</Workspace>;

  const user = await requireIdentity();
  const [{ data: profile }, { data: notifications }, { count: unread }] = await Promise.all([
    user.client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    user.client.from("notifications").select("id,message").eq("recipient_id", user.id).is("read_at", null)
      .order("created_at", { ascending: false }).limit(8),
    user.client.from("notifications").select("id", { head: true, count: "exact" }).eq("recipient_id", user.id).is("read_at", null),
  ]);
  return <Workspace account={{ displayName: profile?.display_name || "Academy member", roles: user.context.role_codes, notifications: notifications ?? [], unread: unread ?? 0 }}>{children}</Workspace>;
}
