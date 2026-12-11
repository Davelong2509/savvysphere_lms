export function stagingSupabaseMatches(url: string, reference: string | undefined) {
  if (!reference || !/^[a-z0-9]{20}$/.test(reference)) return false;
  try {
    const parsed = new URL(url);
    return parsed.origin === `https://${reference}.supabase.co`
      && parsed.pathname === "/" && !parsed.search && !parsed.hash && !parsed.username && !parsed.password;
  } catch { return false; }
}

export function declaredTier() {
  if (process.env.VERCEL_ENV === "preview" && ["phase-11-staging", "premium-learning-experience"].includes(process.env.VERCEL_GIT_COMMIT_REF ?? "")) return "staging";
  return process.env.LMS_DEPLOYMENT_TIER ?? "development";
}

/** The unconfigured redesign preview serves labelled local examples only. */
export function designPreviewForBranch() {
  return process.env.VERCEL_ENV === "preview"
    && process.env.VERCEL_GIT_COMMIT_REF === "premium-learning-experience"
    && !process.env.LMS_STAGING_SUPABASE_REF;
}
