import { useEffect, useRef, useState } from "react";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { slugifyClient } from "@/lib/slugify";

export type SlugAvailability = "idle" | "loading" | "available" | "taken" | "error";

type Props = {
  label: string;
  value: string;
  onChange: (next: string) => void;
  resource: string;
  excludeId?: number;
  mode: "create" | "edit";
  /** Used to live-generate the slug when `autoFromSource` is true. */
  sourceValue: string;
  /** Create mode: keep slug in sync with `slugifyClient(sourceValue)` until the user edits the slug field. */
  autoFromSource: boolean;
  /** Fires when availability is unknown (empty slug), checking, or resolved. */
  onAvailabilityChange?: (state: { status: SlugAvailability; normalizedSlug: string }) => void;
};

export function AdminSlugField({
  label,
  value,
  onChange,
  resource,
  excludeId,
  mode,
  sourceValue,
  autoFromSource,
  onAvailabilityChange,
}: Props) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onAvailRef = useRef(onAvailabilityChange);
  onAvailRef.current = onAvailabilityChange;

  const [userEditedSlug, setUserEditedSlug] = useState(mode === "edit");
  const [status, setStatus] = useState<SlugAvailability>("idle");
  const [normalizedHint, setNormalizedHint] = useState("");

  useEffect(() => {
    if (!autoFromSource || userEditedSlug) return;
    onChangeRef.current(slugifyClient(sourceValue));
  }, [autoFromSource, userEditedSlug, sourceValue]);

  useEffect(() => {
    const q = value.trim();
    if (!q) {
      setStatus("idle");
      setNormalizedHint("");
      onAvailRef.current?.({ status: "idle", normalizedSlug: "" });
      return;
    }
    setStatus("loading");
    onAvailRef.current?.({ status: "loading", normalizedSlug: "" });
    const t = window.setTimeout(() => {
      const params = new URLSearchParams({ resource, slug: q });
      if (excludeId != null && Number.isFinite(excludeId)) params.set("excludeId", String(excludeId));
      void apiGet<{ normalizedSlug: string; available: boolean }>(`/admin/slug-check/?${params.toString()}`)
        .then(res => {
          setNormalizedHint(res.normalizedSlug && res.normalizedSlug !== q ? res.normalizedSlug : "");
          const next: SlugAvailability = res.available ? "available" : "taken";
          setStatus(next);
          onAvailRef.current?.({ status: next, normalizedSlug: res.normalizedSlug });
        })
        .catch(() => {
          setStatus("error");
          onAvailRef.current?.({ status: "error", normalizedSlug: "" });
        });
    }, 350);
    return () => window.clearTimeout(t);
  }, [value, resource, excludeId]);

  const hintColor =
    status === "taken" || status === "error"
      ? colors.error
      : status === "available"
        ? colors.textMuted
        : colors.textMuted;

  return (
    <label className="block text-sm space-y-1">
      <span style={{ color: colors.textSecondary }}>{label}</span>
      <input
        type="text"
        className="w-full h-10 px-3 rounded-lg text-sm"
        style={{ border: `1px solid ${status === "taken" ? colors.error : colors.border}` }}
        value={value}
        onChange={e => {
          setUserEditedSlug(true);
          const v = e.target.value;
          if (v === "" && autoFromSource) setUserEditedSlug(false);
          onChange(v);
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      <div className="text-xs min-h-[1.25rem]" style={{ color: hintColor }}>
        {status === "loading" && value.trim() ? "Checking availability…" : null}
        {status === "available" && value.trim() ? "This slug is available." : null}
        {status === "taken" && value.trim() ? "This slug is already in use. Choose another." : null}
        {status === "error" && value.trim() ? "Could not verify slug. Try again." : null}
        {normalizedHint ? (
          <span className="block mt-0.5" style={{ color: colors.textMuted }}>
            Stored as: <span className="font-mono">{normalizedHint}</span>
          </span>
        ) : null}
        {autoFromSource && !userEditedSlug ? (
          <span className="block mt-0.5" style={{ color: colors.textMuted }}>
            Generated from the title or name field as you type. Edit this field to use a custom slug.
          </span>
        ) : null}
      </div>
    </label>
  );
}
