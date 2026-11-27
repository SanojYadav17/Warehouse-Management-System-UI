# BayGrid WMS — Design & Engineering Decisions

## 1. Interpretation of the Brief

The warehouse is modeled as a fixed **5×5 coordinate grid** (`A1`–`E5`):

- **`A1` (Transfer Point)**: Transient entry/exit dock. Loading a pallet represents palletization at `A1` followed by shuttle transfer into one of the 24 storage bays. Unloading returns the pallet from its storage bay to `A1` and removes it from active stock immediately without a separate tray-clear step.
- **24 Storage Bays (`A2`–`A5`, `B1`–`E5`)**: Each bay holds at most one pallet at a time, enforced both in application logic and via a database `OneToOneField` (`Pallet.location`).
- **Single Shuttle (`SH-01`)**: Stored in the `Shuttle` table (`identifier`, `status`, `battery_percentage`, `updated_at`) and exposed read-only to all authenticated users.

## 2. Architecture & Data Model

- **Frontend (`wms-ui`)**: React 19 + TypeScript + Vite SPA communicating over JSON + DRF `TokenAuthentication`. Uses native HTML `<dialog>` for modals, semantic `<table>` with `@container` stacked cards on narrow screens, and 3-second visibility-aware polling on the Floor Map so changes across sessions appear within the 5-second target.
- **Backend (`wms-api`)**: Django + Django REST Framework with five core models in `warehouse/models.py`:
  - `UserProfile` (1:1 with `auth.User`): Stores `role` (`admin`, `auditor`, `technician`).
  - `Location`: 25 grid coordinates (`code`, `column`, `row`, `is_transfer_point`).
  - `Pallet`: Active stocked pallets (`pallet_number` unique, `barcode` unique, `item_name`, `quantity >= 1`, `location` 1:1 with `Location`, `loaded_by`, `loaded_at`).
  - `Shuttle`: Database-backed shuttle identifier, status, and battery percentage.
  - `DailyOccupancyHistory`: Daily occupancy counts (`occupied_count`, `free_count`, `is_sample`).

## 3. Roles & Access Control

Enforced on both DRF view permissions (`warehouse/permissions.py`) and UI navigation/controls:

| Capability | Admin | Auditor | Technician |
| --- | --- | --- | --- |
| View Floor Map, Pallet Details, Shuttle Status | Yes | Yes | Yes |
| Load & Unload Pallets | Yes | No (`403`) | Yes |
| Auditor Dashboard & 7-Day History | Yes | Yes | No (`403`) |
| User Administration (Create, Role, Password, Remove) | Yes | No (`403`) | No (`403`) |

## 4. Historical 7-Day Chart Definition

- Total storage capacity is **24 bays** (`A1` excluded).
- The **preceding 6 days** (`today - 6` through `today - 1`) are seeded idempotently by `seed_demo` as representative end-of-day occupancy snapshots (`[10, 12, 11, 14, 13, 9]` occupied out of 24).
- **Today's bar** always reflects **live warehouse stock** (`Pallet.objects.count()` occupied and `24 - occupied` free) and updates automatically whenever pallets are loaded or unloaded.

## 5. Validation, Concurrency, and Failure Handling

- **Atomic bay allocation**: `POST /api/warehouse/load/` wraps bay selection in `transaction.atomic()` with `select_for_update()` and rejects loading to `A1` (`400`), occupied bays (`409 Conflict`), or duplicate active pallet numbers/barcodes (`400`/`409`).
- **Unload safety**: `POST /api/warehouse/unload/` requires a valid storage location with a stocked pallet (`409 Conflict` if already free, `400` for `A1`).
- **Admin self-lockout protection**: Admins cannot delete themselves, deactivate themselves, demote themselves, or remove the last active admin account (`400`).
- **Idempotent seeding (`seed_demo`)**: Ensures the 25 locations, shuttle, and 3 `EVAL_*` demo accounts exist/stay synced without duplicating users or wiping existing warehouse stock on repeat runs. Sample pallets are only inserted when both `Pallet` and `DailyOccupancyHistory` are empty.

## 6. Trade-offs & Deferred Work

- **Polling vs. WebSockets**: Used 3-second polling when the tab is visible instead of WebSockets/Django Channels to keep local evaluation (`runserver`) and free-tier deployment simple while comfortably meeting the 5-second cross-session sync requirement.
- **Active-stock Pallet Model**: Unloading removes the `Pallet` row from stock directly rather than maintaining a separate archive table of unloaded pallets, matching the spec's immediate removal behavior and allowing pallet numbers to be reused after unload.
- **Token Storage**: Auth tokens are stored in `sessionStorage` per browser tab/session so multi-user E2E testing across contexts works cleanly without cross-site cookie issues.
