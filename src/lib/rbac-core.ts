export type RoleCode = "MASTER_ADMIN" | "PO_STAFF" | "VIEWER";

export const PERMISSIONS = {
  VIEW: "po.view",
  CREATE_PO: "po.create",
  EDIT_DRAFT: "po.edit_draft",
  SUBMIT_PO: "po.submit",
  UPLOAD_DOCUMENT: "document.upload",
  DOWNLOAD_DOCUMENT: "document.download",
  APPROVE_PO: "po.approve",
  CANCEL_PO: "po.cancel",
  REVISE_PO: "po.revise",
  MANAGE_CUSTOMERS: "master.customers.manage",
  MANAGE_VENDORS: "master.vendors.manage",
  MANAGE_PRODUCTS: "master.products.manage",
  MANAGE_USERS: "admin.users.manage",
  MANAGE_COMPANY: "admin.company.manage",
  MANAGE_NUMBERING: "admin.numbering.manage",
  VIEW_AUDIT: "admin.audit.view",
  MANAGE_BACKUP: "admin.backup.manage",
  EXPORT_REPORTS: "reports.export",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const ROLE_PERMISSIONS: Record<RoleCode, readonly PermissionCode[]> = {
  MASTER_ADMIN: Object.values(PERMISSIONS),
  PO_STAFF: [
    PERMISSIONS.VIEW,
    PERMISSIONS.CREATE_PO,
    PERMISSIONS.EDIT_DRAFT,
    PERMISSIONS.SUBMIT_PO,
    PERMISSIONS.UPLOAD_DOCUMENT,
    PERMISSIONS.DOWNLOAD_DOCUMENT,
    PERMISSIONS.MANAGE_CUSTOMERS,
    PERMISSIONS.MANAGE_VENDORS,
    PERMISSIONS.MANAGE_PRODUCTS,
    PERMISSIONS.EXPORT_REPORTS,
  ],
  VIEWER: [PERMISSIONS.VIEW, PERMISSIONS.DOWNLOAD_DOCUMENT],
};

export function permissionsForRoles(roles: readonly string[]): Set<PermissionCode> {
  const out = new Set<PermissionCode>();
  for (const r of roles) {
    for (const p of ROLE_PERMISSIONS[r as RoleCode] ?? []) out.add(p);
  }
  return out;
}

export interface AuthContext {
  id: string;
  email: string;
  name: string;
  roles: RoleCode[];
  permissions: Set<PermissionCode>;
}

export class AuthorizationError extends Error {
  constructor(public readonly status: 401 | 403, message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}
