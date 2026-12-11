import { describe, expect, it, vi } from "vitest";
import { designPreviewForBranch, declaredTier, stagingSupabaseMatches } from "@/features/security/deployment";

describe("staging database boundary", () => {
  it("only opens the labelled demo on the specifically unconfigured redesign preview",()=>{
    try {
      vi.stubEnv("VERCEL_ENV","preview");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF","premium-learning-experience");
      vi.stubEnv("LMS_STAGING_SUPABASE_REF","");
      expect(declaredTier()).toBe("staging");
      expect(designPreviewForBranch()).toBe(true);
      vi.stubEnv("LMS_STAGING_SUPABASE_REF","abcdefghijklmnopqrst");
      expect(designPreviewForBranch()).toBe(false);
      vi.stubEnv("LMS_STAGING_SUPABASE_REF","");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF","phase-11-staging");
      expect(designPreviewForBranch()).toBe(false);
      vi.stubEnv("VERCEL_ENV","production");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF","premium-learning-experience");
      expect(designPreviewForBranch()).toBe(false);
    } finally { vi.unstubAllEnvs(); }
  });
  const ref = "abcdefghijklmnopqrst";
  it("allows only the declared hosted staging project root", () => {
    expect(stagingSupabaseMatches(`https://${ref}.supabase.co`,ref)).toBe(true);
    expect(stagingSupabaseMatches(`https://${ref}.supabase.co`,undefined)).toBe(false);
    expect(stagingSupabaseMatches(`https://${ref}.supabase.co.evil.example`,ref)).toBe(false);
    expect(stagingSupabaseMatches(`https://${ref}.supabase.co/auth/v1`,ref)).toBe(false);
    expect(stagingSupabaseMatches("https://example.supabase.co",ref)).toBe(false);
    expect(stagingSupabaseMatches(`https://name:password@${ref}.supabase.co`,ref)).toBe(false);
  });
});
