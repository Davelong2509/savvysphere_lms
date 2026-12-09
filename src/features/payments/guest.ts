import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { serviceClient } from "@/features/auth/client";
import { cookieOptions } from "@/features/auth/config";

const guestCookie = "savvysphere-checkout";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function guestBrowser(create = false) {
  const jar = await cookies();
  let token = jar.get(guestCookie)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    if (!create) return null;
    token = randomBytes(32).toString("base64url");
    jar.set(guestCookie, token, { ...cookieOptions(), maxAge: 7 * 86400 });
  }
  return digest(token);
}

export async function guestStatus(reference: string) {
  const browser = await guestBrowser();
  if (!browser) return null;
  const { data, error } = await serviceClient().rpc("lms_guest_status", {
    purchase_reference: reference, browser_digest: browser,
  }).maybeSingle();
  if (error) throw new Error("Guest order could not be loaded");
  return data;
}

export async function bindPaidGuest(target: string) {
  const service = serviceClient();
  const lookup = () => service.rpc("lms_guest_paid_account", { target }).maybeSingle();
  const { data, error } = await lookup();
  if (error) throw new Error("Guest account lookup failed");
  if (!data) return;
  let learner = data.learner;
  if (!learner) {
    const created = await service.auth.admin.createUser({ email: data.recipient, email_confirm: false });
    learner = created.data.user?.id ?? null;
    if (!learner) {
      const retry = await lookup();
      if (retry.error) throw new Error("Guest account lookup failed");
      if (!retry.data) return;
      learner = retry.data.learner;
    }
  }
  if (!learner) throw new Error("Guest account could not be prepared");
  const bound = await service.rpc("lms_guest_bind", { target, learner });
  if (bound.error) throw new Error("Guest enrolment could not be prepared");
}
