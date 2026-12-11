import { describe, expect, it } from "vitest";
import { stagingSupabaseMatches } from "@/features/security/deployment";

describe("staging database boundary", () => {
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
