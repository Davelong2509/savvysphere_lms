import { redirect } from "next/navigation";
import { previewMode } from "@/features/auth/config";
import { identity } from "@/features/auth/identity";
import { dashboardFor } from "@/features/auth/policy";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (previewMode()) redirect("/student");
  const user = await identity();
  redirect(user ? dashboardFor(user.context.role_codes) : "/checkout");
}
