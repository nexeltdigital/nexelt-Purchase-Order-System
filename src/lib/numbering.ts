import { Prisma } from "@/generated/prisma/client";
import { kolkataYear } from "@/lib/utils";
import type { Tx } from "@/lib/prisma";

export type SequenceFamily = "VENDOR" | "INTERNAL";

export const MAX_SEQUENCE = 99999;

export const SEQUENCE_START_SETTINGS = {
  VENDOR: "po_numbering.vendor_start_value",
  INTERNAL: "po_numbering.internal_start_value",
} as const;

/** Format examples: PO-RED-26-00418, INT-EMAIL-26-00418 */
export function formatPoNumber(params: {
  family: SequenceFamily;
  code: string;
  year: number;
  sequence: number;
}): string {
  const prefix = params.family === "VENDOR" ? "PO" : "INT";
  const code = params.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,16}$/.test(code)) {
    throw new Error(`Invalid PO code: ${params.code}`);
  }
  if (!Number.isInteger(params.sequence) || params.sequence < 1 || params.sequence > MAX_SEQUENCE) {
    throw new Error(`PO sequence out of range: ${params.sequence}`);
  }
  const yy = String(params.year).slice(-2).padStart(2, "0");
  return `${prefix}-${code}-${yy}-${String(params.sequence).padStart(5, "0")}`;
}

export function isRetryableSequenceError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return ["P2002", "P2034"].includes(error.code);
  }
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (["P2002", "P2034"].includes(code)) return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return /deadlock|lock wait timeout|duplicate entry|1213|1205|1062|P2002|P2034/i.test(msg);
}

async function configuredStart(tx: Tx, family: SequenceFamily): Promise<number> {
  const setting = await tx.systemSetting.findUnique({
    where: { key: SEQUENCE_START_SETTINGS[family] },
  });
  const raw = setting?.value;
  const parsed =
    raw && typeof raw === "object" && "startValue" in raw
      ? Number((raw as { startValue: unknown }).startValue)
      : 0;
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_SEQUENCE) {
    throw new Error(`Invalid configured start value for ${family} sequence`);
  }
  return parsed;
}

/**
 * Concurrency-safe official number allocation.
 * Must be called inside the SAME transaction that persists the issued snapshot.
 * Uses an atomic UPDATE (InnoDB row lock) on NumberSequence(family, year).
 * Never uses row counts, never reuses numbers, never wraps past 99999.
 */
export async function allocatePoNumber(
  tx: Tx,
  params: { family: SequenceFamily; code: string; at?: Date },
): Promise<{ poNumber: string; sequence: number; year: number }> {
  const year = kolkataYear(params.at ?? new Date());
  const startValue = await configuredStart(tx, params.family);
  const initialLastValue = Math.max(0, startValue - 1);

  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      // Ensure the (family, year) row exists. Concurrent first inserts are safe.
      await tx.numberSequence.upsert({
        where: { family_year: { family: params.family, year } },
        create: { family: params.family, year, lastValue: initialLastValue },
        update: {},
      });

      const updated = await tx.$executeRaw`
        UPDATE NumberSequence
        SET lastValue = lastValue + 1
        WHERE family = ${params.family} AND year = ${year} AND lastValue < ${MAX_SEQUENCE}
      `;
      if (updated !== 1) {
        throw new Error(`PO sequence exhausted for ${params.family} in ${year} (max ${MAX_SEQUENCE})`);
      }

      const seq = await tx.numberSequence.findUniqueOrThrow({
        where: { family_year: { family: params.family, year } },
        select: { lastValue: true },
      });
      const poNumber = formatPoNumber({
        family: params.family,
        code: params.code,
        year,
        sequence: seq.lastValue,
      });

      // Unique DB constraint on PurchaseOrder.basePoNumber and
      // CustomerPOReference.placeholderPoNumber is the backstop; explicit check
      // prevents collisions in case of manual sequence configuration changes.
      const collision = await tx.purchaseOrder.findUnique({
        where: { basePoNumber: poNumber },
        select: { id: true },
      });
      if (collision) {
        throw new Error(`PO number collision detected: ${poNumber}`);
      }

      return { poNumber, sequence: seq.lastValue, year };
    } catch (error) {
      lastError = error;
      if (!isRetryableSequenceError(error)) throw error;
      if (attempt === 7) break;
      await new Promise((r) => setTimeout(r, 25 * (attempt + 1) + Math.floor(Math.random() * 20)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Unable to allocate PO number");
}
