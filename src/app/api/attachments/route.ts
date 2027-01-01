import { z } from "zod";
import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { storeAttachment } from "@/lib/document-service";
import { logAudit, requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.UPLOAD_DOCUMENT);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "File is required" }, { status: 400 });
    const {purchaseOrderId,kind}=z.strictObject({
      purchaseOrderId:z.uuid(),kind:z.enum(["SUPPORTING_DOCUMENT","ORIGINAL_CUSTOMER_PO"]).default("SUPPORTING_DOCUMENT")
    }).parse({purchaseOrderId:form.get("purchaseOrderId"),kind:form.get("kind")??undefined});
    const po=await prisma.purchaseOrder.findFirst({where:{id:purchaseOrderId,softDeletedAt:null},select:{customerPoRef:{select:{id:true,kind:true}},status:true}});
    if(!po)return NextResponse.json({error:"Purchase order not found"},{status:404});
    const customerPoReferenceId=kind==="ORIGINAL_CUSTOMER_PO"?po.customerPoRef?.id:undefined;
    if(kind==="ORIGINAL_CUSTOMER_PO"&&(!customerPoReferenceId||po.customerPoRef?.kind!=="ORIGINAL"||po.status!=="DRAFT"))return NextResponse.json({error:"Select an original PO reference on an active draft."},{status:409});

    const doc = await storeAttachment({
      ctx,
      buffer: Buffer.from(await file.arrayBuffer()),
      declaredMime: file.type,
      originalFilename: file.name,
      purchaseOrderId,
      customerPoReferenceId,
      kind,
    });
    await logAudit({ actorId: ctx.id, action: "API_ATTACHMENT_UPLOAD", entityType: "DocumentAttachment", entityId: doc.id, ...requestMeta(request) });
    return NextResponse.json({ id: doc.id, sha256: doc.sha256, byteSize: doc.byteSize }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
