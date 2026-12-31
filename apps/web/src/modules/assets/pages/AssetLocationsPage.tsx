import { useCallback, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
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

export function AssetLocationsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const [section, setSection] = useState<"locations" | "zones">("locations");

  const { data: branches, reload: reloadBranches } = useAsyncData(
    allBranches,
    t("assets.locations.loadFailed"),
  );
  const [branchFilter, setBranchFilter] = useState("");
  const loadZones = useCallback(
    () => allZones(branchFilter || undefined),
    [branchFilter],
  );
  const { data: zones, reload: reloadZones } = useAsyncData(
    loadZones,
    t("assets.locations.zonesFailed"),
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
      showToast(t("assets.locations.zoneDeleted"), "success");
      await reloadZones();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("assets.locations.deleteFailed"), "error");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-h)]">
              {t("assets.locations.title")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {t("assets.locations.subtitle")}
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
              {t("assets.locations.locationsTab")} ({branches?.length ?? 0})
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
              {t("assets.locations.zonesTab")} ({zones?.length ?? 0})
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
            {t("assets.locations.newLocation")}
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
            {t("assets.locations.newZone")}
          </Button>
        )}
      </div>

      {section === "locations" ? (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5">{t("assets.locations.code")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.name")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.type")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.cityState")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.manager")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.phone")}</th>
                <th className="px-4 py-2.5">{t("assets.locations.status")}</th>
                {canConfigure && (
                  <th className="px-4 py-2.5 text-right">{t("assets.locations.actions")}</th>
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
                    {t("assets.locations.noLocations")}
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
                      {b.branchType
                        ? t(`assets.branchTypes.${b.branchType}`)
                        : "—"}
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
                        label={b.isActive === false ? t("assets.locations.inactive") : t("assets.locations.active")}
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
                            {t("assets.locations.edit")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setBranchFilter(b.id);
                              setSection("zones");
                            }}
                          >
                            {t("assets.locations.zonesTab")}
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
          <div className="w-full md:w-64">
            <SearchableSelect
              label={t("assets.locations.filterByLocation")}
              value={branchFilter}
              options={[
                { value: "", label: t("assets.locations.allLocations") },
                ...branchOptions,
              ]}
              placeholder={t("assets.locations.allLocations")}
              searchPlaceholder={t("assets.locations.searchLocation")}
              onValueChange={setBranchFilter}
            />
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-xs uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{t("assets.locations.code")}</th>
                  <th className="px-4 py-2.5">{t("assets.locations.name")}</th>
                  <th className="px-4 py-2.5">{t("assets.locations.type")}</th>
                  <th className="px-4 py-2.5">{t("assets.locations.location")}</th>
                  <th className="px-4 py-2.5">{t("assets.locations.parentZone")}</th>
                  <th className="px-4 py-2.5">{t("assets.locations.status")}</th>
                  {canConfigure && (
                    <th className="px-4 py-2.5 text-right">{t("assets.locations.actions")}</th>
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
                      {t("assets.locations.noZones")}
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
                        {t(`assets.zoneTypes.${z.zoneType}`)}
                      </td>
                      <td className="px-4 py-2.5">
                        {branchMap.get(z.branchId) ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--text-muted)]">
                        {z.parentId ? (zoneMap.get(z.parentId) ?? "—") : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusPill
                          label={z.isActive ? t("assets.locations.active") : t("assets.locations.inactive")}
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
                              {t("assets.locations.edit")}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t("assets.locations.deleteZone")}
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
        title={t("assets.locations.deleteZone")}
        message={t("assets.locations.deleteConfirm", {
          name: deletingZone?.name ?? "",
        })}
        confirmLabel={t("assets.delete")}
        cancelLabel={t("assets.locations.cancel")}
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
  const { t } = useTranslation();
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
      showToast(t("assets.locations.codeNameRequired"), "error");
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
      showToast(row ? t("assets.locations.locationUpdated") : t("assets.locations.locationCreated"), "success");
      onDone();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("assets.locations.saveFailed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      title={row ? t("assets.locations.editLocation") : t("assets.locations.newLocation")}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => void submit(e)}
        className="grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        <Input
          label={t("assets.locations.locationCode")}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="BLR-HQ"
          disabled={Boolean(row)}
          required={!row}
        />
        <Input
          label={t("assets.locations.locationName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Bengaluru HQ"
          required
        />
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[var(--text-muted)]">
            {t("assets.locations.locationType")}
          </label>
          <select
            value={branchType}
            onChange={(e) => setBranchType(e.target.value)}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
          >
            {BRANCH_TYPES.map((k) => (
              <option key={k} value={k}>
                {t(`assets.branchTypes.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <Input
          label={t("assets.locations.managerName")}
          value={managerName}
          onChange={(e) => setManagerName(e.target.value)}
          placeholder={t("assets.locations.managerHint")}
        />
        <div className="md:col-span-2">
          <Input
            label={t("assets.locations.address")}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t("assets.locations.addressHint")}
          />
        </div>
        <Input
          label={t("assets.locations.city")}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Bengaluru"
        />
        <Input
          label={t("assets.locations.state")}
          value={state}
          onChange={(e) => setState(e.target.value)}
          placeholder="Karnataka"
        />
        <Input
          label={t("assets.locations.pinCode")}
          value={pinCode}
          onChange={(e) => setPinCode(e.target.value)}
          placeholder="560001"
        />
        <Input
          label={t("assets.locations.phone")}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 ..."
        />
        <div className="md:col-span-2">
          <Input
            label={t("assets.locations.email")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="hq@company.com"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2 md:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("assets.locations.cancel")}
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? t("assets.locations.saving") : t("assets.locations.save")}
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
  const { t } = useTranslation();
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
          label: `${z.name} (${t(`assets.zoneTypes.${z.zoneType}`)})`,
        })),
    [existingZones, branchId, row?.id, t],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId || !code.trim() || !name.trim()) {
      showToast(t("assets.locations.zoneRequired"), "error");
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
      showToast(row ? t("assets.locations.zoneUpdated") : t("assets.locations.zoneCreated"), "success");
      onDone();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("assets.locations.saveFailed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen title={row ? t("assets.locations.editZone") : t("assets.locations.newZone")} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <SearchableSelect
          label={t("assets.locations.locationRequired")}
          value={branchId}
          options={branches}
          placeholder={t("assets.locations.selectLocation")}
          searchPlaceholder={t("assets.locations.searchLocation")}
          onValueChange={(v) => {
            setBranchId(v);
            setParentId("");
          }}
        />
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[var(--text-muted)]">
            {t("assets.locations.zoneType")}
          </label>
          <select
            value={zoneType}
            onChange={(e) => setZoneType(e.target.value as AssetZoneType)}
            className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
          >
            {ASSET_ZONE_TYPES.map((k) => (
              <option key={k} value={k}>
                {t(`assets.zoneTypes.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <SearchableSelect
          label={t("assets.locations.parentOptional")}
          value={parentId}
          options={parentOptions}
          placeholder={t("assets.locations.topLevel")}
          searchPlaceholder={t("assets.locations.searchParent")}
          onValueChange={setParentId}
        />
        <Input
          label={t("assets.locations.codeRequired")}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="BLDG-A"
          required
        />
        <Input
          label={t("assets.locations.nameRequired")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Building A - Floor 2"
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("assets.locations.cancel")}
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? t("assets.locations.saving") : t("assets.locations.save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
