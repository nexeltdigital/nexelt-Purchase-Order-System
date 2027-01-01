"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send, Ban, Copy, GitBranch, Upload, Trash2, FileText, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label, Dialog, DialogContent, DialogDescription } from "@/components/ui/primitives";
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
    if (busy) return false;
    setError(""); setBusy(url);
    try {
      const res = await fetch(url, {
        method, headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "Action failed"); return false; }
      if(method==="DELETE")router.replace("/purchase-orders");
      else if(url.endsWith("/duplicate"))router.push("/purchase-orders/"+data.id);
      else router.refresh();
      return true;
    } catch { setError("Network error"); return false; }
    finally { setBusy(""); }
  }

  async function confirmDialog() {
    const ok = dialog === "cancel"
      ? await call(`/api/po/${poId}/cancel`, "POST", { reason })
      : await call(`/api/po/${poId}`, "DELETE");
    if (ok) { setDialog(""); setReason(""); }
  }

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file || busy) return;
    setError(""); setBusy("upload");
    const form = new FormData();
    form.set("file", file); form.set("purchaseOrderId", poId);
    const target=e.currentTarget;
    form.set("kind","SUPPORTING_DOCUMENT");
    try {
    const res = await fetch("/api/attachments", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error ?? "Upload failed");
    else { router.refresh(); setFile(null); target.reset() }
    }catch{setError("Upload failed. Check your connection and try again.")}finally{setBusy("")}
  }

  const primary = status === "DRAFT" && can("po.submit")
    ? { label: "Submit for Approval", icon: Send, run: () => call(`/api/po/${poId}/submit`, "POST") }
    : status === "PENDING_APPROVAL" && can("po.approve")
      ? { label: "Approve & Issue", icon: CheckCircle2, run: () => call(`/api/po/${poId}/approve`, "POST") }
      : null;

  return (
    <div className="space-y-3">
      {error && <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 card-shadow">
        {primary && (
          <Button size="sm" disabled={Boolean(busy)} onClick={primary.run}>
            <primary.icon className="h-4 w-4" /> {busy ? "Working..." : primary.label}
          </Button>
        )}
        {status==="DRAFT"&&can("po.edit_draft")&&<Button asChild variant="outline" size="sm"><a href={"/purchase-orders/new?draft="+poId}>Edit Draft</a></Button>}
        {["DRAFT","PENDING_APPROVAL"].includes(status)&&<Button asChild variant="outline" size="sm"><a href={`/api/po/${poId}/preview`} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> Draft Preview</a></Button>}
        {status === "APPROVED" && can("po.revise") && <Button variant="outline" size="sm" onClick={() => setRevisionOpen(true)}><GitBranch className="h-4 w-4" /> Create Revision</Button>}
        {can("po.create") && <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/duplicate`, "POST")}><Copy className="h-4 w-4" /> Duplicate as Draft</Button>}
        {status === "APPROVED" && can("po.cancel") && <Button variant="destructive" size="sm" onClick={() => setDialog("cancel")}><Ban className="h-4 w-4" /> Cancel PO</Button>}
        {status === "DRAFT" && can("po.edit_draft") && <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}><Trash2 className="h-4 w-4 text-danger" /> Soft-Delete Draft</Button>}
      </div>

      {can("document.upload") && (
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface-subtle/40 p-3.5">
          <div className="min-w-[220px] flex-1">
            <Label htmlFor="supporting-doc">Upload supporting document (PDF/JPG/PNG)</Label>
            <Input id="supporting-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={!file || Boolean(busy)}><Upload className="h-4 w-4" /> Upload</Button>
        </form>
      )}

      <Dialog open={dialog !== ""} onOpenChange={(v) => !v && setDialog("")}>
        <DialogContent title={dialog === "cancel" ? "Cancel Purchase Order" : "Soft-Delete Draft"}>
          <DialogDescription className="text-xs leading-5 text-muted">
            {dialog === "cancel"
              ? "Status-based cancellation only. Number, snapshots, revisions, PDFs and audit logs are permanently preserved."
              : "This draft is soft-deleted with an audit entry and remains recoverable. Issued POs can never be deleted."}
          </DialogDescription>
          {error&&<Alert tone="red">{error}</Alert>}
          {dialog === "cancel" && (
            <div className="mt-4">
              <Label htmlFor="cancel-reason">Cancellation reason *</Label>
              <Input id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required" />
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog("")}>Back</Button>
            <Button variant={dialog === "delete" ? "destructive" : "default"} size="sm"
              disabled={(reason.trim() === "" && dialog === "cancel") || Boolean(busy)} onClick={confirmDialog}>
              {dialog === "cancel" ? "Confirm Cancellation" : "Confirm Soft-Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <PoRevisionDialog poId={poId} open={revisionOpen} onOpenChange={setRevisionOpen} />
    </div>
  );
}
