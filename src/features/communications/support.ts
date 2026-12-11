import "server-only";
import { createClient } from "@supabase/supabase-js";
import { authConfig } from "@/features/auth/config";
import type { Database } from "@/lib/database.types";
import { whatsappContact } from "./whatsapp";

export function publicCommunicationClient() {
  const config = authConfig();
  if (!config) return null;
  return createClient<Database>(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }) } });
}

export async function whatsAppConfig(programme?: string) {
  const client = publicCommunicationClient();
  if (!client) return null;
  const { data } = await client.rpc("lms_whatsapp_configuration", programme ? { programme } : {}).maybeSingle();
  return data;
}

export async function learningWhatsApp(programme?: string) {
  const config = await whatsAppConfig(programme);
  return whatsappContact(config?.number ?? process.env.SUPPORT_WHATSAPP_NUMBER,
    config?.programme_enquiry || config?.enquiry || "Hello SavvySphere Academy. I would like help with my learning.");
}
