"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send, Ban, Copy, GitBranch, Upload, Trash2, FileText, AlertCircle, Pencil, RotateCcw, MessageSquareWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label, Dialog, DialogContent, DialogDescription } from "@/components/ui/primitives";
import { PoRevisionDialog } from "@/components/po-revision-dialog";

type DialogKind = "" | "cancel" | "delete" | "request-changes" | "reject";

export function PoActions({ poId, status, permissions, isCreator = false }: {
  poId: string; status: string; permissions: string[]; isCreator?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<DialogKind>("");
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const can = (p: string) => permissions.includes(p);
  const canAdminEdit = can("po.approve");
  const canCorrect = status === "CHANGES_REQUESTED" && (isCreator || canAdminEdit);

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
      : dialog === "request-changes"
        ? await call(`/api/po/${poId}/request-changes`, "POST", { reason })
        : dialog === "reject"
          ? await call(`/api/po/${poId}/reject`, "POST", { reason })
          : await call(`/api/po/${poId}`, "DELETE");
    if (ok) { setDialog(""); setReason(""); }
  }

  function openDialog(next: DialogKind) {
    setError(""); setReason(""); setDialog(next);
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
    : status === "PENDING_APPROVAL" && canAdminEdit
      ? { label: "Approve & Issue", icon: CheckCircle2, run: () => call(`/api/po/${poId}/approve`, "POST") }
      : null;

  const dialogTitle = dialog === "cancel" ? "Cancel Purchase Order"
    : dialog === "request-changes" ? "Request Changes"
      : dialog === "reject" ? "Reject Purchase Order" : "Soft-Delete Draft";

  const needsReason = dialog === "cancel" || dialog === "request-changes" || dialog === "reject";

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
        {status==="PENDING_APPROVAL"&&canAdminEdit&&<Button asChild variant="outline" size="sm"><a href={"/purchase-orders/new?edit="+poId}><Pencil className="h-4 w-4" /> Edit PO</a></Button>}
        {status==="PENDING_APPROVAL"&&canAdminEdit&&<Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => openDialog("request-changes")}><MessageSquareWarning className="h-4 w-4" /> Request Changes</Button>}
        {["PENDING_APPROVAL","CHANGES_REQUESTED"].includes(status)&&canAdminEdit&&<Button variant="destructive" size="sm" disabled={Boolean(busy)} onClick={() => openDialog("reject")}><Ban className="h-4 w-4" /> Reject</Button>}
        {canCorrect&&<Button asChild variant="outline" size="sm"><a href={"/purchase-orders/new?edit="+poId}><Pencil className="h-4 w-4" /> Edit & Correct</a></Button>}
        {canCorrect&&<Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/resubmit`, "POST")}><RotateCcw className="h-4 w-4" /> Resubmit for Approval</Button>}
        {["DRAFT","PENDING_APPROVAL","CHANGES_REQUESTED","REJECTED"].includes(status)&&<Button asChild variant="outline" size="sm"><a href={`/api/po/${poId}/preview`} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> Draft Preview</a></Button>}
        {status === "APPROVED" && can("po.revise") && <Button variant="outline" size="sm" onClick={() => setRevisionOpen(true)}><GitBranch className="h-4 w-4" /> Create Revision</Button>}
        {can("po.create") && <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => call(`/api/po/${poId}/duplicate`, "POST")}><Copy className="h-4 w-4" /> Duplicate as Draft</Button>}
        {status === "APPROVED" && can("po.cancel") && <Button variant="destructive" size="sm" onClick={() => openDialog("cancel")}><Ban className="h-4 w-4" /> Cancel PO</Button>}
        {status === "DRAFT" && can("po.edit_draft") && <Button variant="ghost" size="sm" onClick={() => openDialog("delete")}><Trash2 className="h-4 w-4 text-danger" /> Soft-Delete Draft</Button>}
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
        <DialogContent title={dialogTitle}>
          <DialogDescription className="text-xs leading-5 text-muted">
            {dialog === "cancel"
              ? "Status-based cancellation only. Number, snapshots, revisions, PDFs and audit logs are permanently preserved."
              : dialog === "request-changes"
                ? "The PO will be returned to its original creator for correction. The reason will be shown prominently on the PO details page and in the review history."
                : dialog === "reject"
                  ? "The PO will be marked Rejected and preserved with all records. Rejected POs cannot be issued without an authorized reopening workflow."
                  : "This draft is soft-deleted with an audit entry and remains recoverable. Issued POs can never be deleted."}
          </DialogDescription>
          {error&&<Alert tone="red">{error}</Alert>}
          {needsReason && (
            <div className="mt-4">
              <Label htmlFor="review-reason">{dialog === "cancel" ? "Cancellation reason *" : dialog === "request-changes" ? "Correction reason *" : "Rejection reason *"}</Label>
              <Input id="review-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={
                dialog === "request-changes"
                  ? "e.g. Incorrect SKU selected. Please correct the SKU and resubmit."
                  : "Required"
              } maxLength={500} />
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog("")}>Back</Button>
            <Button variant={dialog === "delete" || dialog === "reject" ? "destructive" : "default"} size="sm"
              disabled={(needsReason && reason.trim().length < 3) || Boolean(busy)}
              onClick={confirmDialog}>
              {dialog === "cancel" ? "Confirm Cancellation"
                : dialog === "request-changes" ? "Confirm Request Changes"
                  : dialog === "reject" ? "Confirm Rejection" : "Confirm Soft-Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <PoRevisionDialog poId={poId} open={revisionOpen} onOpenChange={setRevisionOpen} />
    </div>
  );
}
