import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface StoredObject {
  key: string;
  byteSize: number;
  sha256: string;
}

function getS3Client(endpoint?: string): S3Client {
  const accessKeyId = process.env.DOCUMENT_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.DOCUMENT_STORAGE_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Private document storage credentials are not configured");
  }
  return new S3Client({
    endpoint: endpoint ?? process.env.DOCUMENT_STORAGE_ENDPOINT,
    region: process.env.DOCUMENT_STORAGE_REGION ?? "auto",
    forcePathStyle: process.env.DOCUMENT_STORAGE_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId, secretAccessKey },
  });
}

export function assertSafeStorageKey(key: string): void {
  if (!key || /^[/\\]|\.\.|[:<>"|?*]|\0/.test(key) || key.length > 255) {
    throw new Error("Invalid document storage key");
  }
}

// The owner provisions this directory once, outside the app and public web roots.
// Never create it implicitly or fall back to a deployment directory.
export function documentStorageProvider() {
  if (process.env.DOCUMENT_STORAGE_PROVIDER) return process.env.DOCUMENT_STORAGE_PROVIDER;
  if (!process.env.DOCUMENT_STORAGE_BUCKET && (process.env.NEXT_PUBLIC_APP_URL?.match(/^https:\/\/po\.nexelt\.com\/?$/) ||
      process.cwd().startsWith(path.join(/*turbopackIgnore: true*/ homedir(), "domains", "po.nexelt.com", "hbuilds") + path.sep))) {
    return "private-home";
  }
  return "s3";
}

async function privateHomePath(key: string, writing: boolean): Promise<string> {
  assertSafeStorageKey(key);
  const parts = key.split("/");
  if (parts.some(part => !part || part === ".")) throw new Error("Unsafe storage path");
  const base = path.join(/*turbopackIgnore: true*/ homedir(), ".nexelt-po-documents");
  const root = await realpath(base);
  const info = await lstat(base);
  if (!info.isDirectory() || root !== base || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0 ||
      root === process.cwd() || root.startsWith(process.cwd() + path.sep) ||
      root.split(path.sep).some(name => ["public_html", "hbuilds", "public"].includes(name))) {
    throw new Error("Private document directory must be owner-only and outside the deployment");
  }
  let parent = root;
  for (const part of parts.slice(0, -1)) {
    parent = path.join(/*turbopackIgnore: true*/ parent, part);
    if (writing) await mkdir(parent, { recursive: true, mode: 0o700 });
    if (!(await lstat(parent)).isDirectory()) throw new Error("Unsafe storage path");
  }
  const target = path.join(/*turbopackIgnore: true*/ parent, parts[parts.length - 1]!);
  if (!writing && !(await lstat(target)).isFile()) throw new Error("Unsafe storage path");
  return target;
}

/** Never expose a delete operation for permanent documents. */
export async function putPrivateObject(params: {
  key: string;
  body: Buffer;
  contentType?: string;
  bucket?: string;
  endpoint?: string;
  prefix?: string;
}): Promise<StoredObject> {
  assertSafeStorageKey(params.key);
  const sha256 = createHash("sha256").update(params.body).digest("hex");
  const prefix = params.prefix ?? process.env.DOCUMENT_STORAGE_PREFIX ?? "";
  const key = `${prefix}${params.key}`;
  const storage = documentStorageProvider();
  if (storage === "private-home") {
    await writeFile(await privateHomePath(key, true), params.body, { flag: "wx", mode: 0o600 });
    return { key, byteSize: params.body.length, sha256 };
  }

  if (storage === "local-private") {
    // Development / automated testing only. Refused in production so that
    // permanent documents can never land in a deployment-local directory.
    if (process.env.NODE_ENV === "production") {
      throw new Error("local-private storage is forbidden in production; configure S3-compatible private storage");
    }
    const base = process.env.DOCUMENT_LOCAL_DIR ?? path.join(process.cwd(), ".private-storage");
    const target = path.join(/*turbopackIgnore: true*/ base, key);
    assertSafeStorageKey(key.replace(/\\/g, "/"));
    if (!target.startsWith(path.resolve(/*turbopackIgnore: true*/ base))) throw new Error("Unsafe storage path");
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, params.body);
    return { key, byteSize: params.body.length, sha256 };
  }

  const bucket = params.bucket ?? process.env.DOCUMENT_STORAGE_BUCKET;
  if (!bucket) throw new Error("DOCUMENT_STORAGE_BUCKET is not configured");
  await getS3Client(params.endpoint).send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.body,
      ContentType: params.contentType ?? "application/octet-stream",
      ServerSideEncryption: "AES256",
      Metadata: { sha256 },
    }),
  );
  return { key, byteSize: params.body.length, sha256 };
}

export async function getPrivateObject(params: {
  key: string;
  bucket?: string;
  endpoint?: string;
  prefix?: string;
}): Promise<Buffer> {
  assertSafeStorageKey(params.key);
  const prefix = params.prefix ?? process.env.DOCUMENT_STORAGE_PREFIX ?? "";
  const key = prefix && !params.key.startsWith(prefix) ? prefix + params.key : params.key;
  const storage = documentStorageProvider();
  if (storage === "private-home") return readFile(await privateHomePath(key, false));

  if (storage === "local-private") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("local-private storage is forbidden in production");
    }
    const base = process.env.DOCUMENT_LOCAL_DIR ?? path.join(process.cwd(), ".private-storage");
    const target = path.join(/*turbopackIgnore: true*/ base, key);
    if (!target.startsWith(path.resolve(/*turbopackIgnore: true*/ base))) throw new Error("Unsafe storage path");
    return readFile(target);
  }

  const bucket = params.bucket ?? process.env.DOCUMENT_STORAGE_BUCKET;
  if (!bucket) throw new Error("DOCUMENT_STORAGE_BUCKET is not configured");
  const response = await getS3Client(params.endpoint).send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (!response.Body) throw new Error("Document object body is empty");
  return Buffer.from(await response.Body.transformToByteArray());
}

export function verifyChecksum(body: Buffer, expectedSha256: string): boolean {
  return createHash("sha256").update(body).digest("hex") === expectedSha256;
}
