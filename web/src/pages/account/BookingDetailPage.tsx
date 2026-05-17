import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { toast } from "sonner";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch } from "@/lib/api";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";

type BookingDetail = {
  id: number;
  name: string;
  email: string;
  date: string;
  time: string;
  status: string;
  rejectReason: string;
  bookingTypeName: string;
  createdAt: string;
};

const BookingDetailPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const { map: featureMap } = useFeatureSettings();
  const title = featureLabel(featureMap, "booking", "Booking");
  const bookingActive = featureIsActive(featureMap, "booking");

  const { data: row, isLoading, error } = useQuery({
    queryKey: ["account", "bookings", id],
    queryFn: () => apiGet<BookingDetail>(`/account/bookings/${id}/`),
    enabled: bookingActive && !!id,
  });

  const cancel = useMutation({
    mutationFn: () => apiPatch<BookingDetail>(`/account/bookings/${id}/`, { status: "cancelled" }),
    onSuccess: () => {
      toast.success("Booking cancelled");
      void qc.invalidateQueries({ queryKey: ["account", "bookings"] });
      void qc.invalidateQueries({ queryKey: ["account", "bookings", id] });
    },
    onError: e => toast.error((e as Error).message || "Could not cancel"),
  });

  if (!bookingActive) {
    return (
      <CustomerPortalLayout>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          Bookings are not available.
        </p>
      </CustomerPortalLayout>
    );
  }

  return (
    <CustomerPortalLayout>
      <Link to="/account/bookings" className="text-sm mb-4 inline-block" style={{ color: colors.primary }}>
        ← Back to {title.toLowerCase()}
      </Link>

      {error && (
        <div className="rounded-xl px-4 py-3 mb-4 text-sm" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
          {(error as Error).message}
        </div>
      )}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}

      {row && (
        <div className="rounded-2xl p-6 md:p-8" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ backgroundColor: colors.primaryLight }}
              >
                <CalendarDays size={22} style={{ color: colors.primary }} />
              </div>
              <div>
                <p className="text-sm font-mono" style={{ color: colors.textMuted }}>
                  #{row.id}
                </p>
                <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>
                  {row.bookingTypeName}
                </h1>
              </div>
            </div>
            <StatusBadge status={row.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide" style={{ color: colors.textMuted }}>
                Name
              </dt>
              <dd className="mt-1 font-medium" style={{ color: colors.textPrimary }}>
                {row.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide" style={{ color: colors.textMuted }}>
                Email
              </dt>
              <dd className="mt-1 font-medium" style={{ color: colors.textPrimary }}>
                {row.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide" style={{ color: colors.textMuted }}>
                Date
              </dt>
              <dd className="mt-1 font-medium" style={{ color: colors.textPrimary }}>
                {row.date}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide" style={{ color: colors.textMuted }}>
                Time
              </dt>
              <dd className="mt-1 font-medium" style={{ color: colors.textPrimary }}>
                {row.time}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide" style={{ color: colors.textMuted }}>
                Submitted
              </dt>
              <dd className="mt-1" style={{ color: colors.textSecondary }}>
                {new Date(row.createdAt).toLocaleString()}
              </dd>
            </div>
          </dl>

          {row.status === "rejected" && row.rejectReason && (
            <div
              className="mt-6 rounded-xl px-4 py-3 text-sm"
              style={{ backgroundColor: colors.errorLight, color: colors.error }}
            >
              <p className="font-medium mb-1">Reason for rejection</p>
              <p>{row.rejectReason}</p>
            </div>
          )}

          {row.status === "pending" && (
            <button
              type="button"
              className="mt-6 px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60"
              style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              {cancel.isPending ? "Cancelling…" : "Cancel booking"}
            </button>
          )}
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default BookingDetailPage;
