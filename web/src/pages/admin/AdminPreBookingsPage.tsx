import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, Search } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import type { ProductSummary } from "@/components/shared/ProductSummaryCard";

export type AdminPartialPaymentMini = {
  id: number;
  paymentNumber: string;
  amount: string;
  paymentMethod: string;
  paymentStatus: string;
  screenshotUrl: string;
  rejectionReason?: string;
};

export type AdminPreBookingRow = {
  id: number;
  productId: number;
  customerId: number;
  accountName: string;
  accountEmail: string;
  accountPhone?: string;
  productName: string;
  productSlug: string;
  product: ProductSummary | null;
  quantity: number;
  status: string;
  notes: string;
  createdAt: string;
  prebookAdvance?: boolean;
  advanceDueTotal?: string;
  advancePaidTotal?: string;
  advancePendingVerification?: boolean;
  advanceSatisfied?: boolean;
  partialPayments?: AdminPartialPaymentMini[];
};

const STATUS_OPTIONS = ["all", "pending", "confirmed", "cancelled"];

const AdminPreBookingsPage = () => {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25 };
    if (debouncedSearch) q.search = debouncedSearch;
    if (statusFilter && statusFilter !== "all") q.status = statusFilter;
    return q;
  }, [page, debouncedSearch, statusFilter]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "prebookings", listQuery],
    queryFn: () => apiGet<AdminListResponse<AdminPreBookingRow>>("/admin/prebookings/", { query: listQuery }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return { count: data.count, totalPages: data.totalPages, limit: data.limit, page: data.page };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  return (
    <AdminLayout>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>
            Pre-bookings
          </h1>
          <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
            Manage advance reservations and keep customers informed.
          </p>
        </div>
        <div
          className="hidden sm:flex h-12 w-12 rounded-2xl items-center justify-center shrink-0"
          style={{ backgroundColor: colors.accentLight, border: `1px solid ${colors.border}` }}
        >
          <CalendarClock className="w-6 h-6" style={{ color: colors.accent }} />
        </div>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-3 mb-4 text-sm" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
          {(error as Error).message}
        </div>
      )}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
          <input
            type="text"
            placeholder="Search by ID, product, customer, notes…"
            className="w-full h-11 pl-10 pr-3 rounded-xl text-sm shadow-sm"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </div>
        <AdminSearchableSelect
          className="h-11 rounded-xl text-sm min-w-[180px] shadow-sm"
          value={statusFilter}
          onChange={setStatusFilter}
          options={STATUS_OPTIONS.map(s => ({ value: s, label: s === "all" ? "All statuses" : s }))}
          placeholder="All statuses"
          searchPlaceholder="Search pre-booking status..."
        />
      </div>

      {!isLoading && !rows.length && (
        <div className="rounded-2xl p-12 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>No pre-bookings match your filters.</p>
        </div>
      )}

      <div className="hidden lg:block rounded-2xl overflow-hidden shadow-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {["ID", "Customer", "Product", "Qty", "Advance", "Status", "Requested", ""].map(h => (
                <th key={h} className="text-left text-xs font-semibold uppercase tracking-wide px-4 py-3.5" style={{ color: colors.gray700 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="transition-colors hover:bg-gray-50/80" style={{ borderBottom: `1px solid ${colors.border}` }}>
                <td className="px-4 py-3.5 text-sm font-mono font-medium" style={{ color: colors.textSecondary }}>#{r.id}</td>
                <td className="px-4 py-3.5">
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>{r.accountName || "—"}</p>
                  <p className="text-xs truncate max-w-[200px]" style={{ color: colors.textMuted }}>{r.accountEmail}</p>
                </td>
                <td className="px-4 py-3.5 text-sm max-w-[200px] truncate" title={r.productName}>{r.productName}</td>
                <td className="px-4 py-3.5 text-sm tabular-nums">{r.quantity}</td>
                <td className="px-4 py-3.5 text-xs max-w-[120px]">
                  {r.prebookAdvance ? (
                    r.advancePendingVerification ? (
                      <span className="font-medium" style={{ color: colors.warning }}>Proof pending</span>
                    ) : r.advanceSatisfied ? (
                      <span className="font-medium" style={{ color: colors.success }}>Advance OK</span>
                    ) : (
                      <span style={{ color: colors.textSecondary }}>Due {formatPrice(numPrice(r.advanceDueTotal ?? "0"))}</span>
                    )
                  ) : (
                    <span style={{ color: colors.textMuted }}>—</span>
                  )}
                </td>
                <td className="px-4 py-3.5"><StatusBadge status={r.status} /></td>
                <td className="px-4 py-3.5 text-sm whitespace-nowrap" style={{ color: colors.textMuted }}>
                  {new Date(r.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <Link to={`/admin/prebookings/${r.id}`} className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: colors.primary }}>
                    View <ChevronRight className="w-4 h-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <AdminListPagination
          page={meta.page}
          totalPages={meta.totalPages}
          count={meta.count}
          limit={meta.limit}
          onPageChange={setPage}
        />
      </div>

      <div className="lg:hidden space-y-3">
        {rows.map(r => (
          <Link
            key={r.id}
            to={`/admin/prebookings/${r.id}`}
            className="block rounded-2xl p-4 transition-shadow hover:shadow-md"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="flex justify-between items-start gap-2 mb-2">
              <div>
                <p className="text-xs font-mono" style={{ color: colors.textMuted }}>#{r.id}</p>
                <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>{r.productName}</p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <p className="text-xs mb-2" style={{ color: colors.textSecondary }}>{r.accountName} · Qty {r.quantity}</p>
            <p className="text-xs" style={{ color: colors.textMuted }}>{new Date(r.createdAt).toLocaleString()}</p>
          </Link>
        ))}
        <AdminListPagination
          page={meta.page}
          totalPages={meta.totalPages}
          count={meta.count}
          limit={meta.limit}
          onPageChange={setPage}
        />
      </div>
    </AdminLayout>
  );
};

export default AdminPreBookingsPage;
