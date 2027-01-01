import { NextResponse, type NextRequest } from "next/server";

// Edge middleware performs coarse route gating; all data access is also
// authorized server-side via requirePermission() in every route and page.
export function middleware(request: NextRequest) {
  const session = request.cookies.get("authjs.session-token") ?? request.cookies.get("__Secure-authjs.session-token");
  const path = request.nextUrl.pathname;
  const isPublic = path === "/login" || path.startsWith("/api/auth") || path.startsWith("/api/cron");

  if (!session && !isPublic) {
    if (path.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    url.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|map|txt)$).*)"],
};
