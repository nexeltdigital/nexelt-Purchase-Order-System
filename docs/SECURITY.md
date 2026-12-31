# Security

## Authentication
- Auth.js v5 Credentials provider with `bcryptjs` password hashes (`src/auth.ts`).
- Per-account login throttling (`LoginThrottle`), optional TOTP 2FA (`otplib` `TOTP`
  with `NobleCryptoPlugin` + `ScureBase32Plugin`), forced password change on user creation.
- Every request re-checks the user's active status from the database
  (`src/lib/rbac.ts`) so deactivated users lose access immediately.

## Authorization (server-side on every route/action)
| Role | Permissions |
| --- | --- |
| `MASTER_ADMIN` | All permissions (approval, cancellation, revisions, users, company, numbering, audit, backup) |
| `PO_STAFF` | View, create/edit/submit drafts, upload/download documents, manage masters, export reports |
| `VIEWER` | View POs and download documents |

- UI hiding is not relied upon: Route Handlers call `requirePermission` and all entity
  access uses ownership/scope checks to prevent IDOR. `/admin/*` has an additional layout gate.

## Input & Request Hardening
- Zod validation on all API payloads; explicit allowlists prevent mass assignment.
- Prisma parameterized queries only; no raw string interpolation of user input.
- `assertSameOrigin` (`src/lib/csrf.ts`) enforces Origin = Host for all mutating requests.
- Upload validation checks MIME **and** magic bytes (PDF/JPEG/PNG, max 10 MB);
  storage keys are constrained to safe relative paths; downloads verify SHA-256 checksums.
- `redactSensitive` scrubs password/secret/token/cookie/totp/passphrase/api-key fields
  before writing audit logs.
- Security headers/CSP in `next.config.ts`; raw stack traces and environment variables
  are never returned by `apiError`.
- Spreadsheet exports sanitize `=`, `+`, `-`, `@`, tab, CR prefixes against formula injection.

## Database Accounts
Least-privilege runtime account (DML only, no DDL/DROP), separate migration account
(CI only), separate read-only backup account. Never place migration/backup credentials
in the runtime environment.
