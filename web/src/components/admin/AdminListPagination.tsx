import { ChevronLeft, ChevronRight } from "lucide-react";
import colors from "@/constants/colors";

type Props = {
  page: number;
  totalPages: number;
  count: number;
  limit: number;
  onPageChange: (p: number) => void;
};

const AdminListPagination = ({ page, totalPages, count, limit, onPageChange }: Props) => {
  if (totalPages <= 1 && count <= limit) return null;
  const from = count === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, count);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
      style={{ borderTop: `1px solid ${colors.border}`, backgroundColor: colors.gray50 }}
    >
      <p style={{ color: colors.textMuted }}>
        Showing <span className="font-medium" style={{ color: colors.textPrimary }}>{from}</span>
        –
        <span className="font-medium" style={{ color: colors.textPrimary }}>{to}</span> of{" "}
        <span className="font-medium" style={{ color: colors.textPrimary }}>{count}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40"
          style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
        >
          <ChevronLeft size={16} /> Prev
        </button>
        <span className="text-xs tabular-nums px-2" style={{ color: colors.textSecondary }}>
          Page {page} / {Math.max(totalPages, 1)}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40"
          style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
        >
          Next <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default AdminListPagination;
