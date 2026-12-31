# Phase 01 — Reference PDF Analysis & Ambiguity Register

Reference: `docs/reference/Purchase order generator.pdf` (4 pages)
Full verbatim text: `docs/reference/REFERENCE-EXTRACT.md`

## 1. Document Structure Overview

The PDF is a specification (not a finished design) containing **two generated PO
templates** plus numbering rules:

| ID | Document | Title in PDF | Number format | Actual example |
| --- | --- | --- | --- | --- |
| Type A | Nexelt PO to Vendor / Distributor | `PURCHASE ORDER` | `PO-[VND]-[YY]-[NNNNN]` | `PO-RED-26-00418` |
| Type B | Placeholder Customer PO | `PURCHASE ORDER` | `INT-[SRC]-[YY]-[NNNNN]` | `INT-EMAIL-26-00418`, `INT-REN-26-00419`, `INT-SO-26-00420` |

Both templates use the heading `PURCHASE ORDER`, the same PO information block,
two-party buyer/supplier columns, one item table with identical columns, a
financial summary, an amount-in-words line, and the same system-approval footer.
No company logo appears in the reference. No revision identifiers or watermarks
appear in the reference (both are required by the project brief).

## 2. Complete Field Inventory

### 2.1 Shared Header / PO Information (both templates)

| # | PDF Label | Example value | Source / rule |
| --- | --- | --- | --- |
| 1 | `PURCHASE ORDER` | — | Fixed document heading |
| 2 | `PO Number:` | `PO-RED-26-00418` / `INT-EMAIL-26-00418` | Server-allocated on issuance |
| 3 | `PO Date:` | `31-Dec-2026` | `DD-Mon-YYYY`, Asia/Kolkata business date |
| 4 | `Delivery Due:` | `02-Jan-2027` / `31-Dec-2026` | `DD-Mon-YYYY`; template-specific default |
| 5 | `Payment Terms:` | `Net 30` | Company/vendor default, editable |
| 6 | `Currency:` | `INR` | Company default `INR` |

### 2.2 Type A — Buyer & Supplier Columns

**BUYER (BILL TO)** — auto-populated from Company Master:
- Company name: `Nexelt Digital Private Limited`
- Address lines: `B-509, Titanium Heights,` / `Opp. Vodafone House, Corporate Road,` /
  `Prahladnagar, Ahmedabad – 380015,` / `Gujarat, India.`
- `Phone: +91 812 867 1233`
- `GST NO: 24AAFCN8884R1ZF`

**VENDOR (SUPPLIER)** — auto-populated from Vendor Master:
- Vendor name: `Redington Limited`
- Address lines: `C/O. Proconnect Supply Chain Solution Ltd`,
  `No.79, Kilmudalambudu Panpakkam Village`,
  `Gummidipundi, Thiruvallur District`, `Chennai - 601206, Tamilnadu, India.`
- `GST NO: 33AABCR0347P1ZA`
- Recommended master fields to capture from this example: vendor code `RED`,
  GSTIN `33AABCR0347P1ZA`, city `Chennai`, state `Tamilnadu`, state code `33`,
  PIN `601206`, country `India`.

### 2.3 Type A — END CUSTOMER & ORDER REFERENCE Section

| # | PDF Label | Example value |
| --- | --- | --- |
| 1 | `End Customer Name:` | `Acme Pvt Ltd` |
| 2 | `End Customer GSTIN:` | `[Customer GSTIN, if applicable]` |
| 3 | `Customer PO Ref:` | `INT-EMAIL-26-00418` |
| 4 | `Service / Platform:` | `Microsoft 365 (CSP)` |
| 5 | `Tenant / Account ID:` | `acme-corp.onmicrosoft.com` |
| 6 | `Order Action:` | `New Subscription / Annual Commitment` |
| 7 | `Domain:` | `domain.com` |

Note: The PDF populates `Customer PO Ref` with an internal placeholder PO number
(`INT-EMAIL-26-00418`). When a genuine customer-issued PO exists, the reference
must be the original customer PO number instead. Order Action in the PDF combines
two concepts (`New Subscription` + `Annual Commitment`); the brief defines a
configurable single-select action list initially containing: New Subscription,
Renewal, Additional Seats, Upgrade, Downgrade, Annual Commitment.

### 2.4 Type B — Buyer & Supplier Columns

**BUYER (BILL TO)** — identical Nexelt block as Type A.

**VENDOR (SUPPLIER)** — populated with **end customer** information:
- Customer name: `Acme Pvt Ltd`
- `[Customer Address Line 1]`
- `[City, State, PIN]`
- `GSTIN: [Customer GSTIN, if applicable]`
- `Email: [Customer Billing / AP Email]`

**Critical semantic ambiguity:** Nexelt is labeled BUYER and the end customer is
labeled VENDOR (SUPPLIER), which is the inverse of a genuine customer-issued PO.
The brief explicitly requires owner confirmation of this labeling (see §5.2).
The document must internally be classified as a **placeholder reference**, never
a genuine customer-issued PO.

### 2.5 Item Table (both templates)

Column headers (exact order):
`#` | `Item / Description` | `SKU` | `Qty` | `Unit` | `Rate` | `Tax%` | `Amount`

Sample row (both templates):
- `#`: `1`
- `Item / Description`: `Microsoft 365 Business Standard (domain.com)`
- `SKU`: `M365-BUS-STD-A`
- `Qty`: `50`
- `Unit`: `Seat`
- `Rate`: `950.00`
- `Tax%`: `18.0%`
- `Amount`: `47,500.00`

Second line under item (sub-line / metadata):
- Type A: `Term: 01-Jan-2027 to 31-Dec-2027 | Auto-renew: Off`
- Type B: `Term: Annual | Auto-renew: Off`

Additional line fields required by the brief (not all shown in PDF):
Subscription start date, subscription end date, subscription term, auto-renew
On/Off; plus serial number, description, SKU, quantity, unit, rate, tax %, amount.

### 2.6 Financial Summary & Footer (both templates)

- `Subtotal:` (PDF sample: `47,500.45` — incorrect)
- `IGST/GST 18%:` (PDF sample: `8,550.56` — incorrect)
- `GRAND TOTAL:` (PDF sample: `56,050.56` — incorrect)
- `Amount in Words: Fifty-Six Thousand Fifty Rupees and Fifty Six Paise Only`
- `This document is system generated and approved on system. Physical Signature is not required.`
  → **Display only after system approval** (brief §7 Type A footer).

### 2.7 Numbering Rules Stated in PDF

- Type A: increment `[NNNNN]` by +1 for every PO **issued**; global sequence
  "safest" (shared across all customers and vendors); do not reset on adding a
  customer; reset to `00001` only when `[YY]` changes (e.g. `PO-RED-27-00001`).
- Type B: increment `[NNNNN]` by +1 per placeholder PO **created**; not tied to
  customer count; adding a customer does not change format or jump counter;
  reset to `00001` only when `[YY]` changes.
- `[VND]` example `RED`; `[SRC]` initial values `EMAIL`, `REN`, `SO`.
- `[YY]` is two-digit calendar year (brief specifies Asia/Kolkata calendar year,
  not Indian financial year).

## 3. Financial Discrepancy Analysis (Confirmed)

PDF sample values are internally inconsistent and **must not be reproduced**:

| Calculation | Correct value | PDF value | Error |
| --- | --- | --- | --- |
| `50 × 950.00` (line amount & subtotal) | `47,500.00` | `47,500.45` | +0.45 |
| `47,500.00 × 18%` (GST) | `8,550.00` | `8,550.56` | +0.56 (and 18% of 47,500.45 = 8,550.08, not .56) |
| `47,500.00 + 8,550.00` (Grand Total) | `56,050.00` | `56,050.56` | +0.56 |
| `47,500.45 + 8,550.56` (if using PDF subtotal/GST) | `56,051.01` | `56,050.56` | -0.45 |

Authoritative implementation values (per brief §10):
**Subtotal `47,500.00`, GST `8,550.00`, Grand Total `56,050.00`,
Amount in Words: "Fifty-Six Thousand Fifty Rupees Only"** (or
"…and Fifty-Six Paise Only" only when paise ≠ 00, per agreed wording policy).

## 4. Proposed Customer-to-Distributor Workflow (Derived from PDF + Brief)

1. End customer is selected/created with billing, GSTIN, tenant/domain, AP email.
2. Check availability of an **original customer-issued PO**:
   - **Available:** record original PO number & date, securely store the uploaded
     original PDF, link it as the `CustomerPOReference` to the distributor PO.
     No internal placeholder number is allocated.
   - **Not available:** select source `EMAIL` / `REN` / `SO`, add source reference
     and notes, and create an **internal placeholder PO** (`INT-[SRC]-[YY]-[NNNNN]`)
     that is linked as the `CustomerPOReference` of the distributor PO.
3. Select distributor/vendor (e.g., `RED` — Redington Limited).
4. Enter PO info (PO date, delivery due, payment terms, currency) plus end
   customer & order reference (tenant/account ID, service/platform, order action, domain).
5. Add one or multiple line items with SKU, quantity, unit, rates, GST%,
   subscription dates/term and auto-renew. **Distributor-side rates and
   customer-placeholder rates are maintained independently** and are only copied
   as editable defaults, never forced to be equal.
6. Server computes line amounts, subtotal, GST, grand total, amount in words
   using decimal arithmetic and the validated tax treatment.
7. Preview both documents (draft watermark on previews).
8. Save as Draft or Submit for Approval.
9. Master Admin approves → **issuance transaction**: allocate official numbers
   from the sequence family (Type A always; Type B if placeholder required),
   persist immutable snapshots, revision 01, approval record, audit entries.
10. Generate final A4 PDFs server-side into private off-site object storage
    with SHA-256 checksum. If generation fails, mark document `PENDING`/`FAILED`
    and retry idempotently without re-issuing or consuming a new number.
11. Authorized users download, print, or email issued documents; downloads are
    audited. Corrections create `Rev 02` etc. with new PDF; originals stay intact.

## 5. Ambiguities & Confirmations Required Before Implementation

These are **blocking approvals** for Phase 01 per the brief §30. Owner decisions
must be recorded in `docs/PHASE-STATUS.md` before Phase 02+ begins.

### 5.1 Initial Live PO Sequence Numbers (BLOCKING)
- What is the **last used number in 2026** (and any earlier active year) for
  `PO-[VND]-[YY]-[NNNNN]` and `INT-[SRC]-[YY]-[NNNNN]`?
- `00418` in the PDF is an example, not confirmed as live.
- Required: explicit last-used numeric value (or `00000` for a clean start) for
  each family, plus confirmation whether existing manual POs must be imported
  (which would reserve their numbers without modifying them).
- Impact: affects `NumberSequence` seed configuration (Phase 06) and data
  integrity; never guess.

### 5.2 Internal Placeholder Buyer/Supplier Labeling (BLOCKING)
- The PDF places `Nexelt Digital Private Limited` under `BUYER (BILL TO)` and
  the end customer under `VENDOR (SUPPLIER)` on Type B.
- Options:
  - **(A) Follow PDF literally** (same column labels, customer in supplier
    column) plus an explicit visible banner: "INTERNAL PLACEHOLDER REFERENCE —
    NOT A CUSTOMER-ISSUED PURCHASE ORDER".
  - **(B) Keep positions but relabel** to `ISSUED BY (NEXELT)` /
    `REFERENCE PARTY (END CUSTOMER)` with the same banner.
  - **(C) Semantically correct customer-issued layout** (`BUYER`: customer,
    `VENDOR`: Nexelt) — deviates from the PDF.
- Recommendation: **Option A** for PDF layout fidelity to the reference, with
  the mandatory non-genuine-PO disclosure banner and internal `PLACEHOLDER`
  classification. Confirm before finalizing the template in Phase 08.

### 5.3 Official Number Allocation Event (BLOCKING)
- PDF states Type A increments "for every PO issued" and Type B increments
  "per placeholder PO created"; brief §9 mandates allocation at **issuance**
  within the issuance transaction, and asks to confirm if placeholder numbering
  is intended earlier.
- Options:
  - **(A) Both families allocate at approval/issuance** (recommended; drafts use
    UUIDs; cancelled drafts consume no number).
  - **(B) Type A at issuance, Type B at placeholder creation** (PDF literal;
    cancelled/deleted placeholders must still never reuse numbers).
- Confirm exact event, and whether cancellation of an issued document reserves
  its number (brief says yes — never reuse).

### 5.4 Approval Requirements (BLOCKING)
- Who may approve? Recommended: **Master Admin only** for both Type A and Type B.
- Is creator self-approval allowed? Recommended: **no** (second Master Admin
  required) or explicitly allow if only one admin exists.
- Are approval thresholds or role-specific approvals required? None stated in PDF.
- Confirm whether the system-approval footer appears on **both** templates only
  after approval (brief §7 specifies Type A explicitly; PDF shows it on both).

### 5.5 Customer-Side vs Distributor-Side Pricing (BLOCKING)
- PDF uses identical `950.00` on both templates. Brief states values must be
  independently editable, not assumed equal, and customer-side pricing must not
  be exposed on a distributor PO unless explicitly required.
- Confirm:
  1. Two separate line-item rate sets: `distributor` (Type A) and `customer`
     (Type B placeholder), each with independent GST%, totals, amount in words.
  2. Type A PDF displays **only distributor rates** (recommended).
  3. Financial dashboards/reports use **vendor PO totals** for company PO value
     and track placeholder totals separately (never summed together).
  4. Which side's pricing is "authoritative" for customer billing communication
     (informational only — no invoicing module in scope).

### 5.6 Off-Site Backup Destination (BLOCKING — external paid service)
- Which independent private storage account will host encrypted backups and
  private PO documents (outside the Hostinger production account)?
- Required capabilities: S3-compatible API, server-side encryption, object
  versioning, immutable/append-only retention (Object Lock or equivalent),
  separate credentials with **no delete permission** for the production app.
- Candidate providers: Backblaze B2, Wasabi, AWS S3 (with Object Lock),
  or another owner-approved independent account. Cost approval required.
- If unavailable, document the limitation and evaluate MySQL-backed private
  document storage with size caps + independently protected off-site DB dumps;
  **never** silently use temporary local storage.

### 5.7 Additional Clarifications (non-blocking defaults proposed)
| Topic | Proposed default | Confirm? |
| --- | --- | --- |
| GST vs IGST / CGST / SGST | Determine from validated place-of-supply + state codes; label dynamically (`IGST 18%` inter-state, `CGST 9% + SGST 9%` intra-state, `GST 18%` if unknown); no assumption from vendor address alone | Yes |
| Term line format | Type A: `Term: DD-Mon-YYYY to DD-Mon-YYYY \| Auto-renew: On/Off`; Type B: `Term: <term> (DD-Mon-YYYY to DD-Mon-YYYY) \| Auto-renew: On/Off` | Yes |
| Delivery Due defaults | Type A: PO Date + 2 days; Type B: PO Date (both editable) | Yes |
| Amount in words wording | `"<Words> Rupees and <Words> Paise Only"` when paise > 0; `"<Words> Rupees Only"` when paise = 0 | Yes |
| Company logo | None in reference; admin may upload PNG/SVG (validated) in Phase 03/13 | Yes |
| PDF email delivery | SMTP provider credentials supplied by owner; send signed/authorized link or attachment | Yes |
| Order actions | Configurable list seeded with the 6 brief defaults | No (configurable) |
| `[SRC]` codes | Seeded with `EMAIL`, `REN`, `SO`; configurable by Master Admin | No (configurable) |

## 6. Reference Fidelity Checklist (Phase 08 Acceptance Criteria)

- [ ] A4 portrait, corporate layout derived from reference section order.
- [ ] Exact PO number formats and date format `DD-Mon-YYYY`.
- [ ] All Type A fields including `END CUSTOMER & ORDER REFERENCE` block.
- [ ] All Type B fields including customer billing/AP email.
- [ ] All 8 item table columns and the Term/Auto-renew sub-line.
- [ ] Correct financial values (never the PDF's inconsistent sample totals).
- [ ] Amount in words using Indian numbering and rupees/paise.
- [ ] System-approval footer only on approved/issued documents.
- [ ] Draft watermark on previews; cancellation indicated in app without
      altering archived PDF; revision labels `Rev 01`, `Rev 02`, ….
- [ ] Multi-page support with repeated table headers and no clipping/overlap.
