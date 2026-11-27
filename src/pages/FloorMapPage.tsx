import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRightLeft, Box, CheckSquare, PackagePlus, PackageMinus, RefreshCw, Square } from "lucide-react";
import { api, ApiError } from "../api";
import { ModalDialog } from "../components/ModalDialog";
import type { UserRole, WarehouseLocation, WarehouseMapResponse } from "../types";

interface FloorMapPageProps {
  token: string;
  role: UserRole;
  onUnauthorized: () => void;
}

const COLUMNS = ["A", "B", "C", "D", "E"];
const ROWS = [1, 2, 3, 4, 5];
const POLL_INTERVAL_MS = 3000;

export function FloorMapPage({ token, role, onUnauthorized }: FloorMapPageProps) {
  const [mapData, setMapData] = useState<WarehouseMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("A1");
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Load pallet dialog state
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [palletNumber, setPalletNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [destination, setDestination] = useState("");
  const [loadFormError, setLoadFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittingLoad, setSubmittingLoad] = useState(false);

  // Unload confirmation dialog state
  const [unloadTarget, setUnloadTarget] = useState<WarehouseLocation | null>(null);
  const [submittingUnload, setSubmittingUnload] = useState(false);

  const canOperateStock = role === "technician" || role === "admin";
  const firstLoadInputRef = useRef<HTMLInputElement>(null);

  const palletNumId = useId();
  const barcodeId = useId();
  const itemNameId = useId();
  const quantityId = useId();
  const destId = useId();

  const fetchMap = useCallback(async () => {
    try {
      const data = await api.getWarehouseMap(token);
      setMapData(data);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setLoadError(
        err instanceof Error ? err.message : "Failed to load warehouse map."
      );
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    fetchMap();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchMap();
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [fetchMap]);

  const locationByCode = useMemo(() => {
    const map = new Map<string, WarehouseLocation>();
    for (const loc of mapData?.locations ?? []) {
      map.set(loc.code, loc);
    }
    return map;
  }, [mapData]);

  const freeLocations = useMemo(
    () => (mapData?.locations ?? []).filter((loc) => loc.state === "free"),
    [mapData]
  );

  const selectedLocation = locationByCode.get(selectedCode) ?? null;

  function openLoadDialog(preselectedLocation?: string) {
    const defaultDest =
      preselectedLocation &&
      freeLocations.some((l) => l.code === preselectedLocation)
        ? preselectedLocation
        : freeLocations[0]?.code ?? "";
    setPalletNumber("");
    setBarcode("");
    setItemName("");
    setQuantity("1");
    setDestination(defaultDest);
    setLoadFormError(null);
    setFieldErrors({});
    setLoadDialogOpen(true);
  }

  function validateLoadFields(): boolean {
    const errs: Record<string, string> = {};
    if (!palletNumber.trim()) errs.pallet_number = "Pallet number is required.";
    if (!barcode.trim()) errs.barcode = "Barcode is required.";
    if (!itemName.trim()) errs.item_name = "Item/product name is required.";
    const parsedQty = Number(quantity);
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      errs.quantity = "Enter a whole quantity of 1 or more.";
    }
    if (!destination) {
      errs.location_code = "Select a free destination bay.";
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleLoadSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!validateLoadFields()) {
      setLoadFormError("Fix the highlighted fields before submitting.");
      return;
    }

    setSubmittingLoad(true);
    setLoadFormError(null);
    try {
      const result = await api.loadPallet(token, {
        pallet_number: palletNumber.trim(),
        barcode: barcode.trim(),
        item_name: itemName.trim(),
        quantity: Number(quantity),
        location_code: destination,
      });
      setLoadDialogOpen(false);
      setSelectedCode(destination);
      setStatusNotice({ type: "success", text: result.detail });
      await fetchMap();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        const mapped: Record<string, string> = {};
        for (const [key, msgs] of Object.entries(err.fieldErrors)) {
          if (msgs[0]) mapped[key] = msgs[0];
        }
        setFieldErrors(mapped);
        setLoadFormError(err.message);
        if (err.status === 409) {
          await fetchMap();
        }
      } else {
        setLoadFormError("Failed to submit load operation.");
      }
    } finally {
      setSubmittingLoad(false);
    }
  }

  async function handleConfirmUnload() {
    if (!unloadTarget) return;
    const targetCode = unloadTarget.code;
    setSubmittingUnload(true);
    try {
      const result = await api.unloadPallet(token, targetCode);
      setUnloadTarget(null);
      setStatusNotice({ type: "success", text: result.detail });
      await fetchMap();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setUnloadTarget(null);
      setStatusNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to unload pallet.",
      });
      await fetchMap();
    } finally {
      setSubmittingUnload(false);
    }
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="page-title">
            Warehouse Floor Map
          </h1>
          <p className="page-subtitle">
            5×5 grid · A1 transfer bay and 24 single-pallet storage locations
          </p>
        </div>

        <div className="page-actions">
          {mapData && (
            <div className="capacity-pills" aria-label="Floor capacity summary">
              <span className="pill pill-occupied">
                Occupied: <strong>{mapData.summary.occupied_count}</strong> /{" "}
                {mapData.summary.total_storage}
              </span>
              <span className="pill pill-free">
                Free: <strong>{mapData.summary.free_count}</strong> /{" "}
                {mapData.summary.total_storage}
              </span>
              <span className="pill pill-neutral" title="Auto-refreshes every 3 seconds">
                <RefreshCw size={13} aria-hidden="true" />
                <span>Live · 3s</span>
              </span>
            </div>
          )}

          {canOperateStock && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openLoadDialog()}
              disabled={freeLocations.length === 0}
            >
              <PackagePlus size={16} aria-hidden="true" />
              <span>Load Pallet</span>
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <div
          className={`alert ${
            statusNotice.type === "success" ? "alert-success" : "alert-error"
          }`}
          role={statusNotice.type === "error" ? "alert" : "status"}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            className="alert-dismiss"
            aria-label="Dismiss message"
            onClick={() => setStatusNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError && (
        <div className="alert alert-error" role="alert">
          {loadError}
        </div>
      )}

      {loading && !mapData ? (
        <div className="panel loading-panel">Loading warehouse floor state…</div>
      ) : (
        <div className="floor-layout">
          <section className="panel floor-panel" aria-label="5 by 5 warehouse floor grid">
            <div className="legend-bar" aria-label="Map legend">
              <div className="legend-item">
                <span className="legend-swatch swatch-transfer" aria-hidden="true">
                  <ArrowRightLeft size={12} />
                </span>
                <span>A1 Transfer Point (Entry / Exit)</span>
              </div>
              <div className="legend-item">
                <span className="legend-swatch swatch-free" aria-hidden="true">
                  <Square size={12} />
                </span>
                <span>Free Storage (GREEN · FREE)</span>
              </div>
              <div className="legend-item">
                <span className="legend-swatch swatch-occupied" aria-hidden="true">
                  <CheckSquare size={12} />
                </span>
                <span>Occupied Storage (RED · OCCUPIED)</span>
              </div>
            </div>

            <div className="grid-matrix" role="group" aria-label="Storage bay locations">
              <div className="grid-corner" aria-hidden="true" />
              {COLUMNS.map((col) => (
                <div key={col} className="grid-col-label" aria-hidden="true">
                  {col}
                </div>
              ))}

              {ROWS.map((row) => (
                <div key={`row-${row}`} className="grid-row-group">
                  <div className="grid-row-label" aria-hidden="true">
                    {row}
                  </div>
                  {COLUMNS.map((col) => {
                    const code = `${col}${row}`;
                    const loc = locationByCode.get(code);
                    if (!loc) return null;

                    const isSelected = selectedCode === loc.code;
                    const stateClass =
                      loc.state === "transfer"
                        ? "bay-transfer"
                        : loc.state === "occupied"
                        ? "bay-occupied"
                        : "bay-free";

                    const accessibleLabel =
                      loc.state === "transfer"
                        ? `${loc.code}, Transfer point`
                        : loc.state === "occupied" && loc.pallet
                        ? `${loc.code}, Occupied, Pallet ${loc.pallet.pallet_number}, ${loc.pallet.item_name}`
                        : `${loc.code}, Free storage location`;

                    return (
                      <button
                        key={loc.code}
                        type="button"
                        data-testid={`bay-${loc.code}`}
                        data-state={loc.state}
                        aria-label={accessibleLabel}
                        aria-pressed={isSelected}
                        className={`bay-tile ${stateClass} ${
                          isSelected ? "bay-selected" : ""
                        }`}
                        onClick={() => setSelectedCode(loc.code)}
                      >
                        <span className="bay-top">
                          <span className="bay-code">{loc.code}</span>
                          {loc.state === "transfer" && (
                            <ArrowRightLeft size={13} aria-hidden="true" />
                          )}
                          {loc.state === "free" && (
                            <Square size={13} aria-hidden="true" />
                          )}
                          {loc.state === "occupied" && (
                            <Box size={13} aria-hidden="true" />
                          )}
                        </span>
                        <span className="bay-state-tag">
                          {loc.state === "transfer"
                            ? "TRANSFER"
                            : loc.state === "occupied"
                            ? "OCCUPIED"
                            : "FREE"}
                        </span>
                        <span className="bay-sub">
                          {loc.state === "transfer"
                            ? "A1 Dock"
                            : loc.state === "occupied" && loc.pallet
                            ? loc.pallet.pallet_number
                            : "Empty"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          <aside className="panel inspector-panel" aria-label="Selected location details">
            <div className="inspector-header">
              <h2>Location Inspector</h2>
              {selectedLocation && (
                <span className="mono-chip">{selectedLocation.code}</span>
              )}
            </div>

            {!selectedLocation ? (
              <p className="muted-text">Select a location on the grid to inspect its state.</p>
            ) : selectedLocation.state === "transfer" ? (
              <div className="stack-md">
                <span className="status-badge badge-transfer">
                  <ArrowRightLeft size={14} aria-hidden="true" />
                  <span>Transfer Point (A1)</span>
                </span>
                <p className="inspector-note">
                  A1 is the transient entry and exit bay. Pallets are palletized here
                  before moving to storage, and return here to leave stock upon unload.
                </p>
                {canOperateStock && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openLoadDialog()}
                    disabled={freeLocations.length === 0}
                  >
                    <PackagePlus size={16} aria-hidden="true" />
                    <span>Load New Pallet via A1</span>
                  </button>
                )}
              </div>
            ) : selectedLocation.state === "free" ? (
              <div className="stack-md">
                <span className="status-badge badge-free">
                  <Square size={14} aria-hidden="true" />
                  <span>Free Storage Bay</span>
                </span>
                <p className="inspector-note">
                  Location <strong>{selectedLocation.code}</strong> is currently empty
                  and available for pallet storage.
                </p>
                {canOperateStock ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openLoadDialog(selectedLocation.code)}
                  >
                    <PackagePlus size={16} aria-hidden="true" />
                    <span>Load to {selectedLocation.code}</span>
                  </button>
                ) : (
                  <p className="readonly-note">Read-only access (Auditor view).</p>
                )}
              </div>
            ) : selectedLocation.pallet ? (
              <div className="stack-md" data-testid="pallet-details">
                <span className="status-badge badge-occupied">
                  <Box size={14} aria-hidden="true" />
                  <span>Occupied Storage Bay</span>
                </span>

                <dl className="detail-list">
                  <div className="detail-row">
                    <dt>Pallet Number</dt>
                    <dd className="mono">{selectedLocation.pallet.pallet_number}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Barcode</dt>
                    <dd className="mono">{selectedLocation.pallet.barcode}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Item / Product</dt>
                    <dd>{selectedLocation.pallet.item_name}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Quantity</dt>
                    <dd className="mono">{selectedLocation.pallet.quantity}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Location</dt>
                    <dd className="mono">{selectedLocation.code}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Loaded At</dt>
                    <dd className="mono">
                      {new Date(selectedLocation.pallet.loaded_at).toLocaleString()}
                    </dd>
                  </div>
                  {selectedLocation.pallet.loaded_by_username && (
                    <div className="detail-row">
                      <dt>Loaded By</dt>
                      <dd>{selectedLocation.pallet.loaded_by_username}</dd>
                    </div>
                  )}
                </dl>

                {canOperateStock ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setUnloadTarget(selectedLocation)}
                  >
                    <PackageMinus size={16} aria-hidden="true" />
                    <span>Unload Pallet</span>
                  </button>
                ) : (
                  <p className="readonly-note">Read-only access (Auditor view).</p>
                )}
              </div>
            ) : null}
          </aside>
        </div>
      )}

      {/* Load Pallet Dialog */}
      <ModalDialog
        open={loadDialogOpen}
        onClose={() => setLoadDialogOpen(false)}
        titleId="load-pallet-dialog-title"
        title="Load Pallet"
        subtitle="Palletize at A1 and transfer via shuttle to a free storage bay."
      >
        <form onSubmit={handleLoadSubmit} className="stack-md" noValidate>
          {loadFormError && (
            <div className="alert alert-error" role="alert">
              {loadFormError}
            </div>
          )}

          <div className="field">
            <label htmlFor={palletNumId}>
              Pallet number <span aria-hidden="true">*</span>
            </label>
            <input
              ref={firstLoadInputRef}
              id={palletNumId}
              name="pallet_number"
              type="text"
              autoFocus
              required
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="e.g. PLT-2040"
              value={palletNumber}
              onChange={(e) => {
                setPalletNumber(e.target.value);
                if (fieldErrors.pallet_number) {
                  setFieldErrors((prev) => ({ ...prev, pallet_number: "" }));
                }
              }}
              aria-invalid={fieldErrors.pallet_number ? "true" : undefined}
              aria-describedby={
                fieldErrors.pallet_number ? `${palletNumId}-err` : undefined
              }
            />
            {fieldErrors.pallet_number && (
              <span id={`${palletNumId}-err`} className="field-error">
                {fieldErrors.pallet_number}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor={barcodeId}>
              Barcode <span aria-hidden="true">*</span>
            </label>
            <input
              id={barcodeId}
              name="barcode"
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e.g. BC-89012040"
              value={barcode}
              onChange={(e) => {
                setBarcode(e.target.value);
                if (fieldErrors.barcode) {
                  setFieldErrors((prev) => ({ ...prev, barcode: "" }));
                }
              }}
              aria-invalid={fieldErrors.barcode ? "true" : undefined}
              aria-describedby={
                fieldErrors.barcode ? `${barcodeId}-err` : undefined
              }
            />
            {fieldErrors.barcode && (
              <span id={`${barcodeId}-err`} className="field-error">
                {fieldErrors.barcode}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor={itemNameId}>
              Item / product name <span aria-hidden="true">*</span>
            </label>
            <input
              id={itemNameId}
              name="item_name"
              type="text"
              required
              placeholder="e.g. Stainless Steel Flanges"
              value={itemName}
              onChange={(e) => {
                setItemName(e.target.value);
                if (fieldErrors.item_name) {
                  setFieldErrors((prev) => ({ ...prev, item_name: "" }));
                }
              }}
              aria-invalid={fieldErrors.item_name ? "true" : undefined}
              aria-describedby={
                fieldErrors.item_name ? `${itemNameId}-err` : undefined
              }
            />
            {fieldErrors.item_name && (
              <span id={`${itemNameId}-err`} className="field-error">
                {fieldErrors.item_name}
              </span>
            )}
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label htmlFor={quantityId}>
                Quantity <span aria-hidden="true">*</span>
              </label>
              <input
                id={quantityId}
                name="quantity"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  if (fieldErrors.quantity) {
                    setFieldErrors((prev) => ({ ...prev, quantity: "" }));
                  }
                }}
                aria-invalid={fieldErrors.quantity ? "true" : undefined}
                aria-describedby={
                  fieldErrors.quantity ? `${quantityId}-err` : undefined
                }
              />
              {fieldErrors.quantity && (
                <span id={`${quantityId}-err`} className="field-error">
                  {fieldErrors.quantity}
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor={destId}>
                Destination bay <span aria-hidden="true">*</span>
              </label>
              <select
                id={destId}
                name="location_code"
                required
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  if (fieldErrors.location_code) {
                    setFieldErrors((prev) => ({ ...prev, location_code: "" }));
                  }
                }}
                aria-invalid={fieldErrors.location_code ? "true" : undefined}
                aria-describedby={
                  fieldErrors.location_code ? `${destId}-err` : undefined
                }
              >
                {freeLocations.length === 0 ? (
                  <option value="">No free bays</option>
                ) : (
                  freeLocations.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.code} (Free)
                    </option>
                  ))
                )}
              </select>
              {fieldErrors.location_code && (
                <span id={`${destId}-err`} className="field-error">
                  {fieldErrors.location_code}
                </span>
              )}
            </div>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setLoadDialogOpen(false)}
              disabled={submittingLoad}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submittingLoad || freeLocations.length === 0}
            >
              {submittingLoad ? "Transferring…" : "Load & Transfer"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Unload Confirmation Dialog */}
      <ModalDialog
        open={Boolean(unloadTarget)}
        onClose={() => setUnloadTarget(null)}
        titleId="unload-dialog-title"
        title="Confirm Unload"
        lightDismiss
      >
        {unloadTarget?.pallet && (
          <div className="stack-md">
            <p className="inspector-note">
              Return pallet <strong className="mono">{unloadTarget.pallet.pallet_number}</strong>{" "}
              ({unloadTarget.pallet.item_name}) from bay{" "}
              <strong className="mono">{unloadTarget.code}</strong> to transfer point{" "}
              <strong className="mono">A1</strong> and remove it from warehouse stock?
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-secondary"
                autoFocus
                onClick={() => setUnloadTarget(null)}
                disabled={submittingUnload}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleConfirmUnload}
                disabled={submittingUnload}
              >
                {submittingUnload ? "Unloading…" : "Confirm Unload"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
