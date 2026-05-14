import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

type Pb = {
  id: number;
  productName: string;
  quantity: number;
  status: string;
  notes: string;
  createdAt: string;
};

const PreBookingsPage = () => {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["account", "prebookings"],
    queryFn: () => apiGet<Pb[]>("/account/prebookings/"),
  });

  return (
    <CustomerPortalLayout>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>Pre-bookings</h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: colors.textMuted }}>
            Reserve upcoming stock on eligible products. You can cancel a pending request anytime from the detail page.
          </p>
        </div>
        <div
          className="hidden sm:flex h-14 w-14 rounded-2xl items-center justify-center shrink-0"
          style={{ backgroundColor: colors.accentLight, border: `1px solid ${colors.border}` }}
        >
          <CalendarClock className="w-7 h-7" style={{ color: colors.accent }} />
        </div>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-3 mb-4 text-sm" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
          {(error as Error).message}
        </div>
      )}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      {!isLoading && !rows.length && (
        <div className="rounded-2xl p-10 text-center" style={{ backgroundColor: colors.gray50, border: `1px dashed ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>No pre-bookings yet.</p>
        </div>
      )}

      <div className="space-y-3">
        {rows.map(r => (
          <Link
            key={r.id}
            to={`/account/prebookings/${r.id}`}
            className="flex items-center justify-between gap-4 rounded-2xl p-4 md:p-5 transition-shadow hover:shadow-md group"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <p className="text-sm font-mono" style={{ color: colors.textMuted }}>#{r.id}</p>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-base font-semibold truncate" style={{ color: colors.textPrimary }}>{r.productName}</p>
              <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                Qty {r.quantity} · {new Date(r.createdAt).toLocaleString()}
              </p>
              {r.notes ? <p className="text-xs mt-2 line-clamp-2" style={{ color: colors.textSecondary }}>{r.notes}</p> : null}
            </div>
            <ChevronRight className="w-5 h-5 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: colors.primary }} />
          </Link>
        ))}
      </div>
    </CustomerPortalLayout>
  );
};

export default PreBookingsPage;
