import { spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { documentStorageProvider, getPrivateObject } from "@/lib/storage";

export interface BackupManifest {
  version: string;
  startedAt: string;
  finishedAt: string;
  kind: "FULL" | "INCREMENTAL" | "PRE_MIGRATION";
  database: { key: string; sha256: string; byteSize: number; encrypted: true };
  documents: Array<{ key: string; backupKey: string; sha256: string; byteSize: number }>;
  checksumAlgorithm: "SHA-256";
  retentionPolicy: { dailyDays: 30; weeklyWeeks: 12; monthlyMonths: 12 };
}

const ALGORITHM = "aes-256-gcm";

function encryptionKey(): Buffer {
  const passphrase = process.env.BACKUP_ENCRYPTION_PASSPHRASE;
  if (!passphrase || passphrase.length < 32) {
    throw new Error("BACKUP_ENCRYPTION_PASSPHRASE must be at least 32 characters");
  }
  return scryptSync(passphrase, "nexelt-po-backup-v1", 32);
}

export function encryptBuffer(plain: Buffer): Buffer {
  const iv = randomBytes(12);
  const key = encryptionKey();
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from("NEXELT1"), iv, tag, encrypted]);
}

export function decryptBuffer(encrypted: Buffer): Buffer {
  if (encrypted.subarray(0, 7).toString("ascii") !== "NEXELT1") {
    throw new Error("Invalid backup encryption header");
  }
  const iv = encrypted.subarray(7, 19);
  const tag = encrypted.subarray(19, 35);
  const payload = encrypted.subarray(35);
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload), decipher.final()]);
}

export function sha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function backupS3(): S3Client {
  const endpoint = process.env.BACKUP_STORAGE_ENDPOINT;
  const accessKeyId = process.env.BACKUP_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.BACKUP_STORAGE_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey || !process.env.BACKUP_STORAGE_BUCKET) {
    throw new Error("Off-site backup storage is not configured");
  }
  return new S3Client({
    endpoint,
    region: process.env.BACKUP_STORAGE_REGION ?? "auto",
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function privateS3(): S3Client {
  const endpoint = process.env.DOCUMENT_STORAGE_ENDPOINT;
  const accessKeyId = process.env.DOCUMENT_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.DOCUMENT_STORAGE_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey || !process.env.DOCUMENT_STORAGE_BUCKET) {
    throw new Error("Private document storage is not configured");
  }
  return new S3Client({
    endpoint,
    region: process.env.DOCUMENT_STORAGE_REGION ?? "auto",
    forcePathStyle: process.env.DOCUMENT_STORAGE_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId, secretAccessKey },
  });
}

/** Dump MySQL with mysqldump using a dedicated read-only BACKUP_DATABASE_URL. */
export function dumpMysql(url: string): Promise<Buffer> {
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const args = [
    `--host=${parsed.hostname}`,
    `--port=${parsed.port || "3306"}`,
    `--user=${decodeURIComponent(parsed.username)}`,
    "--single-transaction",
    "--skip-add-drop-table",
    "--set-gtid-purged=OFF",
    "--routines",
    "--triggers",
    "--hex-blob",
    "--no-tablespaces",
    "--default-character-set=utf8mb4",
    database,
  ];
  const bin = process.env.MYSQLDUMP_PATH ?? "mysqldump";
  return new Promise((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ bin, args, {
      env: { ...process.env, MYSQL_PWD: decodeURIComponent(parsed.password) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: Buffer[] = [];
    const errors: Buffer[] = [];
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stderr.on("data", (c: Buffer) => errors.push(c));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`mysqldump exited ${code}: ${Buffer.concat(errors).toString("utf8").slice(0, 500)}`));
    });
  });
}

async function copyPrivateDocumentsToBackup(prefix: string, client: S3Client): Promise<BackupManifest["documents"]> {
  const [docs, attachments, companies] = await Promise.all([
    prisma.purchaseOrderDocument.findMany({ where: { status: "READY" }, select: { storageKey: true } }),
    prisma.documentAttachment.findMany({ select: { storageKey: true } }),
    prisma.company.findMany({ select: { logoStorageKey: true } }),
  ]);
  const keys = [
    ...docs.map((d) => d.storageKey),
    ...attachments.map((a) => a.storageKey),
    ...companies.map((c) => c.logoStorageKey).filter((k): k is string => Boolean(k)),
  ];
  const privateClient = documentStorageProvider() === "private-home" ? null : privateS3();
  const privateBucket = process.env.DOCUMENT_STORAGE_BUCKET!;
  const backupBucket = process.env.BACKUP_STORAGE_BUCKET!;
  const result: BackupManifest["documents"] = [];

  for (const key of [...new Set(keys)]) {
    const obj = await privateClient?.send(new GetObjectCommand({ Bucket: privateBucket, Key: key }));
    const body = obj?.Body ? Buffer.from(await obj.Body.transformToByteArray()) : await getPrivateObject({ key });
    const hash = sha256Hex(body);
    const backupKey = `${prefix}documents/${key}`;
    await client.send(new PutObjectCommand({
      Bucket: backupBucket, Key: backupKey, Body: body,
      ContentType: obj?.ContentType ?? "application/octet-stream", ServerSideEncryption: "AES256",
      Metadata: { sha256: hash },
    }));
    result.push({ key, backupKey, sha256: hash, byteSize: body.length });
  }
  return result;
}

export async function sendBackupNotification(subject: string, body: string): Promise<void> {
  const host = process.env.SMTP_HOST;
  const to = process.env.BACKUP_NOTIFICATION_EMAIL;
  if (!host || !to || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) return;
  const transport = nodemailer.createTransport({
    host, port: Number(process.env.SMTP_PORT ?? 587), secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM ?? "Nexelt PO System <no-reply@localhost>",
    to, subject, text: body,
  });
}

/** Full off-site backup with checksums, encryption and retry. Never deletes old backups. */
export async function runBackup(params: {
  kind?: "FULL" | "INCREMENTAL" | "PRE_MIGRATION";
  actorId?: string;
} = {}) {
  const kind = params.kind ?? "FULL";
  const startedAt = new Date();
  const run = await prisma.backupRun.create({ data: { kind, status: "RUNNING", startedAt } });
  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  const prefix = `backups/${stamp}/`;
  const bucket = process.env.BACKUP_STORAGE_BUCKET!;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const client = backupS3();
      const dumpUrl = process.env.BACKUP_DATABASE_URL;
      if (!dumpUrl) throw new Error("BACKUP_DATABASE_URL is not configured");
      const plain = await dumpMysql(dumpUrl);
      const encrypted = encryptBuffer(plain);
      const dbKey = `${prefix}database.sql.enc`;
      const dbHash = sha256Hex(encrypted);
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: dbKey, Body: encrypted,
        ContentType: "application/octet-stream", ServerSideEncryption: "AES256",
        Metadata: { sha256: dbHash },
      }));

      const documents = await copyPrivateDocumentsToBackup(prefix, client);
      const finishedAt = new Date();
      const manifest: BackupManifest = {
        version: "1.0", startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(),
        kind, database: { key: dbKey, sha256: dbHash, byteSize: encrypted.length, encrypted: true },
        documents, checksumAlgorithm: "SHA-256",
        retentionPolicy: { dailyDays: 30, weeklyWeeks: 12, monthlyMonths: 12 },
      };
      const manifestBuffer = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
      const manifestKey = `${prefix}manifest.json`;
      await client.send(new PutObjectCommand({
        Bucket: bucket, Key: manifestKey, Body: manifestBuffer,
        ContentType: "application/json", ServerSideEncryption: "AES256",
      }));

      const totalSize = BigInt(encrypted.length + manifestBuffer.length + documents.reduce((n, d) => n + d.byteSize, 0));
      const completed = await prisma.backupRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS", finishedAt, dbStorageKey: dbKey, manifestStorageKey: manifestKey,
          byteSize: totalSize, sha256: dbHash, retryCount: attempt, errorMessage: null,
        },
      });
      await logAudit({ actorId: params.actorId ?? null, action: "BACKUP_SUCCESS", entityType: "BackupRun", entityId: run.id, newValues: { kind, byteSize: totalSize.toString(), sha256: dbHash } });
      await sendBackupNotification("Nexelt PO Backup Succeeded", `Backup ${run.id} (${kind}) completed at ${finishedAt.toISOString()}. SHA-256: ${dbHash}`);
      return completed;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  const message = lastError instanceof Error && lastError.message.includes("mysqldump") ? "Database export failed. Check mysqldump and backup privileges." : "Backup failed. Check database, encryption and private storage configuration.";
  const failed = await prisma.backupRun.update({
    where: { id: run.id },
    data: { status: "FAILED", finishedAt: new Date(), retryCount: 2, errorMessage: message },
  });
  await logAudit({ actorId: params.actorId ?? null, action: "BACKUP_FAILED", entityType: "BackupRun", entityId: run.id, newValues: { error: message } });
  await sendBackupNotification("Nexelt PO Backup FAILED", `Backup ${run.id} (${kind}) failed: ${message}`);
  return failed;
}

/**
 * Compute retention eligibility (30 daily / 12 weekly / 12 monthly).
 * Never marks the last verified good backup as eligible for deletion.
 * Actual deletion requires separate retention credentials not held by production.
 */
export function selectRetentionCandidates<T extends { startedAt: Date; verifiedRestoreAt: Date | null }>(
  runs: T[],
  now: Date = new Date(),
): T[] {
  const eligible = new Set<string>();
  const byDay = new Map<string, T>();
  const byWeek = new Map<string, T>();
  const byMonth = new Map<string, T>();
  const sorted = [...runs].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  for (const run of sorted) {
    const day = run.startedAt.toISOString().slice(0, 10);
    byDay.set(day, run); // Keep latest per day
    const week = `${run.startedAt.getUTCFullYear()}-W${Math.ceil(run.startedAt.getUTCDate() / 7)}`;
    byWeek.set(week, run);
    byMonth.set(run.startedAt.toISOString().slice(0, 7), run);
  }

  const cutoff = (days: number) => now.getTime() - days * 86_400_000;
  const keep = new Set<T>();
  for (const r of byDay.values()) if (r.startedAt.getTime() >= cutoff(30)) keep.add(r);
  for (const r of byWeek.values()) if (r.startedAt.getTime() >= cutoff(84)) keep.add(r);
  for (const r of byMonth.values()) if (r.startedAt.getTime() >= cutoff(365)) keep.add(r);

  const lastVerified = [...runs]
    .filter((r) => r.verifiedRestoreAt)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  if (lastVerified) keep.add(lastVerified);

  for (const r of runs) {
    if (!keep.has(r)) eligible.add(r.startedAt.toISOString());
  }
  return runs.filter((r) => eligible.has(r.startedAt.toISOString()));
}

export async function listBackupObjects(): Promise<string[]> {
  const client = backupS3();
  const bucket = process.env.BACKUP_STORAGE_BUCKET!;
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
    for (const obj of res.Contents ?? []) if (obj.Key) keys.push(obj.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}
