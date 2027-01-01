import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
  const provider = process.env.DOCUMENT_STORAGE_PROVIDER ?? "s3";

  if (provider === "local-private") {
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
  const provider = process.env.DOCUMENT_STORAGE_PROVIDER ?? "s3";

  if (provider === "local-private") {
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
