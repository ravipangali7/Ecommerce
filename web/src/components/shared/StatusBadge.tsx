import { AlertCircle, CheckCircle2, CircleDot, XCircle } from "lucide-react";
import colors from "@/constants/colors";

type BadgeVariant = "success" | "info" | "warning" | "error" | "default";

const variantStyles: Record<BadgeVariant, { bg: string; text: string }> = {
  success: { bg: colors.successLight, text: colors.success },
  info: { bg: colors.infoLight, text: colors.info },
  warning: { bg: colors.warningLight, text: colors.warning },
  error: { bg: colors.errorLight, text: colors.error },
  default: { bg: colors.gray100, text: colors.gray600 },
};

export const statusVariant = (status: string): BadgeVariant => {
  const map: Record<string, BadgeVariant> = {
    delivered: 'success', completed: 'success', approved: 'success', confirmed: 'success', active: 'success',
    processing: 'info', pending: 'info',
    shipped: 'warning',
    cancelled: 'error', rejected: 'error', failed: 'error', reported: 'warning',
    draft: 'default', inactive: 'default',
  };
  return map[status.toLowerCase()] || 'default';
};

const variantIcon = (v: BadgeVariant) => {
  const cls = "shrink-0";
  if (v === "success") return <CheckCircle2 size={13} className={cls} aria-hidden />;
  if (v === "error") return <XCircle size={13} className={cls} aria-hidden />;
  if (v === "warning") return <AlertCircle size={13} className={cls} aria-hidden />;
  if (v === "info") return <CircleDot size={13} className={cls} aria-hidden />;
  return <CircleDot size={13} className={cls} aria-hidden />;
};

const StatusBadge = ({ status, variant }: { status: string; variant?: BadgeVariant }) => {
  const v = variant || statusVariant(status);
  const style = variantStyles[v];
  return (
    <span
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize"
      style={{ backgroundColor: style.bg, color: style.text }}
    >
      {variantIcon(v)}
      {status}
    </span>
  );
};

export default StatusBadge;
