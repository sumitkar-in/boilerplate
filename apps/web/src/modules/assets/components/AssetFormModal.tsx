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

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_PDF_COUNT = 5;
const MAX_PDF_TOTAL_BYTES = 5 * 1024 * 1024;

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
          label: `${z.name} (${t(`assets.zoneTypes.${z.zoneType}`)})`,
        })),
    [zones, t],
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
      showToast(t("assets.form.imageType"), "error");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast(t("assets.form.imageSize"), "error");
      return;
    }
    setImageFile(file);
  }

  function handlePdfSelect(files: FileList | null) {
    if (!files?.length) return;
    const next = [...pdfFiles];
    for (const file of Array.from(files)) {
      if (file.type !== "application/pdf") {
        showToast(t("assets.form.pdfOnly"), "error");
        return;
      }
      if (next.length >= MAX_PDF_COUNT) {
        showToast(t("assets.form.pdfCount", { max: MAX_PDF_COUNT }), "error");
        break;
      }
      const total = next.reduce((s, f) => s + f.size, 0) + file.size;
      if (total > MAX_PDF_TOTAL_BYTES) {
        showToast(t("assets.form.pdfSize"), "error");
        return;
      }
      next.push(file);
    }
    setPdfFiles(next);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !categoryId || !purchaseDate) {
      showToast(t("assets.form.required"), "error");
      return;
    }
    if (!autoGenerate && !assetNo.trim()) {
      showToast(t("assets.form.idRequired"), "error");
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
              {t("assets.form.basicTitle")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("assets.form.basicHint")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label={`${t("assets.form.assetId")}${autoGenerate ? "" : " *"}`}
              value={assetNo}
              onChange={(e) => setAssetNo(e.target.value)}
              placeholder={
                autoGenerate
                  ? t("assets.form.assetIdAuto", {
                      prefix: settings?.idPrefix ?? "ASCH",
                    })
                  : "ASCH000115"
              }
              required={!autoGenerate}
            />
            <Input
              label={t("assets.form.name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("assets.form.nameHint")}
              required
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.type")}
              </label>
              <select
                value={assetType}
                onChange={(e) => setAssetType(e.target.value as AssetType)}
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {ASSET_TYPES.map((k) => (
                  <option key={k} value={k}>
                    {t(`assets.types.${k}`)}
                  </option>
                ))}
              </select>
            </div>

            <SearchableSelect
              label={t("assets.form.category")}
              value={categoryId}
              options={categoryOptions}
              placeholder={t("assets.form.categoryHint")}
              searchPlaceholder={t("assets.form.categorySearch")}
              onValueChange={handleCategoryChange}
            />
            <SearchableSelect
              label={t("assets.form.subCategory")}
              value={subCategoryId}
              options={subCategoryOptions}
              placeholder={t("assets.form.subCategoryHint")}
              searchPlaceholder={t("assets.form.subCategorySearch")}
              onValueChange={setSubCategoryId}
            />
            <SearchableSelect
              label={t("assets.form.location")}
              value={branchId}
              options={branchOptions}
              placeholder={t("assets.form.locationHint")}
              searchPlaceholder={t("assets.form.locationSearch")}
              onValueChange={(v) => {
                setBranchId(v);
                setZoneId("");
              }}
            />

            <SearchableSelect
              label={t("assets.form.zone")}
              value={zoneId}
              options={zoneOptions}
              placeholder={t("assets.form.zoneHint")}
              searchPlaceholder={t("assets.form.zoneSearch")}
              onValueChange={setZoneId}
            />
            <Input
              label={t("assets.form.uom")}
              value={uomCode}
              onChange={(e) => setUomCode(e.target.value)}
              placeholder="nos"
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.condition")}
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as AssetCondition)}
                className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text-h)]"
              >
                {ASSET_CONDITIONS.map((k) => (
                  <option key={k} value={k}>
                    {t(`assets.conditions.${k}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.ownership")}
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
                    {t(`assets.ownership.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label={t("assets.form.brand")}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder={t("assets.form.brandHint")}
            />
            <Input
              label={t("assets.form.model")}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={t("assets.form.modelHint")}
            />

            <Input
              label={t("assets.form.serial")}
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder={t("assets.form.serialHint")}
            />
            <Input
              label={t("assets.form.warranty")}
              type="date"
              value={warrantyExpiryDate}
              onChange={(e) => setWarrantyExpiryDate(e.target.value)}
            />
            <SearchableSelect
              label={t("assets.form.custodian")}
              value={custodianEmployeeId}
              options={employeeOptions}
              placeholder={t("assets.form.unassigned")}
              searchPlaceholder={t("assets.form.employeeSearch")}
              onValueChange={setCustodianEmployeeId}
            />

            <Input
              label={t("assets.form.latitude")}
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder={t("assets.form.latitudeHint")}
            />
            <Input
              label={t("assets.form.longitude")}
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder={t("assets.form.longitudeHint")}
            />
            <div className="hidden md:block" />

            <div className="flex flex-col gap-1 md:col-span-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.description", { count: description.length })}
              </label>
              <textarea
                maxLength={250}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("assets.form.noteHint")}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text-h)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.image")}
              </label>
              <label className="flex h-[84px] cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[var(--border)] bg-[var(--surface-soft)] px-2 text-center text-xs text-[var(--text-muted)] hover:border-[var(--accent)]">
                <Upload size={16} className="mb-1" />
                {imageFile ? imageFile.name : t("assets.form.uploadImage")}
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
              {t("assets.form.financeTitle")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("assets.form.financeHint")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <MoneyInput
              label={t("assets.form.purchasePrice", { currency })}
              currency={currency}
              value={purchasePriceMinor}
              onChange={(m) => {
                setPurchasePriceMinor(m);
                if (costMinor === "0" || !costMinor) setCostMinor(m);
              }}
            />
            <Input
              label={t("assets.form.purchaseDate")}
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              required
            />
            <MoneyInput
              label={t("assets.form.capitalizationPrice", { currency })}
              currency={currency}
              value={costMinor}
              onChange={setCostMinor}
            />
            <Input
              label={t("assets.form.capitalizationDate")}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <SearchableSelect
              label={t("assets.form.vendor")}
              value={vendorPartyId}
              options={vendorOptions}
              placeholder={t("assets.form.vendorHint")}
              searchPlaceholder={t("assets.form.vendorSearch")}
              onValueChange={setVendorPartyId}
            />
            <Input
              label={t("assets.form.poNo")}
              value={purchaseOrderNo}
              onChange={(e) => setPurchaseOrderNo(e.target.value)}
              placeholder="PO-2026-..."
            />
            <Input
              label={t("assets.form.invoiceNo")}
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="INV-..."
            />
            <Input
              label={t("assets.form.invoiceDate")}
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />
          </div>

          <div className="mt-3">
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              {t("assets.form.attachments", { max: MAX_PDF_COUNT })}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-h)] hover:border-[var(--accent)]">
                <Upload size={14} />
                {t("assets.form.browsePdf")}
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => handlePdfSelect(e.target.files)}
                />
              </label>
              <span className="text-xs text-[var(--text-muted)]">
                {t("assets.form.attached", {
                  count: pdfFiles.length,
                  max: MAX_PDF_COUNT,
                })}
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
                      aria-label={t("assets.form.removeFile")}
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
              {t("assets.form.depreciationTitle")}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {t("assets.form.depreciationHint")}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <MoneyInput
              label={t("assets.form.salvage")}
              currency={currency}
              value={salvageMinor}
              onChange={setSalvageMinor}
            />
            <MoneyInput
              label={t("assets.form.accumulated")}
              currency={currency}
              value={depreciatedMinor}
              onChange={setDepreciatedMinor}
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[var(--text-muted)]">
                {t("assets.form.method")}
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
                    {t(`assets.categories.methods.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label={t("assets.form.usefulLife")}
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
            {saving ? t("assets.form.saving") : t("assets.save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
