"use client";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Alert,
  Badge,
  Card,
  CardContent,
  DataTable,
  Input,
  Label,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui/primitives";

const fields = {
  customers: [
    "name",
    "gstin",
    "addressLine1",
    "addressLine2",
    "city",
    "state",
    "pinCode",
    "country",
    "phone",
    "billingEmail",
    "domain",
    "tenantAccountId",
    "notes",
  ],
  vendors: [
    "name",
    "gstin",
    "addressLine1",
    "addressLine2",
    "city",
    "state",
    "pinCode",
    "country",
    "phone",
    "email",
    "defaultPaymentTerms",
    "notes",
  ],
  products: [
    "sku",
    "name",
    "description",
    "servicePlatform",
    "defaultUnit",
    "defaultPurchaseRate",
    "defaultGstRate",
    "subscriptionType",
  ],
  users: ["name", "email", "role", "password"],
  company: [
    "name",
    "addressLines",
    "city",
    "state",
    "stateCode",
    "pinCode",
    "country",
    "phone",
    "gstin",
    "defaultCurrency",
    "defaultPaymentTerms",
    "pdfFooterText",
  ],
};
type Entity = keyof typeof fields;
const required: Record<Entity, string[]> = {
  customers: ["name", "addressLine1", "city", "state", "country"],
  vendors: ["name", "gstin", "addressLine1", "city", "state", "country", "defaultPaymentTerms"],
  products: ["sku", "name", "servicePlatform", "defaultUnit", "defaultPurchaseRate", "defaultGstRate"],
  users: fields.users,
  company: fields.company.filter((k) => k !== "pdfFooterText"),
};
const singular = { customers: "Customer", vendors: "Vendor", products: "Product", users: "User", company: "Company" };
const defaults: Record<string, string> = {
  country: "India",
  defaultCurrency: "INR",
  defaultPaymentTerms: "Net 30",
  defaultUnit: "Seat",
  defaultPurchaseRate: "0.00",
  defaultGstRate: "18.00",
  role: "PO_STAFF",
  isActive: "true",
};
const names: Record<string, string> = {
  sku: "SKU",
  gstin: "GSTIN",
  stateCode: "State code (2 digits)",
  pinCode: "PIN code",
  apEmail: "Accounts payable email",
  tenantAccountId: "Tenant / Account ID",
  defaultGstRate: "Default GST rate (%)",
  defaultPurchaseRate: "Default purchase rate",
  addressLines: "Address lines (one per line)",
  pdfFooterText: "Approved PDF footer",
  password: "Password (12+ characters)",
  addressLine1: "Address line 1",
  addressLine2: "Address line 2",
  addressLine3: "Address line 3",
};
function label(key: string) {
  return names[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}
type Row = Record<string, unknown> & {
  id: string;
  name: string;
  isActive: boolean;
  archivedAt?: string;
  roles?: { role: { code: string } }[];
};
type Values = Record<string, string>;
function values(entity: Entity, row?: Row) {
  const form: Values = {};
  for (const k of fields[entity]) form[k] = row ? String(row[k] ?? "") : (defaults[k] ?? "");
  if (row?.roles) form.role = row.roles.map((r) => r.role.code).join(", ");
  if (Array.isArray(row?.addressLines)) form.addressLines = row.addressLines.join("\n");
  form.isActive = String(row?.isActive ?? true);
  return form;
}

export function MastersManager({ entity, title, canManage }: { entity: Entity; title: string; canManage: boolean }) {
  const company = entity === "company",
    users = entity === "users";
  const path = company ? "/api/admin/settings" : users ? "/api/admin/users" : "/api/masters/" + entity;
  const [rows, setRows] = useState<Row[]>([]),
    [total, setTotal] = useState(0),
    [self, setSelf] = useState("");
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [page, setPage] = useState(1),
    [version, reload] = useState(0);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [issues, setIssues] = useState<Values>({});
  const [mode, setMode] = useState<"new" | "edit" | "view" | null>(null),
    [current, setCurrent] = useState<Row>(),
    [form, setForm] = useState<Values>({});
  const pages = Math.max(1, Math.ceil(total / 20));
  const view = mode === "view";
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const params = new URLSearchParams({ q: query, status: filter, page: String(page) });
          const res = await fetch(company ? path : path + "?" + params, {
            signal: controller.signal,
            cache: "no-store",
          });
          const data = await res.json();
          if (!res.ok) throw new Error();
          if (controller.signal.aborted) return;
          if (company) {
            setCurrent(data.company ?? undefined);
            setForm(values(entity, data.company ?? undefined));
            setMode(data.company ? "view" : "new");
          } else {
            setRows(data.items);
            setTotal(data.total);
            setSelf(data.self ?? "");
            if (!data.items.length && page > 1) setPage(Math.max(1, Math.ceil(data.total / 20)));
          }
        } catch {
          if (!controller.signal.aborted) {
            setRows([]);
            setError("Unable to load records. Check your connection and sign-in, then refresh.");
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      query ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [company, entity, filter, page, path, query, version]);

  function open(next: typeof mode, row?: Row) {
    setSuccess("");
    setError("");
    setIssues({});
    setCurrent(row);
    setForm(values(entity, row));
    setMode(next);
    window.scrollTo({ top: 0 });
  }
  async function save(row?: Row, action?: string) {
    if (lock.current) return;
    if (
      action === "archive" &&
      !window.confirm("Archive " + row?.name + "? This disables the record and preserves existing orders.")
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    setIssues({});
    setSuccess("");
    try {
      const body: Record<string, unknown> = {};
      if (!action) {
        for (const k of fields[entity]) {
          if (row && (k === "password" || (k === "role" && row.roles?.length !== 1))) continue;
          body[k] = form[k] ?? "";
        }
        if (company)
          body.addressLines = form.addressLines
            ?.split("\n")
            .map((v) => v.trim())
            .filter(Boolean);
        else if (!row) body.isActive = form.isActive === "true";
      }
      const payload = company ? { section: "company", data: body } : row ? { id: row.id, ...body, action } : body;
      const res = await fetch(path, {
        method: row || company ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const errors: Values = {};
        for (const issue of data.issues ?? []) {
          const key = issue.path[0];
          if (key) errors[key] = issue.message;
          for (const nested of issue.errors?.flat() ?? [])
            if (nested.path[0] in form) errors[nested.path[0]] = nested.message;
        }
        if (res.status === 409 && !action && (users || entity === "products"))
          errors[users ? "email" : "sku"] = data.error;
        setIssues(errors);
        setError(
          Object.keys(errors).length
            ? "Check the highlighted fields."
            : (data.error ?? "Save failed. Check the form and try again."),
        );
        window.scrollTo({ top: 0 });
        return;
      }
      setSuccess(singular[entity] + " " + (action ? action + "d" : "saved") + ".");
      setMode(null);
      setForm({});
      setCurrent(undefined);
      if (!action) {
        setFilter("all");
        setQuery(row && !company ? String(data.name) : "");
        setPage(1);
      }
      setLoading(true);
      reload((n) => n + 1);
      window.scrollTo({ top: 0 });
    } catch {
      setError("Could not confirm the save. Check your connection and refresh the list before retrying.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={
          company
            ? "Company details apply to newly issued documents."
            : users
              ? "Manage workspace access and roles."
              : "Archiving preserves existing orders and documents."
        }
        actions={
          canManage && !company && !mode ? (
            <Button onClick={() => open("new")}>Add {singular[entity]}</Button>
          ) : undefined
        }
      />
      {error && (
        <div role="alert">
          <Alert tone="red">{error}</Alert>
        </div>
      )}
      {success && (
        <div role="status">
          <Alert tone="green">{success}</Alert>
        </div>
      )}
      {mode && (
        <Card>
          <CardContent className="pt-5">
            <h2 className="mb-4 font-semibold">
              {view ? "View" : current ? "Edit" : "New"} {singular[entity]}{" "}
              {String(current?.customerCode ?? current?.vendorCode ?? "")}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!view) void save(current);
              }}
              className={entity === "products" ? "grid gap-4 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}
            >
              {fields[entity]
                .filter((k) => k !== "password" || mode === "new")
                .map((k) => {
                  const id = (company ? "company-" : users ? "user-" : "master-") + k;
                  const props = {
                    id,
                    required: required[entity].includes(k),
                    value: form[k] ?? "",
                    disabled: view || busy,
                    "aria-invalid": !!issues[k],
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
                      setForm({ ...form, [k]: e.target.value }),
                  };
                  return (
                    <div key={k}>
                      <Label htmlFor={id} required={props.required && !view}>
                        {label(k)}
                      </Label>
                      {k === "role" && (!current || current.roles?.length === 1) ? (
                        <Select {...props} disabled={props.disabled || current?.id === self}>
                          <option value="MASTER_ADMIN">Master Admin</option>
                          <option value="PO_STAFF">PO Staff</option>
                          <option value="VIEWER">Viewer</option>
                        </Select>
                      ) : ["description", "notes", "addressLines", "pdfFooterText"].includes(k) ? (
                        <Textarea {...props} />
                      ) : (
                        <Input
                          {...props}
                          disabled={props.disabled || k === "role"}
                          type={k === "password" ? "password" : k.toLowerCase().endsWith("email") ? "email" : "text"}
                          autoComplete={k === "password" ? "new-password" : "off"}
                        />
                      )}
                      {issues[k] && (
                        <p role="alert" className="text-xs text-danger">
                          {issues[k]}
                        </p>
                      )}
                    </div>
                  );
                })}
              {!company && mode === "new" && (
                <div>
                  <Label htmlFor="active">Status</Label>
                  <Select
                    id="active"
                    disabled={busy}
                    value={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.value })}
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </Select>
                </div>
              )}
              <div className="col-span-full flex gap-2">
                {!view && (
                  <Button type="submit" disabled={busy}>
                    {busy ? "Saving..." : "Save"}
                  </Button>
                )}
                {view && canManage && !current?.archivedAt && (
                  <Button type="button" onClick={() => open("edit", current)}>
                    Edit
                  </Button>
                )}
                {!(view && company) && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => (company ? open(current ? "view" : "new", current) : open(null))}
                  >
                    {view ? "Close" : "Cancel"}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      {company ? (
        loading && <p>Loading…</p>
      ) : (
        <Card>
          <CardContent className="space-y-4 pt-4">
            <div className="flex gap-3">
              <Input
                aria-label="Search"
                placeholder="Search records"
                maxLength={191}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
              <Select
                aria-label="Filter by status"
                className="max-w-48"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All current</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
            <DataTable
              headers={[
                users ? "Email" : "Code",
                "Name",
                users ? "Roles / Last login" : "Details",
                "Status",
                "Actions",
              ]}
            >
              {loading || !rows.length ? (
                <tr>
                  <td colSpan={5} className="p-6">
                    {loading ? "Loading…" : "No matching records."}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3">{String(r.customerCode ?? r.vendorCode ?? r.sku ?? r.email)}</td>
                    <td className="p-3">{r.name}</td>
                    <td className="p-3 text-xs">
                      {users
                        ? r.roles?.map((x) => x.role.code).join(", ") +
                          " · " +
                          String(r.lastLoginAt ?? "Never").slice(0, 16)
                        : String(r.gstin ?? r.servicePlatform ?? r.city ?? "")}
                    </td>
                    <td>
                      <Badge tone={r.isActive ? "green" : "red"}>
                        {r.archivedAt ? "Archived" : r.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="p-2">
                      <fieldset disabled={busy || !!mode} className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" onClick={() => open("view", r)}>
                          View
                        </Button>
                        {canManage &&
                          (r.archivedAt ? (
                            <Button size="sm" onClick={() => save(r, "restore")}>
                              Restore
                            </Button>
                          ) : (
                            <>
                              <Button size="sm" variant="outline" onClick={() => open("edit", r)}>
                                Edit
                              </Button>
                              {r.id !== self && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => save(r, r.isActive ? "deactivate" : "activate")}
                                  >
                                    {r.isActive ? "Deactivate" : "Activate"}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => save(r, "archive")}>
                                    Archive
                                  </Button>
                                </>
                              )}
                            </>
                          ))}
                      </fieldset>
                    </td>
                  </tr>
                ))
              )}
            </DataTable>
            <div className="flex items-center gap-3 text-sm">
              <Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              {total} records · Page {page} of {pages}
              <Button variant="outline" disabled={loading || page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
