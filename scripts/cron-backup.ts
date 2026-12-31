import { runBackup } from "@/lib/backup";
import { retryPendingDocumentJobs } from "@/lib/document-service";

async function main() {
  const docs = await retryPendingDocumentJobs();
  console.log(`Retried document generation jobs: ${docs} succeeded`);
  const run = await runBackup({ kind: "FULL" });
  console.log(`Daily backup ${run.id}: ${run.status}`);
  if (run.status !== "SUCCESS") process.exitCode = 1;
}

main().catch((e) => {
  console.error("Scheduled maintenance failed:", e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
