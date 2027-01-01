import { defineConfig } from "prisma/config";

// Production migration safety:
// MIGRATION_DATABASE_URL is a separate privileged account used ONLY by
// `prisma migrate deploy`/status. The runtime application uses DATABASE_URL with the
// least-privilege account via PrismaMariaDb driver adapter (no DDL rights).
const migrationUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: migrationUrl,
  },
});
