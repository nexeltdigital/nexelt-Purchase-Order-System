import { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/lib/prisma";
import { safeJson } from "@/lib/utils";

const SENSITIVE_KEYS = /password|secret|token|cookie|authorization|totp|passphrase|api[-_]?key/i;

export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = SENSITIVE_KEYS.test(k) ? "[REDACTED]" : redactSensitive(v);
    }
    return result;
  }
  return value;
}

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValues?: unknown;
  newValues?: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Append-only. No update or delete functionality exists anywhere in the app. */
export async function logAudit(entry: AuditEntry, tx?: Tx): Promise<void> {
  try {
    await (tx ?? prisma).auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        previousValues: entry.previousValues !== undefined
          ? safeJson(redactSensitive(entry.previousValues), null) as unknown as Prisma.InputJsonValue
          : Prisma.JsonNull,
        newValues: entry.newValues !== undefined
          ? safeJson(redactSensitive(entry.newValues), null) as unknown as Prisma.InputJsonValue
          : Prisma.JsonNull,
        requestId: entry.requestId ?? null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent?.slice(0, 255) ?? null,
      },
    });
  } catch (error) {
    if (tx) throw error;
    console.error("[AUDIT] Failed to write audit log");
  }
}

export function requestMeta(request: Request): { ipAddress: string; userAgent: string; requestId: string } {
  const forwarded = request.headers.get("x-forwarded-for");
  return {
    ipAddress: (forwarded?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "unknown").slice(0, 64),
    userAgent: (request.headers.get("user-agent") ?? "").slice(0, 255),
    requestId: request.headers.get("x-request-id")?.slice(0, 36) ?? crypto.randomUUID(),
  };
}
