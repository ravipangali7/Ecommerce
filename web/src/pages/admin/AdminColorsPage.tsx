import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import colors from "@/constants/colors";
import COLOR_CONSTANTS, { COLOR_KEYS, type ColorKey } from "@/constants/color_constants";
import { getActiveStorefrontTheme } from "@/lib/storefrontTheme";
import { ALL_COLOR_FIELD_SPECS, COLOR_FIELD_GROUPS, type ColorFieldSpec } from "@/lib/colorFieldSpecs";
import { apiGet, apiPut } from "@/lib/api";
import { setThemeOverrides } from "@/lib/theme";

type SettingsColorsResponse = {
  colorJson?: Partial<Record<ColorKey, string>>;
};

function buildFormState(overrides?: Partial<Record<ColorKey, string>>): Record<ColorKey, string> {
  const next = {} as Record<ColorKey, string>;
  for (const key of COLOR_KEYS) {
    next[key] = overrides?.[key]?.trim() || COLOR_CONSTANTS[key];
  }
  return next;
}

function toPayload(form: Record<ColorKey, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of COLOR_KEYS) {
    const value = form[key]?.trim();
    const fallback = COLOR_CONSTANTS[key];
    if (value && value !== fallback) {
      out[key] = value;
    }
  }
  return out;
}

const isHexColor = (value: string) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());

function ColorFieldRow({
  field,
  value,
  fallback,
  onChange,
  onReset,
}: {
  field: ColorFieldSpec;
  value: string;
  fallback: string;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  const pickerValue = isHexColor(value) ? value : isHexColor(fallback) ? fallback : "#000000";

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
            {field.label}
          </p>
          {field.hint ? (
            <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
              {field.hint}
            </p>
          ) : null}
          <p className="text-[11px] mt-1 font-mono" style={{ color: colors.textMuted }}>
            Default: {fallback}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {field.inputType === "color" ? (
            <input
              type="color"
              value={pickerValue}
              onChange={(e) => onChange(e.target.value)}
              className="h-10 w-12 rounded-lg cursor-pointer border shrink-0"
              style={{ borderColor: colors.border, backgroundColor: colors.white }}
              aria-label={`Pick ${field.label}`}
            />
          ) : null}
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 h-10 rounded-lg px-3 text-sm font-mono min-w-0"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
          />
        </div>
      </div>
      <button type="button" onClick={onReset} className="text-xs font-medium" style={{ color: colors.primary }}>
        Reset to default
      </button>
    </div>
  );
}

export default function AdminColorsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<ColorKey, string>>(() => buildFormState());

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => apiGet<SettingsColorsResponse>("/admin/settings/"),
  });

  useEffect(() => {
    if (data) setForm(buildFormState(data.colorJson));
  }, [data]);

  const previewStyle = useMemo(
    () => ({
      background: `linear-gradient(135deg, ${form.primary} 0%, ${form.secondary} 100%)`,
    }),
    [form.primary, form.secondary],
  );

  const save = useMutation({
    mutationFn: () => apiPut<SettingsColorsResponse>("/admin/settings/", { color_json: toPayload(form) }),
    onSuccess: (saved) => {
      setForm(buildFormState(saved?.colorJson));
      setThemeOverrides(saved?.colorJson);
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      qc.invalidateQueries({ queryKey: ["settings", "public"] });
    },
  });

  const resetField = (key: ColorKey) => {
    setForm((prev) => ({ ...prev, [key]: COLOR_CONSTANTS[key] }));
  };

  const resetAll = () => setForm(buildFormState());

  const setField = (key: ColorKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>
            Theme colors
          </h1>
          <p className="text-sm mt-1 max-w-2xl" style={{ color: colors.textSecondary }}>
            Customize storefront and admin colors. Values matching defaults use{" "}
            <code className="text-xs">theme_constants.ts</code> ({getActiveStorefrontTheme()} palette) as fallback.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-sm font-medium shrink-0"
          style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
        >
          <RotateCcw size={16} />
          Reset all to defaults
        </button>
      </div>

      {error ? (
        <p className="text-sm mb-4" style={{ color: colors.error }}>
          {(error as Error).message}
        </p>
      ) : null}
      {isLoading ? (
        <p className="text-sm mb-4" style={{ color: colors.textMuted }}>
          Loading…
        </p>
      ) : null}

      <div className="rounded-xl p-4 mb-6 h-20" style={{ ...previewStyle, border: `1px solid ${colors.border}` }} aria-hidden />

      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {COLOR_FIELD_GROUPS.map((group) => (
          <section
            key={group.title}
            className="rounded-xl p-4 md:p-6"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <h2 className="text-sm font-semibold mb-4" style={{ color: colors.textPrimary }}>
              {group.title}
            </h2>
            <div className="space-y-4">
              {group.fields.map((field) => (
                <ColorFieldRow
                  key={field.key}
                  field={field}
                  value={form[field.key]}
                  fallback={COLOR_CONSTANTS[field.key]}
                  onChange={(value) => setField(field.key, value)}
                  onReset={() => resetField(field.key)}
                />
              ))}
            </div>
          </section>
        ))}

        <div className="flex flex-wrap gap-3 items-center">
          <button
            type="submit"
            disabled={save.isPending}
            className="h-11 px-6 rounded-xl text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            {save.isPending ? "Saving…" : "Save theme"}
          </button>
          {save.isError ? (
            <p className="text-sm" style={{ color: colors.error }}>
              {(save.error as Error).message}
            </p>
          ) : null}
          {save.isSuccess ? (
            <p className="text-sm" style={{ color: colors.success }}>
              Theme saved. Changes apply across the site.
            </p>
          ) : null}
        </div>
      </form>

      <p className="text-xs mt-6" style={{ color: colors.textMuted }}>
        {ALL_COLOR_FIELD_SPECS.length} theme tokens · only non-default values are stored in the database.
      </p>
    </AdminLayout>
  );
}
