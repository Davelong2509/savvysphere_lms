import { identity } from "@/features/auth/identity";
import { accessStatus } from "@/features/auth/policy";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const maximum = 250;

export async function GET() {
  const user = await identity();
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return new Response(null,{status,headers});
  const { client, id } = user;
  const [profile, preferences, memberships, notifications, requests] = await Promise.all([
    client.from("profiles").select("display_name,time_zone,created_at").eq("id",id).maybeSingle(),
    client.from("notification_preferences").select("reminders,announcements,learning_email").eq("user_id",id).maybeSingle(),
    client.from("enrolments").select("id,mode,status,created_at,approved_at,offerings(courses(title))").eq("student_id",id).order("created_at",{ascending:false}).limit(maximum),
    client.from("notifications").select("kind,message,created_at,read_at").eq("recipient_id",id).order("created_at",{ascending:false}).limit(maximum),
    client.from("privacy_requests").select("id,kind,status,created_at,updated_at").eq("requester_id",id).order("created_at",{ascending:false}).limit(maximum),
  ]);
  if ([profile,preferences,memberships,notifications,requests].some(result=>result.error)) {
    return Response.json({error:"Account summary is temporarily unavailable."},{status:503,headers});
  }
  return Response.json({
    exported_at:new Date().toISOString(),
    scope:"Account summary. Contact the Academy for a full access request, including payments, coursework and provider records.",
    per_list_limit:maximum, profile:profile.data, preferences:preferences.data,
    enrolments:memberships.data, notifications:notifications.data, privacy_requests:requests.data,
  },{headers:{...headers,"Content-Disposition":'attachment; filename="savvysphere-account-summary.json"'}});
}
