"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="flex flex-col items-center justify-center py-24 text-center">
    <h1 className="text-2xl font-semibold text-slate-900">Something went wrong</h1>
    <p className="mt-2 text-sm text-slate-500">The request could not be completed. No data was modified.</p>
    <Button className="mt-5" onClick={reset}>Try again</Button>
  </div>;
}
