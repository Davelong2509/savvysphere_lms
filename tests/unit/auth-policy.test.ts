import { describe, expect, it } from "vitest";
import { accessStatus, dashboardFor, hasRole, invitationToken, onboardingContinuation, passwordValid, resourceAccessStatus, validEmail, validUuid } from "@/features/auth/policy";

describe("authentication input and continuation", () => {
  it("accepts only a same-app invitation continuation", () => {
    const token = "a".repeat(43);
    expect(invitationToken(token)).toBe(true);
    expect(onboardingContinuation(`/onboarding?token=${token}`)).toBe(`/onboarding?token=${token}`);
    for (const input of ["//example.test", "https://example.test", "/admin", "/onboarding?token=x",
      `/onboarding?token=${token}&next=//example.test`, `/onboarding?token=${token}#fragment`]) {
      expect(onboardingContinuation(input)).toBeUndefined();
    }
  });

  it("enforces credential size, normalized identity and UUID shape", () => {
    expect(passwordValid("a".repeat(12))).toBe(true);
    expect(passwordValid("a".repeat(11))).toBe(false);
    expect(passwordValid("é".repeat(37))).toBe(false);
    expect(validEmail(" Example+tag@example.test ")).toBe("example+tag@example.test");
    expect(validEmail("bad@")).toBeNull();
    expect(validUuid("00000000-0000-4600-8000-000000000041")).toBe(true);
    expect(validUuid("data-ownership")).toBe(false);
  });
});

describe("role and resource boundaries", () => {
  it("keeps staff routes scoped to assigned database roles", () => {
    expect(hasRole(["student"], "admin")).toBe(false);
    expect(hasRole(["instructor"], "admin")).toBe(false);
    expect(hasRole(["admin"], "instructor")).toBe(false);
    expect(dashboardFor(["student", "super_admin"])).toBe("/admin");
    expect(dashboardFor(["student", "instructor"])).toBe("/instructor");
    expect(dashboardFor(["student"])).toBe("/student");
  });

  it("blocks suspended and weak sessions and hides resources denied by RLS", () => {
    const active = { suspended: false, strong_required: false, aal2: false };
    expect(accessStatus(null)).toBe(401);
    expect(accessStatus({ ...active, suspended: true, aal2: true })).toBe(403);
    expect(accessStatus({ ...active, strong_required: true })).toBe(403);
    expect(resourceAccessStatus(active, false)).toBe(404);
    expect(resourceAccessStatus(active, true)).toBe(200);
  });
});
