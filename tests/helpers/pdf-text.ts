import { inflateSync } from "node:zlib";

/** Extract text-showing literals from PDFKit Flate-compressed content streams. */
export function pdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(raw)) !== null) {
    const body = Buffer.from(match[1]!, "latin1");
    let inflated: string;
    try { inflated = inflateSync(body).toString("latin1"); } catch { inflated = body.toString("latin1"); }
    for (const t of inflated.matchAll(/\((?:\\.|[^()\\])*\)\s*Tj/g)) {
      chunks.push(t[0].replace(/\s*Tj$/, "").slice(1, -1).replace(/\\([()\\])/g, "$1"));
    }
    for (const t of inflated.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
      chunks.push(Buffer.from(t[1]!, "hex").toString("utf16le").replace(/\0/g, ""));
    }
    for (const arr of inflated.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      for (const s of arr[1]!.matchAll(/\((?:\\.|[^()\\])*\)/g)) {
        chunks.push(s[0].slice(1, -1).replace(/\\([()\\])/g, "$1"));
      }
      for (const h of arr[1]!.matchAll(/<([0-9A-Fa-f]+)>/g)) {
        chunks.push(Buffer.from(h[1]!, "hex").toString("latin1"));
      }
    }
    if (chunks.length === 0 && inflated.includes("Tj")) {
      throw new Error(`Unparsed PDF text: ${inflated.slice(0, 800)}`);
    }
  }
  return chunks.join("").replace(/\x97/g, "—").replace(/\x96/g, "–");
}

/** PDFKit splits text into kerned fragments; compare after collapsing whitespace. */
export function norm(s: string): string {
  return s.replace(/\s+/g, "");
}
