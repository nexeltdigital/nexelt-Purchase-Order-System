/**
 * ISOLATED RESTORE VERIFICATION.
 * Restores an off-site backup into a separate isolated database only.
 * Refuses to target the production runtime or migration database.
 */
import { spawn } from "node:child_process";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { decryptBuffer, sha256Hex, type BackupManifest } from "@/lib/backup";

function targetUrl(): string {
  const url = process.argv.find((a) => a.startsWith("--target-database-url="))?.split("=").slice(1).join("=")
    ?? process.env.RESTORE_TEST_DATABASE_URL;
  if (!url) throw new Error("Provide --target-database-url=<isolated DB URL> or RESTORE_TEST_DATABASE_URL");
  const prod = [process.env.DATABASE_URL, process.env.MIGRATION_DATABASE_URL].filter(Boolean);
  if (prod.includes(url)) throw new Error("REFUSED: restore target must never be the production database");
  return url;
}

function manifestKey(): string {
  const key = process.argv.find((a) => a.startsWith("--manifest-key="))?.split("=").slice(1).join("=");
  if (!key) throw new Error("Provide --manifest-key=<off-site manifest object key>");
  return key;
}

function mysqlRestore(sql: Buffer, url: string): Promise<void> {
  const parsed = new URL(url);
  const args = [
    `--host=${parsed.hostname}`, `--port=${parsed.port || "3306"}`,
    `--user=${decodeURIComponent(parsed.username)}`,
    `--default-character-set=utf8mb4`,
    decodeURIComponent(parsed.pathname.replace(/^\//, "")),
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ process.env.MYSQL_PATH ?? "mysql", args, {
      env: { ...process.env, MYSQL_PWD: decodeURIComponent(parsed.password) },
      stdio: ["pipe", "ignore", "pipe"],
    });
    const err: Buffer[] = [];
    child.stderr.on("data", (c: Buffer) => err.push(c));
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve() : reject(new Error(`mysql exited ${code}: ${Buffer.concat(err).toString().slice(0, 500)}`)));
    child.stdin.end(sql);
  });
}

async function main() {
  const endpoint = process.env.BACKUP_STORAGE_ENDPOINT;
  const bucket = process.env.BACKUP_STORAGE_BUCKET;
  const accessKeyId = process.env.BACKUP_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.BACKUP_STORAGE_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error("Backup storage credentials missing");
  const s3 = new S3Client({ endpoint, region: process.env.BACKUP_STORAGE_REGION ?? "auto", forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  const key = manifestKey();
  const manifestObj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const manifest = JSON.parse((await manifestObj.Body!.transformToString()) as string) as BackupManifest;

  const dbObj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: manifest.database.key }));
  const encrypted = Buffer.from(await dbObj.Body!.transformToByteArray());
  if (sha256Hex(encrypted) !== manifest.database.sha256) throw new Error("Backup database checksum mismatch");
  const decrypted = decryptBuffer(encrypted);

  const verifyOnly = process.argv.includes("--verify-only");
  if (!verifyOnly) {
    await mysqlRestore(decrypted, targetUrl());
    console.log("Isolated SQL restore succeeded.");
  }

  const docEndpoint = process.env.DOCUMENT_STORAGE_ENDPOINT;
  const docBucket = process.env.DOCUMENT_STORAGE_BUCKET;
  if (docEndpoint && docBucket && process.env.DOCUMENT_STORAGE_ACCESS_KEY_ID && process.env.DOCUMENT_STORAGE_SECRET_ACCESS_KEY) {
    const privateS3 = new S3Client({
      endpoint: docEndpoint, region: process.env.DOCUMENT_STORAGE_REGION ?? "auto",
      forcePathStyle: process.env.DOCUMENT_STORAGE_FORCE_PATH_STYLE !== "false",
      credentials: {
        accessKeyId: process.env.DOCUMENT_STORAGE_ACCESS_KEY_ID,
        secretAccessKey: process.env.DOCUMENT_STORAGE_SECRET_ACCESS_KEY,
      },
    });
    let checked = 0;
    for (const doc of manifest.documents) {
      const obj = await privateS3.send(new GetObjectCommand({ Bucket: docBucket, Key: doc.key }));
      if (!obj.Body) throw new Error(`Missing restored document: ${doc.key}`);
      const body = Buffer.from(await obj.Body.transformToByteArray());
      if (sha256Hex(body) !== doc.sha256) throw new Error(`Document checksum mismatch: ${doc.key}`);
      checked++;
    }
    console.log(`Verified ${checked} archived document checksums.`);
  }
  console.log(`Restore verification passed for manifest ${key} (${manifest.finishedAt}).`);
}

main().catch((e) => {
  console.error("Restore verification failed:", e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
