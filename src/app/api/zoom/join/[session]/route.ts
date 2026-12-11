import { identity } from "@/features/auth/identity";
import { validUuid, accessStatus } from "@/features/auth/policy";
import { attendeeUrl } from "@/features/zoom/policy";

const headers = { "Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer" };

export async function GET(_request: Request, { params }: { params: Promise<{ session: string }> }) {
  const user = await identity();
  const status = accessStatus(user?.context);
  if (!user || status !== 200) return new Response("Sign in to the Academy to join this class.",{status,headers});
  const { session } = await params;
  if (!validUuid(session)) return new Response(null,{status:404,headers});
  const result = await user.client.rpc("lms_zoom_join",{ target: session });
  const url = attendeeUrl(result.data);
  if (!url) return new Response("This class is outside the join window or unavailable for your enrolment.",{status:result.error ? 503 : 404,headers});
  return new Response(null,{ status:303,headers:{ ...headers,Location:url } });
}
