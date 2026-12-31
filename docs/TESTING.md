# Testing Strategy

## Verification Gates (all run without touching production)
| Command | Scope | Result (2026-12-31) |
| --- | --- | --- |
| `npx prisma validate` | Schema validity | PASS |
| `npx prisma generate` | Prisma 7.10.1 client | PASS |
| `npx tsc --noEmit` | Strict TypeScript | PASS |
| `npm run lint` | ESLint 9 flat config | PASS (0 errors) |
| `npm run test:unit` | 23 unit tests | PASS |
| `npm run build` | Next.js 16 production build | PASS |
| `npm run test:integration` | Gated on `TEST_DATABASE_URL` | NOT RUN (no separate test DB) |

## Unit Test Coverage (`tests/unit/`)
- `finance.test.ts`: reference sample totals, Indian grouping, HALF_UP rounding,
  CGST/SGST split with exact paise residual, mixed/zero-rated lines, tax treatment
  determination, amount in words.
- `numbering.test.ts`: exact `PO-[VND]-[YY]-[NNNNN]` and `INT-[SRC]-[YY]-[NNNNN]`
  formats, 5-digit padding, upper bounds, Asia/Kolkata year rollover, retry predicate.
- `pdf.test.ts`: generated PDF content streams verified against
  `docs/reference/REFERENCE-EXTRACT.md` for both Type A vendor PO and Type B internal
  placeholder PO, corrected totals, approval footer, draft watermark, placeholder banner,
  GST labels.
- `security-export-backup.test.ts`: CSRF origin check, audit redaction, RBAC matrix,
  storage key traversal protection, MIME + magic-byte upload validation,
  CSV formula injection neutralization, AES-256-GCM backup encryption round-trip and
  tamper detection, retention candidate protection of verified backups.

## Integration Test Policy (mandatory guardrails)
- Integration tests may ONLY run against a separate `TEST_DATABASE_URL`; never production.
- Before running any integration test, verify `DATABASE_URL` and `TEST_DATABASE_URL`
  are distinct and that `TEST_DATABASE_URL` contains `test`.
- No destructive seeding, `prisma migrate reset`, `db push --force-reset`, or
  `TRUNCATE` against any database holding issued POs.
- Pending scenarios: concurrent number allocation (deadlock retry), issuance transaction
  atomicity and snapshot immutability triggers, revision PDF idempotency, RBAC/IDOR on
  every route, cancellation/soft-delete audit entries, encrypted backup + isolated restore.
