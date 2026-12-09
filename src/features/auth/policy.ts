export type WorkspaceRole = "student" | "instructor" | "admin";

export const hasRole = (roles: readonly string[], role: WorkspaceRole) =>
  roles.includes(role) || (role === "admin" && roles.includes("super_admin"));

export function dashboardFor(roles: readonly string[]) {
  if (hasRole(roles, "admin")) return "/admin";
  if (hasRole(roles, "instructor")) return "/instructor";
  return "/student";
}

export function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function invitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function onboardingContinuation(value: unknown) {
  if (typeof value !== "string") return undefined;
  const token = value.match(/^\/onboarding\?token=([A-Za-z0-9_-]{43})$/)?.[1];
  return token ? `/onboarding?token=${token}` : undefined;
}

export function signInContinuation(value: unknown) {
  if (value === "/checkout") return value;
  const purchase = typeof value === "string" ? /^\/payment-confirmation\?reference=([0-9a-f-]+)$/i.exec(value)?.[1] : undefined;
  if (validUuid(purchase)) return `/payment-confirmation?reference=${purchase}`;
  return onboardingContinuation(value);
}

export function passwordValid(value: unknown): value is string {
  return typeof value === "string" && [...value].length >= 12 && new TextEncoder().encode(value).length <= 72;
}

export function validEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export type IdentityContext = { suspended: boolean; strong_required: boolean; aal2: boolean };

export function accessStatus(context: IdentityContext | null | undefined) {
  if (!context) return 401;
  if (context.suspended || (context.strong_required && !context.aal2)) return 403;
  return 200;
}

export function resourceAccessStatus(context: IdentityContext | null | undefined, visible: boolean) {
  const status = accessStatus(context);
  if (status !== 200) return status;
  return visible ? 200 : 404;
}
