import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authConfig } from "./config";
import { sessionClient } from "./client";
import { dashboardFor, hasRole, type WorkspaceRole } from "./policy";

export const identity = cache(async () => {
  if (!authConfig()) return null;
  const client = await sessionClient();
  const { data, error } = await client.auth.getClaims();
  const userId = data?.claims.sub;
  if (error || !userId) return null;
  const { data: context } = await client.rpc("lms_auth_context").maybeSingle();
  if (!context || context.user_id !== userId) return null;
  return { client, context, id: userId };
});

export async function requireIdentity(role?: WorkspaceRole) {
  const user = await identity();
  if (!user) redirect("/sign-in");
  if (user.context.suspended) redirect("/account/suspended");
  if (user.context.strong_required && !user.context.aal2) redirect("/account/mfa");
  if (role && !hasRole(user.context.role_codes, role)) redirect("/account/forbidden");
  return user;
}

export async function redirectToDashboard(next?: string) {
  const user = await requireIdentity();
  redirect(next ?? dashboardFor(user.context.role_codes));
}
