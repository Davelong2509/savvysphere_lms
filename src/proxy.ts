import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig, cookieOptions, previewMode } from "@/features/auth/config";
import type { Database } from "@/lib/database.types";

const brandAssets = new Set(["/academy/academy-mark.webp", "/academy/savvysphere-logo.webp", "/academy/course-feature.webp", "/academy/learning-orbit.webp"]);

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/academy/")) {
    if (previewMode() || brandAssets.has(request.nextUrl.pathname)) return NextResponse.next();
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  let response = NextResponse.next({ request });
  const settings = authConfig();
  if (previewMode() || !settings) return response;
  const supabase = createServerClient<Database>(settings.url, settings.key, {
    cookieOptions: cookieOptions(),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/student/:path*", "/learn/:path*", "/settings/:path*", "/admin/:path*", "/instructor/:path*",
    "/notifications", "/api/certificates/:path*", "/api/zoom/join/:path*", "/api/lessons/:path*", "/api/resources/:path*", "/api/curriculum-assets/:path*",
    "/api/account/export", "/api/reports/:path*", "/api/submission-files/:path*", "/curriculum", "/sign-in", "/account/:path*", "/onboarding",
    "/checkout", "/payment-confirmation", "/academy/:path*",
  ],
};
