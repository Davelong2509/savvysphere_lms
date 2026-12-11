export function stagingSupabaseMatches(url: string, reference: string | undefined) {
  if (!reference || !/^[a-z0-9]{20}$/.test(reference)) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === `https://${reference}.supabase.co`
      && parsed.pathname === "/" && !parsed.search && !parsed.hash && !parsed.username && !parsed.password;
  } catch { return false; }
}

export function declaredTier() {
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "phase-11-staging") return "staging";
  return process.env.LMS_DEPLOYMENT_TIER ?? "development";
}
