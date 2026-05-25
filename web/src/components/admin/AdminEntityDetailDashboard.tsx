import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import colors from "@/constants/colors";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { htmlWithLazyImages } from "@/lib/utils";
import type { EntityConfig, FieldSpec } from "@/pages/admin/crud/entityConfigs";

function humanizeKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, s => s.toUpperCase())
    .trim();
}

function isImageUrl(s: string): boolean {
  return /^https?:\/\//i.test(s) && /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(s);
}

function formatCellValue(key: string, v: unknown): ReactNode {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    if (isImageUrl(v)) {
      return <img src={v} alt="" className="h-9 w-9 rounded-lg object-cover" loading="lazy" />;
    }
    const moneyHint =
      /amount|total|spent|price|value|fee|discount|balance|paid|due|emi|downpayment/i.test(key) &&
      /^\d+(\.\d+)?$/.test(v.trim());
    if (moneyHint) {
      try {
        return formatPrice(numPrice(v));
      } catch {
        return v;
      }
    }
    if (v.length > 160) return `${v.slice(0, 157)}…`;
    return v;
  }
  if (Array.isArray(v)) {
    if (!v.length) return "—";
    if (v.every(item => item !== null && typeof item === "object" && !Array.isArray(item))) {
      return `${v.length} item${v.length === 1 ? "" : "s"}`;
    }
    return v.map(x => String(x)).join(", ");
  }
  if (typeof v === "object") return <span className="font-mono text-xs opacity-80">{JSON.stringify(v)}</span>;
  return String(v);
}

function collectRowKeys(rows: Record<string, unknown>[], max = 10): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const row of rows) {
    for (const k of Object.keys(row)) {
      if (seen.has(k) || seen.size >= max) continue;
      seen.add(k);
      ordered.push(k);
    }
  }
  return ordered;
}

function ObjectSummaryCard({ label, obj }: { label: string; obj: Record<string, unknown> }) {
  const entries = Object.entries(obj).filter(([, v]) => v != null && v !== "");
  if (!entries.length) {
    return (
      <div
        className="rounded-xl p-4 text-sm"
        style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
      >
        <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: colors.gray700 }}>
          {label}
        </p>
        <p style={{ color: colors.textMuted }}>Empty</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${colors.border}` }}>
      <div className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide" style={{ backgroundColor: colors.gray50, color: colors.gray700 }}>
        {label}
      </div>
      <dl className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {entries.map(([k, v]) => (
          <Fragment key={k}>
            <dt style={{ color: colors.textMuted }}>{humanizeKey(k)}</dt>
            <dd className="break-all sm:text-right sm:col-span-1" style={{ color: colors.textPrimary }}>
              {typeof v === "object" && v !== null && !Array.isArray(v) ? (
                <span className="font-mono text-xs">{JSON.stringify(v)}</span>
              ) : (
                formatCellValue(k, v)
              )}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

function RelationDataTable({ title, rows }: { title: string; rows: Record<string, unknown>[] }) {
  const keys = collectRowKeys(rows, 12);
  if (!keys.length) {
    return (
      <div className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: colors.gray700 }}>
          {title}
        </p>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          No columns to display
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
      <div className="px-4 py-3 flex items-center justify-between gap-2" style={{ backgroundColor: colors.gray50, borderBottom: `1px solid ${colors.border}` }}>
        <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
          {title}
        </p>
        <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: colors.white, color: colors.textMuted }}>
          {rows.length} rows
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[520px]">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {keys.map(k => (
                <th
                  key={k}
                  className="text-left px-3 py-2 text-xs font-semibold uppercase whitespace-nowrap"
                  style={{ color: colors.gray700 }}
                >
                  {humanizeKey(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} style={{ borderTop: `1px solid ${colors.border}` }}>
                {keys.map(k => (
                  <td key={k} className="px-3 py-2 align-top max-w-[220px] sm:max-w-none">
                    <div className="truncate sm:whitespace-normal sm:break-words">{formatCellValue(k, row[k])}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Renders nested objects / arrays from an admin detail payload (camelCase API). */
export function AdminRelationPanels({ data, excludeKeys }: { data: Record<string, unknown>; excludeKeys: Set<string> }) {
  const panels: ReactNode[] = [];
  for (const [key, raw] of Object.entries(data)) {
    if (excludeKeys.has(key) || key === "id") continue;
    if (raw == null) continue;
    const title = humanizeKey(key);
    if (Array.isArray(raw)) {
      if (!raw.length) {
        panels.push(
          <div
            key={key}
            className="rounded-xl p-4 flex items-center justify-between gap-2"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <span className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
              {title}
            </span>
            <span className="text-xs" style={{ color: colors.textMuted }}>
              No items
            </span>
          </div>,
        );
        continue;
      }
      if (raw.every(item => item !== null && typeof item === "object" && !Array.isArray(item))) {
        panels.push(<RelationDataTable key={key} title={title} rows={raw as Record<string, unknown>[]} />);
        continue;
      }
      panels.push(
        <div key={key} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm font-semibold mb-2" style={{ color: colors.textPrimary }}>
            {title}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {raw.map((item, i) => (
              <span
                key={i}
                className="text-xs px-2 py-1 rounded-lg"
                style={{ backgroundColor: colors.gray50, color: colors.textSecondary }}
              >
                {String(item)}
              </span>
            ))}
          </div>
        </div>,
      );
      continue;
    }
    if (typeof raw === "object") {
      panels.push(<ObjectSummaryCard key={key} label={title} obj={raw as Record<string, unknown>} />);
    }
  }
  if (!panels.length) return null;
  return (
    <section className="space-y-4 mt-8">
      <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: colors.gray700 }}>
        Related data
      </h2>
      <div className="grid grid-cols-1 gap-4">{panels}</div>
    </section>
  );
}

function formatFieldValue(f: FieldSpec, v: unknown): string {
  if (v == null) return "—";
  if (f.type === "tags" && Array.isArray(v)) return (v as string[]).join(", ") || "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (f.type === "textarea" || f.type === "richtext") return String(v);
  return String(v);
}

const STAT_PRIORITY = new RegExp(
  "total|count|spent|orders|points|limit|used|position|views|reading|stock|price|amount|valid|active|featured",
  "i",
);

function pickStatFields(config: EntityConfig, data: Record<string, unknown>): FieldSpec[] {
  const candidates = config.fields.filter(f => {
    if (f.type === "textarea" || f.type === "richtext" || f.type === "image" || f.type === "tags" || f.type === "fk")
      return false;
    if (f.type === "text" && (f.key === "slug" || f.key.includes("Url"))) return false;
    const v = data[f.key];
    if (v === "" || v == null) return false;
    return true;
  });
  const scored = candidates.map(f => ({ f, score: STAT_PRIORITY.test(f.key) ? 1 : 0 }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map(s => s.f);
}

/** Metrics returned on detail payloads but not declared as form fields (e.g. totalOrders on customers). */
function formatMetricCardValue(key: string, value: string): string {
  if (/orders|count|views|reading|points|position|limit|used|months|quantity|tenure|stock|sku/i.test(key) && /^\d+$/.test(value)) {
    return value;
  }
  if (/spent|amount|price|fee|discount|paid|due|revenue|subtotal|emi|downpayment|balance|value/i.test(key) && /^\d+(\.\d+)?$/.test(value)) {
    try {
      return formatPrice(numPrice(value));
    } catch {
      return value;
    }
  }
  return value;
}

function supplementalMetricEntries(data: Record<string, unknown>, config: EntityConfig, max: number): { key: string; label: string; value: string }[] {
  const used = new Set(config.fields.map(f => f.key));
  const out: { key: string; label: string; value: string }[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (used.has(k) || k === "id") continue;
    if (v === "" || v == null) continue;
    if (typeof v === "object") continue;
    if (!STAT_PRIORITY.test(k)) continue;
    out.push({
      key: k,
      label: humanizeKey(k),
      value: typeof v === "boolean" ? (v ? "Yes" : "No") : String(v),
    });
    if (out.length >= max) break;
  }
  return out;
}

export function AdminEntityDetailDashboard({
  config,
  data,
  pid,
}: {
  config: EntityConfig;
  data: Record<string, unknown>;
  pid: number;
}) {
  const fieldKeys = new Set(config.fields.map(f => f.key));
  fieldKeys.add("id");

  const title = String(data.name ?? data.title ?? data.code ?? data.place ?? `${config.title} #${pid}`);
  const subtitle =
    (typeof data.email === "string" && data.email) ||
    (typeof data.slug === "string" && data.slug && `/${data.slug}`) ||
    null;

  const heroImageField = config.fields.find(f => f.type === "image");
  const heroUrl = heroImageField && typeof data[heroImageField.key] === "string" ? String(data[heroImageField.key]) : "";

  const statFields = pickStatFields(config, data);
  const extraMetrics = supplementalMetricEntries(data, config, 6);

  return (
    <div className="max-w-6xl space-y-6">
      <div
        className="rounded-2xl overflow-hidden shadow-sm"
        style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
      >
        <div className="p-6 lg:p-8 flex flex-col lg:flex-row gap-6 lg:gap-10">
          {heroUrl ? (
            <div
              className="shrink-0 w-full max-w-[200px] mx-auto lg:mx-0 aspect-square rounded-2xl overflow-hidden bg-white"
              style={{ border: `1px solid ${colors.border}` }}
            >
              <img src={heroUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
            </div>
          ) : null}
          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>
                  {title}
                </h1>
                {subtitle ? (
                  <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
                    {subtitle}
                  </p>
                ) : null}
                <p className="text-xs mt-2 font-mono" style={{ color: colors.textMuted }}>
                  ID {pid}
                </p>
              </div>
              <Link
                to={`${config.pathPrefix}/${pid}/edit`}
                className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                style={{ backgroundColor: colors.primary }}
              >
                Edit
              </Link>
            </div>
            {statFields.length + extraMetrics.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {statFields.map(f => (
                  <div
                    key={f.key}
                    className="rounded-xl px-3 py-3"
                    style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color: colors.gray700 }}>
                      {f.label}
                    </p>
                    <p className="text-sm font-bold truncate" style={{ color: colors.textPrimary }}>
                      {f.type === "image" ? "—" : formatFieldValue(f, data[f.key])}
                    </p>
                  </div>
                ))}
                {extraMetrics.map(e => (
                  <div
                    key={e.key}
                    className="rounded-xl px-3 py-3"
                    style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color: colors.gray700 }}>
                      {e.label}
                    </p>
                    <p className="text-sm font-bold truncate" style={{ color: colors.textPrimary }}>
                      {formatMetricCardValue(e.key, e.value)}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div
        className="rounded-2xl p-6 lg:p-8 space-y-4"
        style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
      >
        <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: colors.gray700 }}>
          Record
        </h2>
        <div className="grid grid-cols-1 gap-3">
          {config.fields.map(f => (
            <div
              key={f.key}
              className="grid grid-cols-1 sm:grid-cols-[minmax(140px,200px)_1fr] gap-1 sm:gap-4 text-sm py-2 border-b last:border-0"
              style={{ borderColor: colors.border }}
            >
              <span className="font-medium" style={{ color: colors.textMuted }}>
                {f.label}
              </span>
              <span className="break-all min-w-0" style={{ color: colors.textPrimary }}>
                {f.type === "image" && typeof data[f.key] === "string" && data[f.key] ? (
                  <img src={String(data[f.key])} alt="" className="max-h-48 rounded-xl object-cover" style={{ border: `1px solid ${colors.border}` }} loading="lazy" />
                ) : f.type === "textarea" ? (
                  <pre
                    className="whitespace-pre-wrap font-sans text-sm leading-relaxed rounded-xl p-3 max-h-64 overflow-y-auto"
                    style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
                  >
                    {formatFieldValue(f, data[f.key])}
                  </pre>
                ) : f.type === "richtext" ? (
                  <div
                    className="prose prose-sm max-w-none text-sm leading-relaxed rounded-xl p-3 max-h-96 overflow-y-auto"
                    style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}`, color: colors.textSecondary }}
                    dangerouslySetInnerHTML={{ __html: htmlWithLazyImages(String(data[f.key] ?? "")) }}
                  />
                ) : (
                  formatFieldValue(f, data[f.key])
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      <AdminRelationPanels data={data} excludeKeys={fieldKeys} />
    </div>
  );
}
