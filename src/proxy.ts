import { NextResponse, type NextRequest } from "next/server";
import { refreshAuthSession } from "@/server/auth/proxy";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/auth/") || path === "/daftar" || path === "/lupa-kata-sandi" || path === "/status-penghapusan") {
    return NextResponse.next({
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  return refreshAuthSession(request);
}

export const config = {
  matcher: ["/", "/app/:path*", "/auth/:path*", "/daftar", "/lupa-kata-sandi", "/status-penghapusan"],
};
