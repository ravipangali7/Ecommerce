import colors from "@/constants/colors";
import { Plus, Trash2 } from "lucide-react";

export type VariantAttrRow = { key: string; values: string[] };

/** Seed editor rows from API `variantsData` object (values are string arrays). */
export function variantsDataToRows(data: Record<string, unknown> | null | undefined): VariantAttrRow[] {
  if (!data || typeof data !== "object") return [{ key: "", values: [""] }];
  const keys = Object.keys(data);
  if (keys.length === 0) return [{ key: "", values: [""] }];
  return keys.map(key => {
    const raw = data[key];
    const values = Array.isArray(raw) ? raw.map(v => String(v)) : raw != null && raw !== "" ? [String(raw)] : [""];
    return { key, values: values.length ? values : [""] };
  });
}

export function rowsToVariantsData(rows: VariantAttrRow[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const row of rows) {
    const k = row.key.trim();
    if (!k) continue;
    out[k] = row.values.map(s => s.trim()).filter(Boolean);
  }
  return out;
}

type Props = {
  label?: string;
  rows: VariantAttrRow[];
  onChange: (next: VariantAttrRow[]) => void;
};

/** One block per attribute (e.g. color) with multiple value rows. */
export function VariantsDataEditor({ label = "Variants (options)", rows, onChange }: Props) {
  const setKey = (i: number, key: string) => {
    const next = rows.map((r, j) => (j === i ? { ...r, key } : r));
    onChange(next);
  };
  const setValue = (i: number, vi: number, val: string) => {
    const next = rows.map((r, j) => {
      if (j !== i) return r;
      const vals = [...r.values];
      vals[vi] = val;
      return { ...r, values: vals };
    });
    onChange(next);
  };
  const addValue = (i: number) => {
    const next = rows.map((r, j) => (j === i ? { ...r, values: [...r.values, ""] } : r));
    onChange(next);
  };
  const removeValue = (i: number, vi: number) => {
    const next = rows.map((r, j) => {
      if (j !== i) return r;
      const vals = r.values.filter((_, k) => k !== vi);
      return { ...r, values: vals.length ? vals : [""] };
    });
    onChange(next);
  };
  const addAttr = () => onChange([...rows, { key: "", values: [""] }]);
  const removeAttr = (i: number) => onChange(rows.filter((_, j) => j !== i));

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
        {label}
      </p>
      {rows.map((row, i) => (
        <div
          key={i}
          className="rounded-xl p-4 space-y-3"
          style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
        >
          <div className="flex gap-2 items-center flex-wrap">
            <input
              type="text"
              className="flex-1 min-w-[120px] h-10 px-3 rounded-lg text-sm font-medium"
              style={{ border: `1px solid ${colors.border}` }}
              placeholder="Attribute name (e.g. color)"
              value={row.key}
              onChange={e => setKey(i, e.target.value)}
            />
            <button type="button" className="p-2 rounded-lg" style={{ border: `1px solid ${colors.border}` }} onClick={() => removeAttr(i)}>
              <Trash2 size={16} style={{ color: colors.error }} />
            </button>
          </div>
          <p className="text-xs" style={{ color: colors.textMuted }}>
            Values
          </p>
          {row.values.map((v, vi) => (
            <div key={vi} className="flex gap-2 items-center">
              <input
                type="text"
                className="flex-1 h-9 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                placeholder="Option value"
                value={v}
                onChange={e => setValue(i, vi, e.target.value)}
              />
              <button type="button" className="p-1.5 rounded-lg" style={{ border: `1px solid ${colors.border}` }} onClick={() => removeValue(i, vi)}>
                <Trash2 size={14} style={{ color: colors.textMuted }} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="text-xs font-medium"
            style={{ color: colors.primary }}
            onClick={() => addValue(i)}
          >
            + Add value
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg"
        style={{ border: `1px solid ${colors.border}`, color: colors.primary }}
        onClick={addAttr}
      >
        <Plus size={16} /> Add attribute
      </button>
    </div>
  );
}
