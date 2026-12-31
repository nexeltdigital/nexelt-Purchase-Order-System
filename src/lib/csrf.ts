import { AuthorizationError } from "@/lib/rbac-core";

/** CSRF protection for mutating Route Handlers: Origin must match Host. */
export function assertSameOrigin(request: Request): void {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) throw new AuthorizationError(403, "Missing origin or host header");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AuthorizationError(403, "Invalid origin");
  }
  if (originHost !== host) throw new AuthorizationError(403, "Cross-origin request rejected");
}
