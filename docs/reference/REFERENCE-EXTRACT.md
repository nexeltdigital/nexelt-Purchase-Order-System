# Verbatim Extraction — `Purchase order generator.pdf`

Source file: `docs/reference/Purchase order generator.pdf`
4 pages, A4/Letter portrait (612 × 792 pt), Google Docs "Skia/PDF" render,
no images, no annotations, no embedded fonts other than Arial/Roboto.
Extracted with PyMuPDF 1.28.2. Text below is reproduced **verbatim**,
including the sample financial inconsistencies and wrapped fixed-width lines.
Do not treat sample totals as authoritative (see `docs/reference/REFERENCE-ANALYSIS.md`).

## Page 1

```
HTML
1) Nexelt PO to Vendor (Distributor) PO-[VND]-[YY]-[NNNNN]
Example: PO-RED-26-00418
● Increment [NNNNN] by +1 for every PO issued (across all customers and vendors, or
  per vendor—global sequence is safest).
● Do not reset [NNNNN] when adding a customer.
● Reset [NNNNN] to 00001 only when [YY] changes (e.g., PO-RED-27-00001).

================================================================================
                              PURCHASE ORDER
================================================================================

PO Number:      PO-RED-26-00418
PO Date:        31-Dec-2026
Delivery Due:   02-Jan-2027
Payment Terms:  Net 30
Currency:       INR

--------------------------------------------------------------------------------
BUYER (BILL TO)                               VENDOR (SUPPLIER)
Nexelt Digital Private Limited                Redington Limited
B-509, Titanium Heights,                      C/O. Proconnect Supply Chain
Solution Ltd
Opp. Vodafone House, Corporate Road,          No.79, Kilmudalambudu Panpakkam
Village,
Prahladnagar, Ahmedabad – 380015,             Gummidipundi, Thiruvallur District
Gujarat, India.                               Chennai - 601206, Tamilnadu, India.
Phone: +91 812 867 1233                       GST NO: 33AABCR0347P1ZA
GST NO: 24AAFCN8884R1ZF
--------------------------------------------------------------------------------

END CUSTOMER & ORDER REFERENCE
End Customer Name:      Acme Pvt Ltd
End Customer GSTIN:     [Customer GSTIN, if applicable]
Customer PO Ref:        INT-EMAIL-26-00418
Service / Platform:     Microsoft 365 (CSP)
Tenant / Account ID:    acme-corp.onmicrosoft.com
Order Action:           New Subscription / Annual Commitment
Domain:                 domain.com

--------------------------------------------------------------------------------
```

## Page 2

```
#   Item / Description                         SKU              Qty   Unit
Rate     Tax%    Amount
--------------------------------------------------------------------------------
1   Microsoft 365 Business Standard (domain.com) M365-BUS-STD-A    50   Seat
950.00   18.0%  47,500.00
    Term: 01-Jan-2027 to 31-Dec-2027 | Auto-renew: Off

                                                                 Subtotal:
47,500.45
                                                                 IGST/GST 18%:
8,550.56

-------------------------
                                                                 GRAND TOTAL:
56,050.56
--------------------------------------------------------------------------------

Amount in Words: Fifty-Six Thousand Fifty Rupees and Fifty Six Paise Only

This document is system generated and approved on system. Physical Signature is
not required.

================================================================================
```

## Page 3

```
HTML
2) Placeholder Customer PO (when real PO is not available) INT-[SRC]-[YY]-[NNNNN]
Examples:
● INT-EMAIL-26-00418
● INT-REN-26-00419
● INT-SO-26-00420
● Increment [NNNNN] by +1 per placeholder PO created (do not tie the counter to
  customer count).
● Adding a new customer does not change the format or jump the counter; just use the
  next available number.
● Reset [NNNNN] to 00001 only when [YY] changes.

================================================================================
                              PURCHASE ORDER
================================================================================

PO Number:      INT-EMAIL-26-00418
PO Date:        31-Dec-2026
Delivery Due:   31-Dec-2026
Payment Terms:  Net 30
Currency:       INR

--------------------------------------------------------------------------------
BUYER (BILL TO)                               VENDOR (SUPPLIER)
Nexelt Digital Private Limited                Acme Pvt Ltd
B-509, Titanium Heights,                      [Customer Address Line 1]
Opp. Vodafone House, Corporate Road,          [City, State, PIN]
Prahladnagar, Ahmedabad – 380015,             GSTIN: [Customer GSTIN, if
applicable]
Gujarat, India.                               Email: [Customer Billing / AP Email]
Phone: +91 812 867 1233
GST NO: 24AAFCN8884R1ZF
--------------------------------------------------------------------------------
#   Item / Description                         SKU              Qty   Unit
Rate     Tax%    Amount
--------------------------------------------------------------------------------
1   Microsoft 365 Business Standard (domain.com) M365-BUS-STD-A    50   Seat
950.00   18.0%  47,500.00
    Term: Annual | Auto-renew: Off

                                                                 Subtotal:
47,500.45
```

## Page 4

```
                                                                 IGST/GST 18%:
8,550.56

-------------------------
                                                                 GRAND TOTAL:
56,050.56
--------------------------------------------------------------------------------

Amount in Words: Fifty-Six Thousand Fifty Rupees and Fifty Six Paise Only

This document is system generated and approved on system. Physical Signature is
not required.

================================================================================
```

### Layout / Styling Observations (programmatic inspection)

- Content is fixed-width monospaced text (`RobotoMono-Regular`, 9 pt, `#37474f`)
  with red (`#c5221f`) used for sample line values/totals and green
  (`#188038`) for the heading "1) ..." / "2) ...".
- Horizontal rules are `=` (80 chars) and `-` (80 chars), rendered as text, not
  vector lines; only 2 drawings per page.
- The production PDF must upgrade this plain-text layout into a clean corporate
  A4 portrait layout while preserving **all** field labels, section order, and
  numbering formats shown above.
- Fixed-width wrapping in the vendor address of Page 1 ("C/O. Proconnect Supply Chain" /
  "Solution Ltd", "No.79, Kilmudalambudu Panpakkam" / "Village") is a column-width
  artifact. Interpreted address lines:
  - `C/O. Proconnect Supply Chain Solution Ltd`
  - `No.79, Kilmudalambudu Panpakkam Village`
  - `Gummidipundi, Thiruvallur District`
  - `Chennai - 601206, Tamilnadu, India.`
