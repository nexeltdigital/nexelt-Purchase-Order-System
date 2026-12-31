import { runBackup } from "@/lib/backup";

const kind = (process.argv[2] as "FULL" | "INCREMENTAL" | "PRE_MIGRATION") ?? "FULL";
runBackup({ kind })
  .then((run) => {
    console.log(`Backup ${run.id}: ${run.status}${run.errorMessage ? ` — ${run.errorMessage}` : ""}`);
    if (run.status !== "SUCCESS") process.exitCode = 1;
  })
  .catch((error) => {
    console.error("Backup failed:", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
