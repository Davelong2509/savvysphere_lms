import "server-only";
import { createHmac } from "node:crypto";
import { serviceClient } from "@/features/auth/client";
import { declaredTier } from "./deployment";

export async function allowAccountAction(kind: "sign_in" | "recover" | "checkout", subject: string) {
  const secret = process.env.LMS_RATE_LIMIT_SECRET;
  const tier = declaredTier();
  if (!secret || secret.length < 32) return tier !== "staging" && tier !== "production";
  const digest = createHmac("sha256", secret).update(`${kind}\u0000${subject}`).digest("hex");
  try {
    const { data, error } = await serviceClient().rpc("lms_consume_auth_rate", { kind, subject: digest });
    return !error && data === true;
  } catch { return false; }
}
