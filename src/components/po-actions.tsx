"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send, Ban, Copy, GitBranch, Upload, Trash2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Dialog, DialogContent, DialogTitle } from "@/components/ui/primitives";
import { PoRevisionDialog } from "@/components/po-revision-dialog";

export function PoActions({ poId, status, permissions }: {
  poId: string; status: string; permissions: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"" | "cancel" | "delete">("");
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const can = (p: string) => permissions.includes(p);
  async function call(url: string, method: string, body?: unknown) {
    setError(""); setBusy(url);
    try {
      const res = await fetch(url, {
        method, headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "Action failed"); return false; }
      router.refresh();
      return true;
    } catch { setError("Network error"); return false; }
    finally { setBusy(""); }
  }

  async function confirmDialog() {
    if (dialog === "cancel") await call(`/api/po/${poId}/cancel`, "POST", { reason });
    if (dialog === "delete") await call(`/api/po/${poId}`, "DELETE");
    setDialog(""); setReason("");
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy("upload");
    const form = new FormData();
    form.set("file", file); form.set("purchaseOrderId", poId);
    const res = await fetch("/api/attachments", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error ?? "Upload failed");
    else router.refresh();
    setBusy(""); setFile(null);
  }

  return <div className="space-y-3">
    {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm"><a href={`/api/po/${poId}/preview`} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> Draft Preview</a></Button>
      {status === "DRAFT" && can("po.submit") && <Button size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/submit`, "POST")}><Send className="h-4 w-4" /> Submit for Approval</Button>}
      {status === "PENDING_APPROVAL" && can("po.approve") && <Button size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/approve`, "POST")}><CheckCircle2 className="h-4 w-4" /> Approve & Issue</Button>}
      {status === "APPROVED" && can("po.cancel") && <Button variant="destructive" size="sm" onClick={() => setDialog("cancel")}><Ban className="h-4 w-4" /> Cancel PO</Button>}
      {status === "APPROVED" && can("po.revise") && <Button variant="outline" size="sm" onClick={() => setRevisionOpen(true)}><GitBranch className="h-4 w-4" /> Create Revision</Button>}
      {can("po.create") && <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/duplicate`, "POST")}><Copy className="h-4 w-4" /> Duplicate as Draft</Button>}
      {status === "DRAFT" && can("po.edit_draft") && <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}><Trash2 className="h-4 w-4 text-red-600" /> Soft-Delete Draft</Button>}
    </div>

    {can("document.upload") && <form onSubmit={upload} className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="flex-1 min-w-[200px]"><Label>Upload supporting document (PDF/JPG/PNG)</Label><Input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      <Button type="submit" size="sm" variant="outline" disabled={!file || busy === "upload"}><Upload className="h-4 w-4" /> Upload</Button>
    </form>}

    <Dialog open={dialog !== ""} onOpenChange={(v) => !v && setDialog("")}>
      <DialogContent>
        <DialogTitle>{dialog === "cancel" ? "Cancel Purchase Order" : "Soft-Delete Draft"}</DialogTitle>
        <p className="mt-2 text-xs text-slate-500">
          {dialog === "cancel" ? "Status-based cancellation only. Number, snapshots, revisions, PDFs and audit logs are permanently preserved."
            : "This draft is soft-deleted with an audit entry and remains recoverable. Issued POs can never be deleted."}
        </p>
        {dialog === "cancel" && <div className="mt-4"><Label>Cancellation reason *</Label>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required" /></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setDialog("")}>Back</Button>
          <Button variant={dialog === "delete" ? "destructive" : "default"} size="sm" disabled={(reason.trim() === "" && dialog === "cancel") || Boolean(busy)} onClick={confirmDialog}>Confirm</Button>
        </div>
      </DialogContent>
    </Dialog>
    <PoRevisionDialog poId={poId} open={revisionOpen} onOpenChange={setRevisionOpen} />
  </div>;
}
