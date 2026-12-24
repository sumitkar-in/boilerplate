import { useCallback, useMemo, useState } from "react";
import { Upload, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  ASSET_CONDITIONS,
  ASSET_OWNERSHIP_TYPES,
  ASSET_TYPES,
  DEPRECIATION_METHODS,
  type AssetCondition,
  type AssetOwnershipType,
  type AssetType,
  type DepreciationMethod,
} from "@boilerplate/contracts";
import {
  Button,
  Input,
  Modal,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  allBranches,
  allCategories,
  allEmployees,
  allSubCategories,
  allVendors,
  allZones,
  createAsset,
  getBaseCurrency,
  getSettings,
  uploadAssetAttachment,
} from "../api/assets";

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  tangible_fixed: "Tangible Fixed Asset",
  intangible: "Intangible Asset",
  low_value: "Low-Value Asset",
  leased: "Leased Asset",
  cwip: "Capital Work in Progress",
};

const CONDITION_LABELS: Record<AssetCondition, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  damaged: "Damaged",
  scrap: "Scrap",
};

const OWNERSHIP_LABELS: Record<AssetOwnershipType, string> = {
  owned: "Owned",
  leased: "Leased",
  rented: "Rented",
  client_owned: "Client Owned",
};

const METHOD_LABELS: Record<DepreciationMethod, string> = {
  slm: "Straight Line",
  wdv: "Written Down Value",
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_PDF_COUNT = 5;
const MAX_PDF_TOTAL_BYTES = 5 * 1024 * 1024;

const labelize = (k: string) =>
  k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Full 3-section Asset creation modal: Basic Information, Finance Information, Depreciation. */
export function AssetFormModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("assets.loadFailed");

  const { data: cats } = useAsyncData(allCategories, failed);
  const { data: branches } = useAsyncData(allBranches, failed);
  const { data: vendors } = useAsyncData(allVendors, failed);
  const { data: employees } = useAsyncData(allEmployees, failed);
  const { data: settings } = useAsyncData(getSettings, failed);
  const { data: baseCurrency } = useAsyncData(getBaseCurrency, failed);
  const currency = baseCurrency ?? "INR";

  // 01. Basic Information
  const [assetNo, setAssetNo] = useState("");
  const [name, setName] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("tangible_fixed");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [uomCode, setUomCode] = useState("nos");
  const [condition, setCondition] = useState<AssetCondition>("excellent");
  const [ownershipType, setOwnershipType] =
    useState<AssetOwnershipType>("owned");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [warrantyExpiryDate, setWarrantyExpiryDate] = useState("");
  const [custodianEmployeeId, setCustodianEmployeeId] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);

  // 02. Finance Information
  const [purchasePriceMinor, setPurchasePriceMinor] = useState("0");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [costMinor, setCostMinor] = useState("0");
  const [startDate, setStartDate] = useState("");
  const [vendorPartyId, setVendorPartyId] = useState("");
  const [purchaseOrderNo, setPurchaseOrderNo] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);

  // 03. Depreciation
  const [salvageMinor, setSalvageMinor] = useState("0");
  const [depreciatedMinor, setDepreciatedMinor] = useState("0");
  const [method, setMethod] = useState<DepreciationMethod>("slm");
  const [usefulLifeYears, setUsefulLifeYears] = useState("10");

  const [saving, setSaving] = useState(false);

  const loadSubCategories = useCallback(
    () => (categoryId ? allSubCategories(categoryId) : Promise.resolve([])),
    [categoryId],
  );
  const { data: subCategories } = useAsyncData(loadSubCategories, failed);

  const loadZones = useCallback(
    () => (branchId ? allZones(branchId) : Promise.resolve([])),
    [branchId],
  );
  const { data: zones } = useAsyncData(loadZones, failed);

  const autoGenerate = settings?.autoGenerateId ?? true;

  const categoryOptions = useMemo(
    () =>
      (cats ?? [])
        .filter((c) => c.isActive)
        .map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
    [cats],
  );

  const subCategoryOptions = useMemo(
    () =>
      (subCategories ?? [])
        .filter((s) => s.isActive)
        .map((s) => ({ value: s.id, label: s.name })),
    [subCategories],
  );

  const branchOptions = useMemo(
    () => (branches ?? []).map((b) => ({ value: b.id, label: b.name })),
    [branches],
  );

  const zoneOptions = useMemo(
    () =>
      (zones ?? [])
        .filter((z) => z.isActive)
        .map((z) => ({
          value: z.id,
          label: `${z.name} (${labelize(z.zoneType)})`,
        })),
    [zones],
  );

  const vendorOptions = useMemo(
    () =>
      (vendors ?? []).map((v) => ({
        value: v.id,
        label: v.code ? `${v.code} ${v.name}` : v.name,
      })),
    [vendors],
  );

  const employeeOptions = useMemo(
    () => (employees ?? []).map((e) => ({ value: e.id, label: e.name })),
    [employees],
  );

  function handleCategoryChange(nextId: string) {
    setCategoryId(nextId);
    setSubCategoryId("");
    const cat = cats?.find((c) => c.id === nextId);
    if (cat) {
      setMethod(cat.method);
      if (cat.usefulLifeMonths) {
        setUsefulLifeYears(String(Math.max(1, cat.usefulLifeMonths / 12)));
      }
    }
  }

  function handleImageSelect(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("Image must be JPEG, PNG, or WebP", "error");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast("Image must be 2 MB or smaller", "error");
      return;
    }
    setImageFile(file);
  }

  function handlePdfSelect(files: FileList | null) {
    if (!files?.length) return;
    const next = [...pdfFiles];
    for (const file of Array.from(files)) {
      if (file.type !== "application/pdf") {
        showToast("Only PDF files are allowed", "error");
        return;
      }
      if (next.length >= MAX_PDF_COUNT) {
        showToast(`Maximum ${MAX_PDF_COUNT} PDF files allowed`, "error");
        break;
      }
      const total = next.reduce((s, f) => s + f.size, 0) + file.size;
      if (total > MAX_PDF_TOTAL_BYTES) {
        showToast("Total PDF size cannot exceed 5 MB", "error");
        return;
      }
      next.push(file);
    }
    setPdfFiles(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !categoryId || !purchaseDate) {
      showToast("Fill in all required fields", "error");
      return;
    }
    if (!autoGenerate && !assetNo.trim()) {
      showToast("Asset ID is required", "error");
      return;
    }
    const yearsNum = Number(usefulLifeYears);
    const lifeMonths =
      method === "slm" && Number.isFinite(yearsNum) && yearsNum > 0
        ? Math.round(yearsNum * 12)
        : undefined;

    setSaving(true);
    try {
      const created = await createAsset({
        ...(assetNo.trim() ? { assetNo: assetNo.trim() } : {}),
        name: name.trim(),
        assetType,
        categoryId,
        ...(subCategoryId ? { subCategoryId } : {}),
        ...(branchId ? { branchId } : {}),
        ...(zoneId ? { zoneId } : {}),
        uomCode: uomCode.trim() || "nos",
        condition,
        ownershipType,
        ...(brand.trim() ? { brand: brand.trim() } : {}),
        ...(model.trim() ? { model: model.trim() } : {}),
        ...(serialNumber.trim() ? { serialNumber: serialNumber.trim() } : {}),
        ...(warrantyExpiryDate ? { warrantyExpiryDate } : {}),
        ...(custodianEmployeeId ? { custodianEmployeeId } : {}),
        ...(latitude.trim() ? { latitude: latitude.trim() } : {}),
        ...(longitude.trim() ? { longitude: longitude.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        purchaseDate,
        purchasePriceMinor: purchasePriceMinor || costMinor || "0",
        costMinor: costMinor || purchasePriceMinor || "0",
        ...(startDate ? { startDate } : {}),
        ...(vendorPartyId ? { vendorPartyId } : {}),
        ...(purchaseOrderNo.trim()
          ? { purchaseOrderNo: purchaseOrderNo.trim() }
          : {}),
        ...(invoiceNo.trim() ? { invoiceNo: invoiceNo.trim() } : {}),
        ...(invoiceDate ? { invoiceDate } : {}),
        salvageMinor: salvageMinor || "0",
        depreciatedMinor: depreciatedMinor || "0",
        method,
        ...(lifeMonths ? { lifeMonths } : {}),
      });

      if (imageFile) {
        await uploadAssetAttachment(created.id, "image", imageFile);
      }
      for (const pdf of pdfFiles) {
        await uploadAssetAttachment(created.id, "document", pdf);
      }

      showToast(t("assets.register.created"), "success");
      onDone();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      title={t("assets.register.new")}
      onClose={onClose}
      maxWidth="1100px"
    >
      <form
        onSubmit={(e) => void submit(e)}
        className="flex max-h-[80vh] flex-col gap-5 overflow-y-auto pr-1"
      >
        {/* 01. Basic Information */}
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-[var(--text-h)]">
              01. Basic Information
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Identification, classification, physical site location, and
              optional image.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label={`Asset ID${autoGenerate ? "" : " *"}`}
              value={assetNo}
              onChange={(e) => setAssetNo(e.target.value)}
              placeholder={
                autoGenerate
                  ? `Auto (${settings?.idPrefix ?? "ASCH"}...)`
                  : "ASCH000115"
              }
              required={!autoGenerate}
            />
            <Input
              label="Asset Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter asset name"
              required
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Asset Type *
              </label>
              <select
                value={assetType}
                onChange={(e) => setAssetType(e.target.value as AssetType)}
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {ASSET_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {ASSET_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <SearchableSelect
              label="Category *"
              value={categoryId}
              options={categoryOptions}
              placeholder="Select category"
              searchPlaceholder="Search category..."
              onValueChange={handleCategoryChange}
            />
            <SearchableSelect
              label="Sub Category"
              value={subCategoryId}
              options={subCategoryOptions}
              placeholder="Select sub-category"
              searchPlaceholder="Search sub-category..."
              onValueChange={setSubCategoryId}
            />
            <SearchableSelect
              label="Location *"
              value={branchId}
              options={branchOptions}
              placeholder="Select location"
              searchPlaceholder="Search location..."
              onValueChange={(v) => {
                setBranchId(v);
                setZoneId("");
              }}
            />

            <SearchableSelect
              label="Zone (Building / Floor / Room)"
              value={zoneId}
              options={zoneOptions}
              placeholder="Select a zone"
              searchPlaceholder="Search zone..."
              onValueChange={setZoneId}
            />
            <Input
              label="Unit of Measurement"
              value={uomCode}
              onChange={(e) => setUomCode(e.target.value)}
              placeholder="nos"
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Asset Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as AssetCondition)}
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {ASSET_CONDITIONS.map((k) => (
                  <option key={k} value={k}>
                    {CONDITION_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Ownership
              </label>
              <select
                value={ownershipType}
                onChange={(e) =>
                  setOwnershipType(e.target.value as AssetOwnershipType)
                }
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {ASSET_OWNERSHIP_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {OWNERSHIP_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Brand name"
            />
            <Input
              label="Model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model name"
            />

            <Input
              label="Serial Number"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Serial number"
            />
            <Input
              label="Warranty Date"
              type="date"
              value={warrantyExpiryDate}
              onChange={(e) => setWarrantyExpiryDate(e.target.value)}
            />
            <SearchableSelect
              label="Assign Custodian (Optional)"
              value={custodianEmployeeId}
              options={employeeOptions}
              placeholder="Unassigned"
              searchPlaceholder="Search employee..."
              onValueChange={setCustodianEmployeeId}
            />

            <Input
              label="Latitude"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="e.g., 12.9279"
            />
            <Input
              label="Longitude"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="e.g., 77.6762"
            />
            <div className="hidden md:block" />

            <div className="flex flex-col gap-1 md:col-span-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Description ({description.length}/250)
              </label>
              <textarea
                maxLength={250}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short technical or custody note (max 250 characters)"
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text-h)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Asset Image (max 2 MB)
              </label>
              <label className="flex h-[84px] cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[var(--border)] bg-[var(--surface-soft)] px-2 text-center text-xs text-[var(--text-muted)] hover:border-[var(--accent)]">
                <Upload size={16} className="mb-1" />
                {imageFile ? imageFile.name : "Click to upload image"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleImageSelect(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </section>

        {/* 02. Finance Information */}
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-[var(--text-h)]">
              02. Finance Information
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Acquisition pricing, vendor invoice reference, and supporting PDF
              documents.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <MoneyInput
              label={`Purchase Price (${currency})`}
              currency={currency}
              value={purchasePriceMinor}
              onChange={(m) => {
                setPurchasePriceMinor(m);
                if (costMinor === "0" || !costMinor) setCostMinor(m);
              }}
            />
            <Input
              label="Purchase Date *"
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              required
            />
            <MoneyInput
              label={`Capitalization Price (${currency})`}
              currency={currency}
              value={costMinor}
              onChange={setCostMinor}
            />
            <Input
              label="Capitalization Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <SearchableSelect
              label="Vendor Name"
              value={vendorPartyId}
              options={vendorOptions}
              placeholder="Select a vendor"
              searchPlaceholder="Search vendor..."
              onValueChange={setVendorPartyId}
            />
            <Input
              label="Purchase Order No."
              value={purchaseOrderNo}
              onChange={(e) => setPurchaseOrderNo(e.target.value)}
              placeholder="PO-2026-..."
            />
            <Input
              label="Invoice No."
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="INV-..."
            />
            <Input
              label="Invoice Date"
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />
          </div>

          <div className="mt-3">
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Attachments (PDF only, max {MAX_PDF_COUNT} files, total limit 5
              MB)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-h)] hover:border-[var(--accent)]">
                <Upload size={14} />
                Browse PDF Files
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => handlePdfSelect(e.target.files)}
                />
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                {pdfFiles.length} of {MAX_PDF_COUNT} files attached
              </span>
            </div>
            {pdfFiles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pdfFiles.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-xs"
                  >
                    {f.name}
                    <button
                      type="button"
                      onClick={() =>
                        setPdfFiles(pdfFiles.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove file"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 03. Depreciation */}
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-[var(--text-h)]">
              03. Depreciation
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Configure accounting method, useful life, and residual salvage
              value.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <MoneyInput
              label="Scrap / Salvage / Residual Value"
              currency={currency}
              value={salvageMinor}
              onChange={setSalvageMinor}
            />
            <MoneyInput
              label="Accumulated Depreciation"
              currency={currency}
              value={depreciatedMinor}
              onChange={setDepreciatedMinor}
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                Depreciation Method
              </label>
              <select
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as DepreciationMethod)
                }
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {DEPRECIATION_METHODS.map((k) => (
                  <option key={k} value={k}>
                    {METHOD_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Useful Life (Years)"
              type="number"
              min="1"
              step="1"
              value={usefulLifeYears}
              onChange={(e) => setUsefulLifeYears(e.target.value)}
            />
          </div>
        </section>

        <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("assets.cancel")}
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : t("assets.save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
