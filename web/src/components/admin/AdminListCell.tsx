import { CheckCircle2, ImageOff, XCircle } from "lucide-react";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import type { ColumnSpec } from "@/pages/admin/crud/entityConfigs";

function BooleanPill({ value }: { value: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{
        backgroundColor: value ? colors.successLight : colors.gray100,
        color: value ? colors.success : colors.gray600,
      }}
    >
      {value ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />}
      {value ? "Yes" : "No"}
    </span>
  );
}

type CellProps = { row: Record<string, unknown>; col: ColumnSpec };

export function AdminListCell({ row, col }: CellProps) {
  const v = row[col.key];
  if (col.cell === "image") {
    const url = typeof v === "string" ? v : "";
    if (!url) {
      return (
        <span className="inline-flex items-center gap-1 text-xs" style={{ color: colors.textMuted }}>
          <ImageOff size={16} aria-hidden /> —
        </span>
      );
    }
    return <img src={url} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />;
  }
  if (col.cell === "money") {
    return <span className="tabular-nums font-medium">{formatPrice(numPrice(String(v ?? "0")))}</span>;
  }
  if (col.cell === "bool") {
    return <BooleanPill value={Boolean(v)} />;
  }
  if (col.cell === "status") {
    return <StatusBadge status={String(v ?? "")} />;
  }
  if (col.cell === "payment" || col.cell === "order") {
    return <StatusBadge status={String(v ?? "")} />;
  }
  if (col.cell === "rating") {
    const n = Number(v);
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium tabular-nums" style={{ color: colors.warning }}>
        ★ {Number.isFinite(n) ? n : "—"}
      </span>
    );
  }
  if (typeof v === "boolean") {
    return <BooleanPill value={v} />;
  }
  return v == null || v === "" ? <span style={{ color: colors.textMuted }}>—</span> : String(v);
}
