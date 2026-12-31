import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <div className="flex flex-col items-center justify-center py-24 text-center">
    <h1 className="text-3xl font-semibold text-slate-900">404 — Not found</h1>
    <p className="mt-2 text-sm text-slate-500">The requested page or purchase order does not exist.</p>
    <Button asChild className="mt-5"><Link href="/">Back to Dashboard</Link></Button>
  </div>;
}
