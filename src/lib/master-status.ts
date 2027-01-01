import { z } from "zod";
export const statusChange = z.strictObject({
  id: z.uuid(),
  action: z.enum(["activate", "deactivate", "archive", "restore"]),
});
export function statusFields(action: z.infer<typeof statusChange>["action"]) {
  return { isActive: action === "activate", archivedAt: action === "archive" ? new Date() : null };
}
export function listOptions(request: Request) {
  const { q, status, page, size } = z
    .object({
      q: z.string().trim().max(191).default(""),
      status: z.enum(["all", "active", "inactive", "archived"]).default("all"),
      page: z.coerce.number().int().positive().max(1000000).default(1),
      size: z.coerce.number().int().min(1).max(300).default(20),
    })
    .parse(Object.fromEntries(new URL(request.url).searchParams));
  const filter =
    status === "archived"
      ? { archivedAt: { not: null } }
      : { archivedAt: null, ...(status === "all" ? {} : { isActive: status === "active" }) };
  return {
    q,
    filter,
    paging: { take: size, skip: (page - 1) * size, orderBy: [{ createdAt: "desc" as const }, { id: "asc" as const }] },
  };
}
