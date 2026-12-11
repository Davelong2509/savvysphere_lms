import "server-only";
import { declaredTier, designPreviewForBranch, stagingSupabaseMatches } from "@/features/security/deployment";

export const previewMode = () => process.env.LMS_PREVIEW_MODE === "true" || designPreviewForBranch();

export function authConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (declaredTier() === "staging" && !stagingSupabaseMatches(url, process.env.LMS_STAGING_SUPABASE_REF)) return null;
  return { url, key };
}

export function accountOrigin() {
  const raw = process.env.APP_URL;
  if (!raw) throw new Error("APP_URL is required for authentication");
  const url = new URL(raw);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)))
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("APP_URL must be a canonical HTTPS origin or a local development origin");
  }
  return url.origin;
}

export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.APP_URL?.startsWith("https://") ?? process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
});
