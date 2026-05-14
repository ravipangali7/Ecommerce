/** Product variants JSON (v2) — matches admin API `variantsData`. */

export const VARIANTS_DATA_VERSION = 2;
export const MAX_VARIANT_COMBINATIONS = 200;

export type VariantDiscountType = "flat" | "percentage";

export type VariantAttributeRow = {
  name: string;
  /** Comma-separated option values (e.g. `Red, Blue`). */
  valuesCsv: string;
};

export type VariantCombinationEdit = {
  key: string;
  primary: boolean;
  price: string;
  discount: string;
  discountType: VariantDiscountType;
  stock: string;
  imageUrl: string;
};

export type VariantsEditorState = {
  enabled: boolean;
  attributeRows: VariantAttributeRow[];
  combinations: VariantCombinationEdit[];
};

export function splitCsvValues(csv: string): string[] {
  return csv
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

export function parseAttributeRowsFromRecord(
  attributes: Record<string, string[]>,
  order?: string[],
): VariantAttributeRow[] {
  const keys = order?.length ? order.filter(k => k in attributes) : Object.keys(attributes);
  const rest = Object.keys(attributes).filter(k => !keys.includes(k));
  const names = [...keys, ...rest];
  return names.map(name => ({
    name,
    valuesCsv: (attributes[name] ?? []).join(", "),
  }));
}

export function orderedAttributesFromRows(rows: VariantAttributeRow[]): { name: string; values: string[] }[] {
  const out: { name: string; values: string[] }[] = [];
  for (const row of rows) {
    const name = row.name.trim();
    const values = splitCsvValues(row.valuesCsv);
    if (!name || values.length === 0) continue;
    out.push({ name, values });
  }
  return out;
}

export function attributesRecordFromRows(rows: VariantAttributeRow[]): Record<string, string[]> {
  const rec: Record<string, string[]> = {};
  for (const { name, values } of orderedAttributesFromRows(rows)) {
    rec[name] = values;
  }
  return rec;
}

export function cartesianCombinationKeys(attrs: { name: string; values: string[] }[]): string[] {
  if (attrs.length === 0 || attrs.some(a => a.values.length === 0)) return [];
  let partsRows: string[][] = [[]];
  for (const a of attrs) {
    const next: string[][] = [];
    for (const row of partsRows) {
      for (const v of a.values) {
        next.push([...row, v]);
      }
    }
    partsRows = next;
    if (partsRows.length > MAX_VARIANT_COMBINATIONS) {
      return partsRows.slice(0, MAX_VARIANT_COMBINATIONS).map(parts => parts.join("/"));
    }
  }
  return partsRows.map(parts => parts.join("/"));
}

export function defaultCombinationRow(key: string): VariantCombinationEdit {
  return {
    key,
    primary: false,
    price: "0",
    discount: "0",
    discountType: "flat",
    stock: "0",
    imageUrl: "",
  };
}

export function normalizePrimaryCombinations(rows: VariantCombinationEdit[]): VariantCombinationEdit[] {
  if (rows.length === 0) return rows;
  const primaries = rows.filter(r => r.primary);
  if (primaries.length === 0) {
    return rows.map((r, i) => (i === 0 ? { ...r, primary: true } : { ...r, primary: false }));
  }
  if (primaries.length === 1) return rows.map(r => ({ ...r, primary: !!r.primary }));
  let seen = false;
  return rows.map(r => {
    if (!r.primary) return { ...r, primary: false };
    if (!seen) {
      seen = true;
      return { ...r, primary: true };
    }
    return { ...r, primary: false };
  });
}

export function mergeCombinationsForKeys(
  keys: string[],
  previous: VariantCombinationEdit[],
): VariantCombinationEdit[] {
  const prevByKey = new Map(previous.map(r => [r.key, r]));
  const merged = keys.map(key => {
    const prev = prevByKey.get(key);
    if (prev) return { ...prev, key };
    return defaultCombinationRow(key);
  });
  return normalizePrimaryCombinations(merged);
}

export function isVariantsDataV2(raw: Record<string, unknown> | null | undefined): boolean {
  if (!raw || typeof raw !== "object") return false;
  if (raw.version === VARIANTS_DATA_VERSION) return true;
  return Array.isArray(raw.combinations);
}

function asStringArray(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(x => String(x).trim()).filter(Boolean);
  return out;
}

export function parseApiVariantsData(
  raw: Record<string, unknown> | null | undefined,
  hasVariationsFromProduct: boolean,
  productDefaults?: { price: string; discount: string; discountType: string; stock: string },
): VariantsEditorState {
  const defaults = productDefaults ?? {
    price: "0",
    discount: "0",
    discountType: "flat",
    stock: "0",
  };

  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) {
    return {
      enabled: false,
      attributeRows: [{ name: "", valuesCsv: "" }],
      combinations: [],
    };
  }

  if (isVariantsDataV2(raw)) {
    const attrsRaw = raw.attributes;
    const attributes: Record<string, string[]> =
      attrsRaw && typeof attrsRaw === "object" && !Array.isArray(attrsRaw)
        ? Object.fromEntries(
            Object.entries(attrsRaw as Record<string, unknown>).map(([k, v]) => {
              const arr = asStringArray(v);
              return [k, arr ?? []];
            }),
          )
        : {};
    const order = Array.isArray(raw.attributeOrder)
      ? (raw.attributeOrder as unknown[]).map(x => String(x))
      : undefined;
    const attributeRows =
      Object.keys(attributes).length > 0
        ? parseAttributeRowsFromRecord(attributes, order)
        : [{ name: "", valuesCsv: "" }];

    const combosRaw = raw.combinations;
    const combinations: VariantCombinationEdit[] = Array.isArray(combosRaw)
      ? (combosRaw as unknown[]).map(item => {
          if (!item || typeof item !== "object") return defaultCombinationRow("");
          const o = item as Record<string, unknown>;
          const key = String(o.key ?? "");
          const dt = o.discountType === "percentage" ? "percentage" : "flat";
          return {
            key,
            primary: !!o.primary,
            price: String(o.price ?? "0"),
            discount: String(o.discount ?? "0"),
            discountType: dt,
            stock: String(o.stock ?? "0"),
            imageUrl: String(o.imageUrl ?? ""),
          };
        })
      : [];

    const enabled = !!(raw.isProductVariant ?? hasVariationsFromProduct);

    const ordered = orderedAttributesFromRows(attributeRows);
    const keys = cartesianCombinationKeys(ordered);
    const merged =
      keys.length > 0 ? mergeCombinationsForKeys(keys, combinations) : [];

    return {
      enabled,
      attributeRows: attributeRows.length ? attributeRows : [{ name: "", valuesCsv: "" }],
      combinations: enabled && keys.length > 0 ? merged : [],
    };
  }

  // Legacy v1: Record<string, string[]>
  const attributes: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === "version" || k === "combinations") continue;
    const arr = asStringArray(v);
    if (arr && arr.length) attributes[k] = arr;
  }
  const attributeRows =
    Object.keys(attributes).length > 0
      ? parseAttributeRowsFromRecord(attributes)
      : [{ name: "", valuesCsv: "" }];
  const ordered = orderedAttributesFromRows(attributeRows);
  const keys = cartesianCombinationKeys(ordered);
  const enabled = hasVariationsFromProduct && keys.length > 0;
  const baseRow: VariantCombinationEdit = {
    key: "",
    primary: true,
    price: defaults.price,
    discount: defaults.discount,
    discountType: defaults.discountType === "percentage" ? "percentage" : "flat",
    stock: defaults.stock,
    imageUrl: "",
  };
  const combinations = enabled
    ? mergeCombinationsForKeys(
        keys,
        keys.map((key, i) => ({ ...baseRow, key, primary: i === 0 })),
      )
    : [];

  return {
    enabled,
    attributeRows: attributeRows.length ? attributeRows : [{ name: "", valuesCsv: "" }],
    combinations,
  };
}

export function buildVariantsDataPayload(state: VariantsEditorState): Record<string, unknown> {
  const ordered = orderedAttributesFromRows(state.attributeRows);
  const attributes = attributesRecordFromRows(state.attributeRows);
  const attributeOrder = ordered.map(a => a.name);
  const keys = cartesianCombinationKeys(ordered);

  if (!state.enabled || keys.length === 0) {
    return {
      version: VARIANTS_DATA_VERSION,
      isProductVariant: false,
      attributeOrder,
      attributes,
      combinations: [],
    };
  }

  const combinations = normalizePrimaryCombinations(
    mergeCombinationsForKeys(keys, state.combinations).map(c => ({
      key: c.key,
      primary: c.primary,
      price: c.price || "0",
      discount: c.discount || "0",
      discountType: c.discountType,
      stock: Number.isFinite(Number(c.stock)) ? String(Math.max(0, Math.floor(Number(c.stock)))) : "0",
      imageUrl: c.imageUrl || "",
    })),
  );

  return {
    version: VARIANTS_DATA_VERSION,
    isProductVariant: true,
    attributeOrder,
    attributes,
    combinations,
  };
}

/** Primary row after normalize — for defaulting product-level price when saving. */
export function getPrimaryCombination(state: VariantsEditorState): VariantCombinationEdit | null {
  if (!state.combinations.length) return null;
  const normalized = normalizePrimaryCombinations(state.combinations);
  return normalized.find(c => c.primary) ?? normalized[0] ?? null;
}

export function sumCombinationStock(state: VariantsEditorState): number {
  return state.combinations.reduce((acc, c) => acc + (Math.max(0, Math.floor(Number(c.stock))) || 0), 0);
}

/** Parsed combination for storefront (v2 variants only). */
export type StorefrontVariantCombo = {
  key: string;
  primary: boolean;
  price: number;
  discount: number;
  discountType: VariantDiscountType;
  stock: number;
  imageUrl: string;
};

export function combinationFinalPriceNum(
  price: number,
  discount: number,
  discountType: VariantDiscountType,
): number {
  if (discount <= 0 || !Number.isFinite(price)) return Math.max(0, price);
  if (discountType === "percentage") {
    return Math.max(0, price - (price * discount) / 100);
  }
  return Math.max(0, price - discount);
}

/** Flash pivot discount on a list/MRP base (matches server `apply_flash_discount_to_base`). */
export function applyFlashDiscountNum(
  baseListPrice: number,
  flashDiscountType: string,
  flashDiscountValue: number,
): number {
  if (!Number.isFinite(baseListPrice) || flashDiscountValue <= 0) return Math.max(0, baseListPrice);
  const dt = flashDiscountType === "percentage" ? "percentage" : "flat";
  if (dt === "percentage") {
    return Math.max(0, baseListPrice - (baseListPrice * flashDiscountValue) / 100);
  }
  return Math.max(0, baseListPrice - flashDiscountValue);
}

/** v2 combinations sorted with primary first; legacy returns null. */
export function getStorefrontVariantCombinations(
  raw: Record<string, unknown> | null | undefined,
  hasVariations: boolean,
): StorefrontVariantCombo[] | null {
  if (!hasVariations || !raw || typeof raw !== "object") return null;
  if (!isVariantsDataV2(raw)) return null;
  const combos = raw.combinations;
  if (!Array.isArray(combos) || combos.length === 0) return null;
  const list: StorefrontVariantCombo[] = [];
  for (const item of combos) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const key = String(o.key ?? "").trim();
    if (!key) continue;
    const price = Number(o.price) || 0;
    const discount = Number(o.discount) || 0;
    const dt = o.discountType === "percentage" ? "percentage" : "flat";
    const stock = Math.max(0, Math.floor(Number(o.stock) || 0));
    list.push({
      key,
      primary: !!o.primary,
      price,
      discount,
      discountType: dt,
      stock,
      imageUrl: String(o.imageUrl ?? ""),
    });
  }
  if (list.length === 0) return null;
  return [...list].sort((a, b) => {
    if (a.primary === b.primary) return 0;
    return a.primary ? -1 : 1;
  });
}
