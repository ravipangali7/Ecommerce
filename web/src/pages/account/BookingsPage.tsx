import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronRight } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";

type BookingRow = {
  id: number;
  name: string;
  email: string;
  date: string;
  time: string;
  status: string;
  bookingTypeName: string;
  createdAt: string;
};

const BookingsPage = () => {
  const { map: featureMap } = useFeatureSettings();
  const title = featureLabel(featureMap, "booking", "My bookings");
  const bookingActive = featureIsActive(featureMap, "booking");

  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["account", "bookings"],
    queryFn: () => apiGet<BookingRow[]>("/account/bookings/"),
    enabled: bookingActive,
  });

  if (!bookingActive) {
    return (
      <CustomerPortalLayout>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          Bookings are not available at the moment.
        </p>
      </CustomerPortalLayout>
    );
  }

  return (
    <CustomerPortalLayout>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>
            {title}
          </h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: colors.textMuted }}>
            Track pending, accepted, and completed appointments. You can cancel while status is pending.
          </p>
        </div>
        <Link
          to="/booking"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shrink-0"
          style={{ backgroundColor: colors.primary, color: colors.white }}
        >
          New booking
        </Link>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-3 mb-4 text-sm" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
          {(error as Error).message}
        </div>
      )}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      {!isLoading && !rows.length && (
        <div className="rounded-2xl p-10 text-center" style={{ backgroundColor: colors.gray50, border: `1px dashed ${colors.border}` }}>
          <CalendarDays className="w-10 h-10 mx-auto mb-3 opacity-40" style={{ color: colors.primary }} />
          <p className="text-sm mb-4" style={{ color: colors.textMuted }}>
            No bookings yet.
          </p>
          <Link to="/booking" className="text-sm font-medium" style={{ color: colors.primary }}>
            Book an appointment
          </Link>
        </div>
      )}

      <div className="space-y-3">
        {rows.map(r => (
          <Link
            key={r.id}
            to={`/account/bookings/${r.id}`}
            className="flex items-center justify-between gap-4 rounded-2xl p-4 md:p-5 transition-shadow hover:shadow-md group"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <p className="text-sm font-mono" style={{ color: colors.textMuted }}>
                  #{r.id}
                </p>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-base font-semibold truncate" style={{ color: colors.textPrimary }}>
                {r.bookingTypeName}
              </p>
              <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                {r.date} at {r.time} · {r.name}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: colors.primary }} />
          </Link>
        ))}
      </div>
    </CustomerPortalLayout>
  );
};

export default BookingsPage;
