# Asset Management Pack (`packs/assets`, prefix `as_`)

A standalone pack for tracking physical and IT assets through their whole life: register, tag, assign, move, maintain, audit, depreciate (via accounting), dispose. Works alone; integrates with HRMS (custody), Accounting (fixed-asset books) and Tasks (work orders) only through events.

## 1. Scope and tiers

| Area | Capabilities | Tier / entitlement |
|---|---|---|
| Register | categories with custom fields, asset master, components (parent/child), documents, photos, bulk import | `assets` (MVP), `assets.count` limit |
| Locations | site → building → floor → room hierarchy, geo coordinates, location managers | MVP |
| **Tagging** | opaque tag IDs with check digit; Code128 / QR / DataMatrix; label templates; PDF sheets and thermal (ZPL) printing; **RFID/NFC** (EPC encoding, reader adapters); tag lifecycle and re-tagging | `assets.tagging` (MVP), `assets.rfid` (Business) |
| Scanning | PWA camera scanning, bulk scan, offline queue, quick actions | MVP |
| Custody | assign to employee / department / location / project; check-in/out with due dates; acknowledgements; transfers (incl. inter-entity with approval) | MVP |
| Maintenance | preventive plans (time, usage, meter), work orders, parts, labour, vendors, AMC, downtime | `assets.maintenance` (Growth) |
| Physical verification | audit campaigns, scan sessions, found/missing/misplaced/unexpected, approved adjustments | `assets.audit` (Growth) |
| Finance link | capitalisation, book value read model, disposal gain/loss through accounting | Growth (needs `accounting`) |
| Coverage | warranty, insurance, leases, AMC contracts, claims | Growth |
| Consumables | spare parts stock, reorder, issue to work orders | Business |
| IT assets | software licences, seat compliance, discovery import | `assets.it` (Business) |
| Reports | register, utilisation, TCO, maintenance backlog, audit variance | MVP basic |

## 2. Lifecycle

```text
requested → ordered → received → in_store ⇄ in_use ⇄ under_maintenance
                                     │         │
                                     └──── lost / stolen ──▶ (found → in_store)
in_store / in_use / under_maintenance ──▶ retired ──▶ disposed (terminal, read-only)
```
Transitions only through `AssetLifecycleService.transition()`; each writes `as_asset_history` and emits an outbox event.

## 3. Schema (tenant templates)

```text
as_categories(id, parent_id, name, code, custom_schema jsonb, tag_template_id, depreciation_profile_ref, requires_wipe_cert bool, is_it bool)
as_locations(id, parent_id, kind enum(site|building|floor|room|area), name, code, geo jsonb, manager_member_id, timezone)
as_assets(id, asset_no text UNIQUE, category_id, name, make, model, serial_no, status, condition enum(new|good|fair|poor|broken),
          location_id, custodian_type enum(employee|department|location|project|none), custodian_ref, parent_asset_id NULL,
          purchase_date date, purchase_cost bigint, currency, vendor_ref, invoice_ref, warranty_until date,
          capitalised bool, accounting_asset_ref NULL, custom jsonb, photo_file_ids uuid[], + audit cols)
as_asset_history(id, asset_id, at, actor_id, change_type, from jsonb, to jsonb, change_group)          -- append-only
as_tags(id, tag_code text UNIQUE, asset_id NULL, symbology enum(code128|qr|datamatrix|rfid_epc|nfc), epc_hex NULL,
        status enum(issued|attached|damaged|void|replaced), version int, printed_at, attached_at, voided_reason)
as_label_templates(id, name, size_mm jsonb, layout jsonb, printer_kind enum(pdf_sheet|zpl))
as_assignments(id, asset_id, custodian_type, custodian_ref, assigned_at, due_at NULL, returned_at NULL,
               condition_out, condition_in, ack_at, notes)   PARTIAL UNIQUE(asset_id) WHERE returned_at IS NULL
as_transfers(id, asset_id, from_location_id, to_location_id, from_entity_ref, to_entity_ref, status, approval_id, at)
as_maintenance_plans(id, asset_id|category_id, trigger enum(time|usage|meter), interval jsonb, checklist jsonb, vendor_ref, calendar_ref)
as_meter_readings(id, asset_id, meter, value numeric(18,4), read_at)
as_work_orders(id, asset_id, plan_id NULL, kind enum(preventive|corrective|inspection), status, priority, requested_by, assigned_to,
               scheduled_for, started_at, completed_at, downtime_min int, labour_cost bigint, parts_cost bigint, vendor_cost bigint, currency, task_ref NULL)
as_audits(id, name, scope jsonb, status enum(draft|in_progress|reconciling|closed), starts_on, ends_on)
as_audit_scans(id, audit_id, tag_code, asset_id NULL, scanned_location_id, scanned_by, scanned_at, result enum(found|misplaced|unexpected))
as_audit_results(audit_id, asset_id, result enum(found|missing|misplaced|unexpected), adjustment_status)
as_coverages(id, asset_id, kind enum(warranty|insurance|amc|lease), provider, policy_no, starts_on, ends_on, cost bigint, currency, terms jsonb)
as_disposals(id, asset_id, method enum(sale|scrap|donation|trade_in|write_off), proceeds bigint, currency, approved_by, disposed_on, wipe_cert_file_id NULL)
as_consumables(id, name, unit, qty_on_hand numeric(18,4), reorder_level numeric(18,4), unit_cost bigint, currency)
as_licences(id, product, vendor, seats int, assigned int, expires_on, cost bigint, currency)
```

## 4. Tagging rules

- `tag_code` = `<tenant-scoped prefix><base32 random 10 chars><Luhn mod N check char>` — non-sequential, non-guessable, no tenant ID inside.
- Scan URL `https://<tenant-domain>/a/<tag_code>` resolves only for authenticated users with `assets.read`; unauthenticated scans show a neutral "asset tag" page with a contact action (configurable).
- Re-tagging voids the old tag (`status=void`, reason) and issues `version+1`; history kept.
- RFID: EPC encoded from tag code (GRAI/GIAI-style layout configurable), written via `RfidReaderPort`; bulk inventory reads feed audit scan sessions.
- Labels rendered by `libs/labels`; printers via `LabelPrinterPort` (`pdf-sheet`, `zpl`, `fake`).

## 5. Integrations (events only)

| Event | Producer → Consumer | Effect |
|---|---|---|
| `asset.assigned` / `asset.returned` | assets → hrms | Employee asset list; settlement recoveries for unreturned items |
| `hr.employee.separated` | hrms → assets | Open return tasks for all custodial assets |
| `asset.capitalised` | assets → accounting | Create fixed-asset record (book + tax books); returns `acct.asset.capitalised` with ref |
| `asset.disposed` | assets → accounting | Disposal voucher; gain/loss = proceeds − carrying amount |
| `asset.transferred` (inter-entity) | assets → accounting | Inter-company transfer entries |
| `asset.workorder.created` | assets → tasks | Optional task in a maintenance project |

## 6. Permissions

`assets.read`, `assets.write`, `assets.tag.print`, `assets.assign`, `assets.transfer.approve`, `assets.maintenance.manage`, `assets.audit.run`, `assets.audit.approve`, `assets.dispose`, `assets.report.read`, `assets.admin`. Roles: Asset Manager, Location Manager, Technician, Auditor, Employee (own assets, acknowledge, report issue).

## 7. Calculations

```text
TCO            = purchase_cost + Σ work-order costs + Σ coverage costs + Σ licence costs − disposal proceeds
Utilisation %  = in_use_days / (days_in_period − maintenance_days) × 100
MTBF           = operating_time / number_of_failures         MTTR = Σ repair_time / number_of_repairs
Downtime       = business minutes (libs/time) between work-order start and completion
Next PM due    = time: last_done + interval (calendar-aware) ; meter: last_reading_at_service + interval_units
Audit accuracy = found / (found + missing + misplaced) × 100
```
All money via `libs/money`; utilisation and reliability metrics are not money and use `Rational` → display rounding only.
