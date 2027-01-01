import { AuthorizationError } from "@/lib/rbac-core";

/** Prefer a configured public origin behind a proxy. Forwarded headers alone are never trusted. */
export function assertSameOrigin(request: Request): void {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) throw new AuthorizationError(403, "Missing origin or host header");
  try {
    const source = new URL(origin);
    const configured = process.env.AUTH_URL || process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
    if (source.origin === origin && ["https:", "http:"].includes(source.protocol)) {
      if (configured && source.origin === new URL(configured).origin) return;
      if (source.host === host && source.protocol === new URL(request.url).protocol &&
        (!configured || process.env.NODE_ENV !== "production")) return;
    }
  } catch {
    throw new AuthorizationError(403, "Invalid origin");
  }
  throw new AuthorizationError(403, "Cross-origin request rejected. Check the public application URL.");
}
