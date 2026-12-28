import { useCallback, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  ASSET_ZONE_TYPES,
  BRANCH_TYPES,
  type AssetZoneType,
  type BranchType,
} from "@boilerplate/contracts";
import {
  Button,
  Input,
  Modal,
  SearchableSelect,
  StatusPill,
  useAccess,
  useAsyncData,
  useToast,
  ConfirmDialog,
} from "@boilerplate/ui-common";
import {
  allBranches,
  allZones,
  deleteZone,
  saveBranch,
  saveZone,
  type AssetZone,
  type BranchLocation,
} from "../api/assets";

const ZONE_TYPE_LABELS: Record<AssetZoneType, string> = {
  building: "Building",
  floor: "Floor",
  room: "Room",
  area: "Area",
};

const formatBranchType = (t?: string | null) =>
  t ? t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

export function AssetLocationsPage() {
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const [section, setSection] = useState<"locations" | "zones">("locations");

  const { data: branches, reload: reloadBranches } = useAsyncData(
    allBranches,
    "Could not load locations",
  );
  const [branchFilter, setBranchFilter] = useState("");
  const loadZones = useCallback(
    () => allZones(branchFilter || undefined),
    [branchFilter],
  );
  const { data: zones, reload: reloadZones } = useAsyncData(
    loadZones,
    "Could not load zones",
  );

  const [editingBranch, setEditingBranch] = useState<BranchLocation | null>(
    null,
  );
  const [branchModalOpen, setBranchModalOpen] = useState(false);

  const [editingZone, setEditingZone] = useState<AssetZone | null>(null);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);

  const branchMap = useMemo(
    () => new Map((branches ?? []).map((b) => [b.id, b.name])),
    [branches],
  );
  const zoneMap = useMemo(
    () => new Map((zones ?? []).map((z) => [z.id, z.name])),
    [zones],
  );
  const branchOptions = useMemo(
    () =>
      (branches ?? []).map((b) => ({
        value: b.id,
        label: b.code ? `${b.code} ${b.name}` : b.name,
      })),
    [branches],
  );

  const [deletingZone, setDeletingZone] = useState<AssetZone | null>(null);

  async function handleDeleteZone(z: AssetZone) {
    try {
      await deleteZone(z.id);
      showToast("Zone deleted", "success");
      await reloadZones();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Delete failed", "error");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-h)]">
              Locations & Zones
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Manage branch/site locations and nested zones (building, floor,
              room, area).
            </p>
          </div>
          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-0.5">
            <button
              type="button"
              onClick={() => setSection("locations")}
              className={`rounded px-3 py-1 text-xs font-medium transition ${
                section === "locations"
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-h)]"
              }`}
            >
              Locations ({branches?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setSection("zones")}
              className={`rounded px-3 py-1 text-xs font-medium transition ${
                section === "zones"
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-h)]"
              }`}
            >
              Zones ({zones?.length ?? 0})
            </button>
          </div>
        </div>

        {canConfigure && section === "locations" && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingBranch(null);
              setBranchModalOpen(true);
            }}
          >
            <Plus size={14} aria-hidden="true" />
            New location
          </Button>
        )}
        {canConfigure && section === "zones" && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingZone(null);
              setZoneModalOpen(true);
            }}
          >
            <Plus size={14} aria-hidden="true" />
            New zone
          </Button>
        )}
      </div>

      {section === "locations" ? (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">City / State</th>
                <th className="px-4 py-2.5">Manager</th>
                <th className="px-4 py-2.5">Phone</th>
                <th className="px-4 py-2.5">Status</th>
                {canConfigure && (
                  <th className="px-4 py-2.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(branches ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={canConfigure ? 8 : 7}
                    className="px-4 py-8 text-center text-[var(--text-muted)]"
                  >
                    No locations configured yet.
                  </td>
                </tr>
              ) : (
                (branches ?? []).map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--surface-soft)]">
                    <td className="px-4 py-2.5 font-mono text-xs">{b.code}</td>
                    <td className="px-4 py-2.5 font-medium text-[var(--text-h)]">
                      {b.name}
                    </td>
                    <td className="px-4 py-2.5">
                      {formatBranchType(b.branchType)}
                    </td>
                    <td className="px-4 py-2.5">
                      {[b.city, b.state].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5">{b.managerName || "—"}</td>
                    <td className="px-4 py-2.5 text-[var(--text-muted)]">
                      {b.phone || "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusPill
                        label={b.isActive === false ? "Inactive" : "Active"}
                        tone={b.isActive === false ? "neutral" : "success"}
                      />
                    </td>
                    {canConfigure && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingBranch(b);
                              setBranchModalOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setBranchFilter(b.id);
                              setSection("zones");
                            }}
                          >
                            Zones
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="w-64">
            <SearchableSelect
              label="Filter by location"
              value={branchFilter}
              options={[
                { value: "", label: "All locations" },
                ...branchOptions,
              ]}
              placeholder="All locations"
              searchPlaceholder="Search location..."
              onValueChange={setBranchFilter}
            />
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-xs uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Parent Zone</th>
                  <th className="px-4 py-2.5">Status</th>
                  {canConfigure && (
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(zones ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={canConfigure ? 7 : 6}
                      className="px-4 py-8 text-center text-[var(--text-muted)]"
                    >
                      No zones configured yet.
                    </td>
                  </tr>
                ) : (
                  (zones ?? []).map((z) => (
                    <tr key={z.id} className="hover:bg-[var(--surface-soft)]">
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {z.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[var(--text-h)]">
                        {z.name}
                      </td>
                      <td className="px-4 py-2.5">
                        {ZONE_TYPE_LABELS[z.zoneType] ?? z.zoneType}
                      </td>
                      <td className="px-4 py-2.5">
                        {branchMap.get(z.branchId) ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--text-muted)]">
                        {z.parentId ? (zoneMap.get(z.parentId) ?? "—") : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusPill
                          label={z.isActive ? "Active" : "Inactive"}
                          tone={z.isActive ? "success" : "neutral"}
                        />
                      </td>
                      {canConfigure && (
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingZone(z);
                                setZoneModalOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Delete zone"
                              onClick={() => setDeletingZone(z)}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {branchModalOpen && (
        <LocationFormModal
          row={editingBranch}
          onClose={() => setBranchModalOpen(false)}
          onDone={() => void reloadBranches()}
        />
      )}

      {zoneModalOpen && (
        <ZoneFormModal
          row={editingZone}
          defaultBranchId={branchFilter}
          branches={branchOptions}
          allZones={zones ?? []}
          onClose={() => setZoneModalOpen(false)}
          onDone={() => void reloadZones()}
        />
      )}
      <ConfirmDialog
        danger
        isOpen={!!deletingZone}
        title="Delete zone"
        message={`Delete zone "${deletingZone?.name ?? ""}"?`}
        confirmLabel="Delete"
        onCancel={() => setDeletingZone(null)}
        onConfirm={() => {
          const zone = deletingZone!;
          setDeletingZone(null);
          void handleDeleteZone(zone);
        }}
      />
    </div>
  );
}

function LocationFormModal({
  row,
  onClose,
  onDone,
}: {
  row: BranchLocation | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { showToast } = useToast();
  const [code, setCode] = useState(row?.code ?? "");
  const [name, setName] = useState(row?.name ?? "");
  const [branchType, setBranchType] = useState<string>(
    row?.branchType ?? BRANCH_TYPES[0],
  );
  const [address, setAddress] = useState(row?.address ?? "");
  const [city, setCity] = useState(row?.city ?? "");
  const [state, setState] = useState(row?.state ?? "");
  const [pinCode, setPinCode] = useState(row?.pinCode ?? "");
  const [phone, setPhone] = useState(row?.phone ?? "");
  const [email, setEmail] = useState(row?.email ?? "");
  const [managerName, setManagerName] = useState(row?.managerName ?? "");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if ((!row && !code.trim()) || !name.trim()) {
      showToast("Code and name are required", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...(!row ? { code: code.trim().toUpperCase() } : {}),
        name: name.trim(),
        branchType: branchType as BranchType,
        ...(address.trim() ? { address: address.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(state.trim() ? { state: state.trim() } : {}),
        ...(pinCode.trim() ? { pinCode: pinCode.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(managerName.trim() ? { managerName: managerName.trim() } : {}),
      };
      await saveBranch(row?.id ?? null, payload);
      showToast(row ? "Location updated" : "Location created", "success");
      onDone();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      title={row ? "Edit location" : "New location"}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => void submit(e)}
        className="grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        <Input
          label="Location Code *"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="BLR-HQ"
          disabled={Boolean(row)}
          required={!row}
        />
        <Input
          label="Location Name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Bengaluru HQ"
          required
        />
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[var(--text-muted)]">
            Location Type
          </label>
          <select
            value={branchType}
            onChange={(e) => setBranchType(e.target.value)}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
          >
            {BRANCH_TYPES.map((t) => (
              <option key={t} value={t}>
                {formatBranchType(t)}
              </option>
            ))}
          </select>
        </div>
        <Input
          label="Manager Name"
          value={managerName}
          onChange={(e) => setManagerName(e.target.value)}
          placeholder="Site manager"
        />
        <div className="md:col-span-2">
          <Input
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address"
          />
        </div>
        <Input
          label="City"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Bengaluru"
        />
        <Input
          label="State"
          value={state}
          onChange={(e) => setState(e.target.value)}
          placeholder="Karnataka"
        />
        <Input
          label="PIN Code"
          value={pinCode}
          onChange={(e) => setPinCode(e.target.value)}
          placeholder="560001"
        />
        <Input
          label="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 ..."
        />
        <div className="md:col-span-2">
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="hq@company.com"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2 md:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ZoneFormModal({
  row,
  defaultBranchId,
  branches,
  allZones: existingZones,
  onClose,
  onDone,
}: {
  row: AssetZone | null;
  defaultBranchId: string;
  branches: Array<{ value: string; label: string }>;
  allZones: AssetZone[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { showToast } = useToast();
  const [branchId, setBranchId] = useState(
    row?.branchId ?? defaultBranchId ?? branches[0]?.value ?? "",
  );
  const [zoneType, setZoneType] = useState<AssetZoneType>(
    row?.zoneType ?? "building",
  );
  const [parentId, setParentId] = useState(row?.parentId ?? "");
  const [code, setCode] = useState(row?.code ?? "");
  const [name, setName] = useState(row?.name ?? "");
  const [saving, setSaving] = useState(false);

  const parentOptions = useMemo(
    () =>
      existingZones
        .filter((z) => z.branchId === branchId && z.id !== row?.id)
        .map((z) => ({
          value: z.id,
          label: `${z.name} (${ZONE_TYPE_LABELS[z.zoneType] ?? z.zoneType})`,
        })),
    [existingZones, branchId, row?.id],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId || !code.trim() || !name.trim()) {
      showToast("Location, code, and name are required", "error");
      return;
    }
    setSaving(true);
    try {
      await saveZone(row?.id ?? null, {
        branchId,
        zoneType,
        parentId: parentId || undefined,
        code: code.trim(),
        name: name.trim(),
      });
      showToast(row ? "Zone updated" : "Zone created", "success");
      onDone();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen title={row ? "Edit zone" : "New zone"} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <SearchableSelect
          label="Location *"
          value={branchId}
          options={branches}
          placeholder="Select location"
          searchPlaceholder="Search location..."
          onValueChange={(v) => {
            setBranchId(v);
            setParentId("");
          }}
        />
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[var(--text-muted)]">
            Zone Type *
          </label>
          <select
            value={zoneType}
            onChange={(e) => setZoneType(e.target.value as AssetZoneType)}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
          >
            {ASSET_ZONE_TYPES.map((t) => (
              <option key={t} value={t}>
                {ZONE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <SearchableSelect
          label="Parent Zone (Optional)"
          value={parentId}
          options={parentOptions}
          placeholder="None (Top-level)"
          searchPlaceholder="Search parent zone..."
          onValueChange={setParentId}
        />
        <Input
          label="Code *"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="BLDG-A"
          required
        />
        <Input
          label="Name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Building A - Floor 2"
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
