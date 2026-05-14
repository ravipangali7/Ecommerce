import colors from "@/constants/colors";
import { Plus, Trash2 } from "lucide-react";

type Props = {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
};

/** One row per tag / string entry; add/remove in real time. */
export function StringListEditor({ label, values, onChange, placeholder = "…" }: Props) {
  const rows = values.length > 0 ? values : [""];
  const update = (i: number, v: string) => {
    const next = [...rows];
    next[i] = v;
    onChange(next);
  };
  const remove = (i: number) => {
    const next = rows.filter((_, j) => j !== i);
    onChange(next.length ? next : [""]);
  };
  const add = () => onChange([...rows, ""]);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
        {label}
      </p>
      {rows.map((v, i) => (
        <div key={i} className="flex gap-2 items-center">
          <input
            type="text"
            className="flex-1 h-10 px-3 rounded-lg text-sm"
            style={{ border: `1px solid ${colors.border}` }}
            value={v}
            placeholder={placeholder}
            onChange={e => update(i, e.target.value)}
          />
          <button
            type="button"
            className="p-2 rounded-lg"
            style={{ border: `1px solid ${colors.border}` }}
            onClick={() => remove(i)}
            aria-label="Remove row"
          >
            <Trash2 size={16} style={{ color: colors.error }} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg"
        style={{ border: `1px solid ${colors.border}`, color: colors.primary }}
        onClick={add}
      >
        <Plus size={16} /> Add row
      </button>
    </div>
  );
}

/** Normalize for API: drop empties. */
export function normalizeStringList(values: string[]): string[] {
  return values.map(s => s.trim()).filter(Boolean);
}
