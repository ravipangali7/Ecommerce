import { Link } from "react-router-dom";
import { Ban, Eye, Pencil, Trash2 } from "lucide-react";
import colors from "@/constants/colors";
import { cn } from "@/lib/utils";

const btnClass =
  "inline-flex items-center justify-center rounded-lg p-1.5 transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1";

export type AdminListRowActionsProps = {
  viewTo: string;
  editTo: string;
  onDestructive?: () => void;
  destructiveMode?: "delete" | "deactivate";
  className?: string;
};

export function AdminListRowActions({
  viewTo,
  editTo,
  onDestructive,
  destructiveMode = "delete",
  className,
}: AdminListRowActionsProps) {
  const destructiveLabel = destructiveMode === "deactivate" ? "Deactivate" : "Delete";
  return (
    <div className={cn("inline-flex items-center gap-0.5", className)}>
      <Link
        to={viewTo}
        className={btnClass}
        style={{ color: colors.primary }}
        title="View"
        aria-label="View"
      >
        <Eye size={17} strokeWidth={2} />
      </Link>
      <Link
        to={editTo}
        className={btnClass}
        style={{ color: colors.primary }}
        title="Edit"
        aria-label="Edit"
      >
        <Pencil size={17} strokeWidth={2} />
      </Link>
      {onDestructive ? (
        <button
          type="button"
          className={btnClass}
          style={{ color: colors.error }}
          title={destructiveLabel}
          aria-label={destructiveLabel}
          onClick={onDestructive}
        >
          {destructiveMode === "deactivate" ? (
            <Ban size={17} strokeWidth={2} />
          ) : (
            <Trash2 size={17} strokeWidth={2} />
          )}
        </button>
      ) : null}
    </div>
  );
}
