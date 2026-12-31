# PO Numbering

## Formats (verbatim from `docs/reference/REFERENCE-EXTRACT.md`)
| Family | Format | Examples |
| --- | --- | --- |
| Vendor PO (to distributor) | `PO-[VND]-[YY]-[NNNNN]` | `PO-RED-26-00418` |
| Internal placeholder customer PO | `INT-[SRC]-[YY]-[NNNNN]` | `INT-EMAIL-26-00418`, `INT-REN-26-00419`, `INT-SO-26-00420` |

- `[VND]` = vendor/distributor short code; `[SRC]` = placeholder source
  (`EMAIL`, `REN`, `SO`, or configurable `OrderAction.sourceCode`).
- `[YY]` = 2-digit **calendar year in `Asia/Kolkata`**; resets to `00001` only when the
  year changes (e.g. `PO-RED-27-00001` at 2027-01-01 00:00 IST).
- `[NNNNN]` = 5-digit zero-padded **global per-family yearly sequence** (independent
  vendor and internal counters; not tied to customer count or row counts).

## Allocation Engine (`src/lib/numbering.ts`)
- `NumberSequence` rows keyed by `(family, year)` with `lastValue` and `version`.
- `allocatePoNumber(tx, { family, code, at })` performs an atomic conditional `UPDATE`
  (`WHERE lastValue = expected`), retrying on deadlock/unique collision (`P2002`, `P2034`,
  MySQL 1213/1205/1062). Never reuses a cancelled or issued number.
- Configurable initial start values via `SystemSetting` keys
  `po_numbering.vendor_start_value` / `po_numbering.internal_start_value`
  (default 0 → first `00001`; never assume `00418`). Start values apply only before any
  allocation in that year; counters are never reset or decreased.
- Allocation happens server-side inside the same transaction that persists the immutable
  issued snapshot (`approveAndIssuePo`); both vendor and internal placeholder numbers are
  allocated at approval/issuance.

## Prohibitions
No frontend numbering, no allocation from row counts, no number modification, no reuse,
no counter reset within a year.
