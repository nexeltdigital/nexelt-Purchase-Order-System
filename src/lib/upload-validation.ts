const ALLOWED_UPLOAD_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Validate MIME type AND file signature (magic bytes). Never trust client MIME alone. */
export function validateUpload(buffer: Buffer, declaredMime: string): { mimeType: string; extension: string } {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("File must be between 1 byte and 10 MB");
  }
  if (!ALLOWED_UPLOAD_TYPES.has(declaredMime)) {
    throw new Error("Unsupported file type or mismatched file signature (PDF, JPEG, PNG only)");
  }
  const isPdf = buffer.subarray(0, 5).toString("latin1") === "%PDF-";
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (declaredMime === "application/pdf" && isPdf) return { mimeType: "application/pdf", extension: "pdf" };
  if (declaredMime === "image/jpeg" && isJpeg) return { mimeType: "image/jpeg", extension: "jpg" };
  if (declaredMime === "image/png" && isPng) return { mimeType: "image/png", extension: "png" };
  throw new Error("Unsupported file type or mismatched file signature (PDF, JPEG, PNG only)");
}
