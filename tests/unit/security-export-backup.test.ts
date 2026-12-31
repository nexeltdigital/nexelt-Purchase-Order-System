import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/lib/csrf";
import { redactSensitive } from "@/lib/audit";
import { permissionsForRoles, AuthorizationError, PERMISSIONS } from "@/lib/rbac-core";
import { sanitizeSpreadsheetCell, toCsv } from "@/lib/export";
import { decryptBuffer, encryptBuffer, selectRetentionCandidates, sha256Hex } from "@/lib/backup";
import { validateUpload as validateAttachment } from "@/lib/upload-validation";
import { assertSafeStorageKey } from "@/lib/storage";

describe("Security controls", () => {
  it("blocks cross-origin mutating requests", () => {
    expect(() => assertSameOrigin(new Request("https://po.example/api/po", {
      method: "POST", headers: { origin: "https://evil.example", host: "po.example" },
    }))).toThrow(AuthorizationError);
    expect(() => assertSameOrigin(new Request("https://po.example/api/po", {
      method: "POST", headers: { origin: "https://po.example", host: "po.example" },
    }))).not.toThrow();
  });

  it("redacts secrets in audit payloads", () => {
    const safe = redactSensitive({ password: "abc", nested: { apiKey: "secret", email: "a@b.com" } });
    expect(safe).toEqual({ password: "[REDACTED]", nested: { apiKey: "[REDACTED]", email: "a@b.com" } });
  });

  it("enforces least-privilege RBAC", () => {
    expect(permissionsForRoles(["MASTER_ADMIN"]).has(PERMISSIONS.APPROVE_PO)).toBe(true);
    expect(permissionsForRoles(["PO_STAFF"]).has(PERMISSIONS.APPROVE_PO)).toBe(false);
    expect(permissionsForRoles(["PO_STAFF"]).has(PERMISSIONS.CREATE_PO)).toBe(true);
    expect(permissionsForRoles(["VIEWER"]).has(PERMISSIONS.CREATE_PO)).toBe(false);
    expect(permissionsForRoles(["VIEWER"]).has(PERMISSIONS.VIEW)).toBe(true);
  });

  it("rejects unsafe storage keys", () => {
    expect(() => assertSafeStorageKey("../secret.pdf")).toThrow();
    expect(() => assertSafeStorageKey("/abs/path")).toThrow();
    expect(() => assertSafeStorageKey("po/abc/Rev01/file.pdf")).not.toThrow();
  });

  it("validates file signature, not just declared MIME", () => {
    const pdf = Buffer.from("%PDF-1.7\nfake");
    expect(validateAttachment(pdf, "application/pdf").extension).toBe("pdf");
    expect(() => validateAttachment(pdf, "image/png")).toThrow();
    expect(() => validateAttachment(Buffer.from("<script>"), "application/pdf")).toThrow();
  });
});

describe("Spreadsheet export safety", () => {
  it("neutralizes CSV formula injection", () => {
    expect(sanitizeSpreadsheetCell("=HYPERLINK(\"http://evil\")")).toBe("'=HYPERLINK(\"http://evil\")");
    expect(sanitizeSpreadsheetCell("+SUM(A1)")).toBe("'+SUM(A1)");
    expect(sanitizeSpreadsheetCell("-cmd")).toBe("'-cmd");
    expect(sanitizeSpreadsheetCell("@SUM")).toBe("'@SUM");
    expect(sanitizeSpreadsheetCell("Acme Pvt Ltd")).toBe("Acme Pvt Ltd");
    const csv = toCsv([{ Name: "=1+1", Amount: "47,500.00" }], ["Name", "Amount"]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('"47,500.00"');
  });
});

describe("Backup encryption, checksums and retention", () => {
  it("round-trips AES-256-GCM encrypted backups with integrity protection", () => {
    process.env.BACKUP_ENCRYPTION_PASSPHRASE = "a".repeat(40);
    const plain = Buffer.from("CREATE TABLE PurchaseOrder (id VARCHAR(36));");
    const encrypted = encryptBuffer(plain);
    expect(encrypted.subarray(0, 7).toString("ascii")).toBe("NEXELT1");
    expect(decryptBuffer(encrypted).equals(plain)).toBe(true);
    expect(sha256Hex(encrypted)).toHaveLength(64);
    const last = encrypted.length - 1;
    encrypted[last] = encrypted[last]! ^ 0xff;
    expect(() => decryptBuffer(encrypted)).toThrow();
  });

  it("keeps the latest verified backup and recent daily/weekly/monthly backups", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    const mk = (daysAgo: number, verified = false) => ({
      startedAt: new Date(now.getTime() - daysAgo * 86_400_000),
      verifiedRestoreAt: verified ? new Date(now.getTime() - daysAgo * 86_400_000) : null,
      key: `${daysAgo}`,
    });
    const runs = [mk(1), mk(5), mk(40), mk(200, true)];
    const candidates = selectRetentionCandidates(runs, now);
    expect(candidates.map((r) => r.key)).not.toContain("1");
    expect(candidates.map((r) => r.key)).not.toContain("5");
    expect(candidates.map((r) => r.key)).not.toContain("200"); // last verified restore protected
  });
});
