import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import colors from "@/constants/colors";

type Props = {
  title: string;
  count?: number;
  /** When omitted, “Add” is hidden (e.g. list-only taxonomy pages). */
  newTo?: string;
  extra?: ReactNode;
};

export function AdminListToolbar({ title, count, newTo, extra }: Props) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
      <div>
        <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>
          {title}
        </h1>
        {count !== undefined && (
          <span className="text-sm" style={{ color: colors.textMuted }}>
            {count} items
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {extra}
        {newTo ? (
          <Link
            to={newTo}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ backgroundColor: colors.primary }}
          >
            <Plus size={18} /> Add
          </Link>
        ) : null}
      </div>
    </div>
  );
}
