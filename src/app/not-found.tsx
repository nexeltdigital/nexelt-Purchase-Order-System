import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-subtle text-muted">
        <FileQuestion className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">404 · Not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted">The requested page or purchase order does not exist.</p>
      <Button asChild className="mt-6"><Link href="/">Back to Dashboard</Link></Button>
    </div>
  );
}
