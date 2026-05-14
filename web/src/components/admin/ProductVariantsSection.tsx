import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import colors from "@/constants/colors";
import { AdminFormToggle } from "@/components/admin/AdminFormToggle";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import {
  MAX_VARIANT_COMBINATIONS,
  cartesianCombinationKeys,
  mergeCombinationsForKeys,
  orderedAttributesFromRows,
  type VariantAttributeRow,
  type VariantsEditorState,
} from "@/lib/productVariants";

function recomputeCombinations(prev: VariantsEditorState, nextRows: VariantAttributeRow[]): VariantsEditorState {
  const ordered = orderedAttributesFromRows(nextRows);
  const keys = cartesianCombinationKeys(ordered);
  if (!prev.enabled || keys.length === 0) {
    return { ...prev, attributeRows: nextRows, combinations: [] };
  }
  if (keys.length > MAX_VARIANT_COMBINATIONS) {
    return { ...prev, attributeRows: nextRows, combinations: mergeCombinationsForKeys(keys, prev.combinations) };
  }
  return {
    ...prev,
    attributeRows: nextRows,
    combinations: mergeCombinationsForKeys(keys, prev.combinations),
  };
}

type Props = {
  variantsState: VariantsEditorState;
  onVariantsStateChange: (next: VariantsEditorState) => void;
  onVariantImageFile: (combinationKey: string, file: File | undefined) => void;
  variantImageFiles?: Record<string, File | undefined>;
  existingImages?: { variation: string; url: string }[];
};

export function ProductVariantsSection({
  variantsState,
  onVariantsStateChange,
  onVariantImageFile,
  variantImageFiles = {},
  existingImages = [],
}: Props) {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const setEnabled = (enabled: boolean) => {
    if (!enabled) {
      onVariantsStateChange({
        ...variantsState,
        enabled: false,
        combinations: [],
      });
      return;
    }
    const next = recomputeCombinations({ ...variantsState, enabled: true }, variantsState.attributeRows);
    onVariantsStateChange(next);
  };

  const updateRows = (rows: VariantAttributeRow[]) => {
    onVariantsStateChange(recomputeCombinations(variantsState, rows));
  };

  const setRowName = (i: number, name: string) => {
    const rows = variantsState.attributeRows.map((r, j) => (j === i ? { ...r, name } : r));
    updateRows(rows);
  };

  const setRowCsv = (i: number, valuesCsv: string) => {
    const rows = variantsState.attributeRows.map((r, j) => (j === i ? { ...r, valuesCsv } : r));
    updateRows(rows);
  };

  const addAttrRow = () => {
    updateRows([...variantsState.attributeRows, { name: "", valuesCsv: "" }]);
  };

  const removeAttrRow = (i: number) => {
    const rows = variantsState.attributeRows.filter((_, j) => j !== i);
    updateRows(rows.length ? rows : [{ name: "", valuesCsv: "" }]);
  };

  const setPrimary = (key: string) => {
    onVariantsStateChange({
      ...variantsState,
      combinations: variantsState.combinations.map(c => ({ ...c, primary: c.key === key })),
    });
  };

  const patchCombination = (key: string, patch: Partial<(typeof variantsState.combinations)[0]>) => {
    onVariantsStateChange({
      ...variantsState,
      combinations: variantsState.combinations.map(c => (c.key === key ? { ...c, ...patch } : c)),
    });
  };

  const ordered = orderedAttributesFromRows(variantsState.attributeRows);
  const keyCount = cartesianCombinationKeys(ordered).length;

  return (
    <div className="space-y-4 rounded-xl p-4" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
      <AdminFormToggle
        id="enable-product-variants"
        alignEnd
        className="w-full"
        checked={variantsState.enabled}
        onCheckedChange={setEnabled}
        label={
          <span>
            <span className="font-medium">Enable product variants</span>
            <span className="block text-xs font-normal mt-0.5" style={{ color: colors.textMuted }}>
              Use when you have multiple colors, sizes, or specs. Base price and stock are taken from the primary variant; total stock is the sum of all variants.
            </span>
          </span>
        }
      />

      {variantsState.enabled && (
        <>
          <div className="space-y-3">
            <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Variant types</p>
            {variantsState.attributeRows.map((row, i) => (
              <div
                key={i}
                className="rounded-lg p-3 space-y-2"
                style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
              >
                <div className="flex gap-2 items-start flex-wrap">
                  <label className="text-sm space-y-1 flex-1 min-w-[140px]">
                    <span style={{ color: colors.textSecondary }}>Variant name</span>
                    <input
                      className="w-full h-10 px-3 rounded-lg text-sm"
                      style={{ border: `1px solid ${colors.border}` }}
                      placeholder="e.g. Color"
                      value={row.name}
                      onChange={e => setRowName(i, e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="p-2 rounded-lg mt-6"
                    style={{ border: `1px solid ${colors.border}` }}
                    onClick={() => removeAttrRow(i)}
                    aria-label="Remove variant type"
                  >
                    <Trash2 size={16} style={{ color: colors.error }} />
                  </button>
                </div>
                <label className="text-sm space-y-1 block">
                  <span style={{ color: colors.textSecondary }}>Values (comma-separated)</span>
                  <input
                    className="w-full h-10 px-3 rounded-lg text-sm"
                    style={{ border: `1px solid ${colors.border}` }}
                    placeholder="e.g. Red, Blue"
                    value={row.valuesCsv}
                    onChange={e => setRowCsv(i, e.target.value)}
                  />
                </label>
                <p className="text-xs" style={{ color: colors.textMuted }}>Enter values separated by commas.</p>
              </div>
            ))}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg"
              style={{ border: `1px solid ${colors.border}`, color: colors.success }}
              onClick={addAttrRow}
            >
              <Plus size={16} /> Add variant type
            </button>
          </div>

          {keyCount > MAX_VARIANT_COMBINATIONS && (
            <p className="text-xs" style={{ color: colors.warning }}>
              Too many combinations ({keyCount}). Only the first {MAX_VARIANT_COMBINATIONS} are kept.
            </p>
          )}

          {variantsState.combinations.length > 0 && (
            <div className="overflow-x-auto rounded-lg" style={{ border: `1px solid ${colors.border}` }}>
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr style={{ backgroundColor: colors.gray50 }}>
                    {["Variant", "Primary", "Price", "Discount", "Disc. type", "Stock", "Image"].map(h => (
                      <th key={h} className="text-left px-2 py-2 text-xs font-semibold whitespace-nowrap" style={{ color: colors.gray700 }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {variantsState.combinations.map(c => {
                    const rowImg = existingImages.find(im => im.variation === c.key);
                    const selectedFile = variantImageFiles[c.key];
                    return (
                      <tr key={c.key} style={{ borderTop: `1px solid ${colors.border}` }}>
                        <td className="px-2 py-2 font-medium whitespace-nowrap">{c.key}</td>
                        <td className="px-2 py-2">
                          <input
                            type="radio"
                            name="primary-variant-combo"
                            checked={c.primary}
                            onChange={() => setPrimary(c.key)}
                            className="h-4 w-4"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-1">
                            <span className="text-xs" style={{ color: colors.textMuted }}>Rs</span>
                            <input
                              type="number"
                              step="0.01"
                              className="w-24 h-9 px-2 rounded-lg text-sm"
                              style={{ border: `1px solid ${colors.border}` }}
                              value={c.price}
                              onChange={e => patchCombination(c.key, { price: e.target.value })}
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            step="0.01"
                            className="w-20 h-9 px-2 rounded-lg text-sm"
                            style={{ border: `1px solid ${colors.border}` }}
                            value={c.discount}
                            onChange={e => patchCombination(c.key, { discount: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <AdminSearchableSelect
                            className="h-9 rounded-lg text-sm max-w-[130px]"
                            value={c.discountType}
                            onChange={value => patchCombination(c.key, { discountType: value as "flat" | "percentage" })}
                            options={[
                              { value: "flat", label: "Flat" },
                              { value: "percentage", label: "Percentage" },
                            ]}
                            placeholder="Type"
                            searchPlaceholder="Search type..."
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min={0}
                            className="w-16 h-9 px-2 rounded-lg text-sm"
                            style={{ border: `1px solid ${colors.border}` }}
                            value={c.stock}
                            onChange={e => patchCombination(c.key, { stock: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div
                            className="rounded-lg border border-dashed px-2 py-1.5"
                            style={{
                              borderColor: dragOverKey === c.key ? colors.primary : colors.border,
                              backgroundColor: dragOverKey === c.key ? colors.primaryLight : "transparent",
                            }}
                            onDragOver={e => {
                              e.preventDefault();
                              setDragOverKey(c.key);
                            }}
                            onDragLeave={() => setDragOverKey(current => (current === c.key ? null : current))}
                            onDrop={e => {
                              e.preventDefault();
                              setDragOverKey(null);
                              const f = e.dataTransfer.files?.[0];
                              if (f) onVariantImageFile(c.key, f);
                            }}
                          >
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 text-xs cursor-pointer font-medium"
                              style={{ color: colors.primary }}
                              onClick={() => fileInputRefs.current[c.key]?.click()}
                            >
                              <ImageIcon size={14} />
                              <span>Add image</span>
                            </button>
                            <input
                              ref={el => {
                                fileInputRefs.current[c.key] = el;
                              }}
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={e => {
                                const f = e.target.files?.[0];
                                onVariantImageFile(c.key, f ?? undefined);
                                e.target.value = "";
                              }}
                            />
                            <p className="text-[10px] leading-tight mt-1" style={{ color: colors.textMuted }}>
                              {selectedFile ? selectedFile.name : "Click or drop image"}
                            </p>
                          </div>
                          {rowImg?.url && (
                            <img src={rowImg.url} alt="" className="mt-1 w-10 h-10 rounded object-cover" loading="lazy" />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
