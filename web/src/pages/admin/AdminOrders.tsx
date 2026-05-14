import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { isAdminListResponse, unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type OrderRow = {
  id: number;
  orderNumber: string;
  customerName: string;
  orderType?: "delivery" | "pickup";
  pickupLocationName?: string;
  pickupDateTime?: string;
  total: string;
  orderStatus: string;
  paymentStatus: string;
  placedAt: string;
  items: { id: number }[];
  ncmVendorOrderId?: number | null;
  ncmTrackId?: string;
  ncmLastDeliveryStatus?: string;
  ncmStatusUpdatedAt?: string;
  ncmTrackingUrl?: string;
};

type NcmBulkOkRow = {
  id: number;
  ok: true;
  ncmTrackId: string;
  ncmLastDeliveryStatus: string;
  ncmStatusUpdatedAt: string;
  ncmTrackingUrl: string;
};

function isNcmBulkOkRow(r: { id: number; ok?: boolean }): r is NcmBulkOkRow {
  return r.ok === true && "ncmLastDeliveryStatus" in r;
}

const ORDER_STATUSES = ["pending", "processing", "delivered", "completed", "cancelled"] as const;
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;

const AdminOrders = () => {
  const location = useLocation();
  const qc = useQueryClient();
  const ncmListSyncDoneRef = useRef<string | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>("placedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [orderStatus, setOrderStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const pickupOnly = location.pathname === "/admin/pickup-orders";

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sortBy, sortDir, orderStatus, paymentStatus]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25 };
    if (debouncedSearch) q.search = debouncedSearch;
    if (sortBy) {
      q.sortBy = sortBy;
      q.sortDir = sortDir;
    }
    if (orderStatus) q.orderStatus = orderStatus;
    if (paymentStatus) q.paymentStatus = paymentStatus;
    if (pickupOnly) q.orderType = "pickup";
    return q;
  }, [page, debouncedSearch, sortBy, sortDir, orderStatus, paymentStatus, pickupOnly]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "orders", listQuery],
    queryFn: () =>
      apiGet<AdminListResponse<OrderRow>>("/admin/orders/", { query: listQuery }),
  });

  const listCacheKey = useMemo(() => JSON.stringify(listQuery), [listQuery]);

  useEffect(() => {
    if (!data || isLoading) return;
    if (!isAdminListResponse(data)) return;
    const list = unwrapAdminList(data);
    const ids = list
      .filter(o => o.ncmVendorOrderId || (o.ncmTrackId && o.ncmTrackId.trim()))
      .map(o => o.id);
    if (ids.length === 0) return;
    if (ncmListSyncDoneRef.current === listCacheKey) return;

    let cancelled = false;
    void apiPost<{ results: Array<{ id: number; ok?: boolean } & Record<string, unknown>> }>(
      "/admin/orders/ncm/refresh-bulk/",
      { orderIds: ids },
    )
      .then(res => {
        if (cancelled) return;
        qc.setQueryData(["admin", "orders", listQuery], prev => {
          if (!prev || !isAdminListResponse(prev)) return prev;
          const byId = new Map<number, NcmBulkOkRow>();
          for (const r of res.results ?? []) {
            if (isNcmBulkOkRow(r)) byId.set(r.id, r);
          }
          if (byId.size === 0) return prev;
          return {
            ...prev,
            results: prev.results.map((row: OrderRow) => {
              const u = byId.get(row.id);
              if (!u) return row;
              return {
                ...row,
                ncmTrackId: u.ncmTrackId,
                ncmLastDeliveryStatus: u.ncmLastDeliveryStatus,
                ncmStatusUpdatedAt: u.ncmStatusUpdatedAt,
                ncmTrackingUrl: u.ncmTrackingUrl,
              };
            }),
          };
        });
        ncmListSyncDoneRef.current = listCacheKey;
      })
      .catch(() => {
        if (!cancelled) ncmListSyncDoneRef.current = null;
      });

    return () => {
      cancelled = true;
    };
  }, [data, isLoading, listCacheKey, listQuery, qc]);

  const orders = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return {
        count: data.count,
        totalPages: data.totalPages,
        limit: data.limit,
        page: data.page,
      };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  const onSort = useCallback(
    (key: string) => {
      if (sortBy === key) setSortDir(d => (d === "asc" ? "desc" : "asc"));
      else {
        setSortBy(key);
        setSortDir(key === "placedAt" || key === "total" || key === "id" ? "desc" : "asc");
      }
    },
    [sortBy],
  );

  const th = (label: string, key?: string) => {
    if (!key) {
      return (
        <th className="text-left text-xs uppercase font-semibold px-4 py-3" style={{ color: colors.gray700 }}>
          {label}
        </th>
      );
    }
    const active = sortBy === key;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className="text-left text-xs uppercase font-semibold px-4 py-3" style={{ color: colors.gray700 }}>
        <button type="button" className="inline-flex items-center gap-1 hover:opacity-80" onClick={() => onSort(key)}>
          {label}
          <Icon size={14} className={active ? "" : "opacity-40"} aria-hidden />
        </button>
      </th>
    );
  };

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        {pickupOnly ? "Pickup Orders" : "Orders"}
      </h1>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}
      <div className="flex gap-2 mb-4 flex-wrap">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
          <input
            type="search"
            placeholder="Search order #, customer, product, phone…"
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </div>
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={orderStatus}
          onChange={setOrderStatus}
          options={[{ value: "", label: "Order status: All" }, ...ORDER_STATUSES.map(s => ({ value: s, label: s }))]}
          placeholder="Order status: All"
          searchPlaceholder="Search order status..."
        />
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={paymentStatus}
          onChange={setPaymentStatus}
          options={[{ value: "", label: "Payment: All" }, ...PAYMENT_STATUSES.map(s => ({ value: s, label: s }))]}
          placeholder="Payment: All"
          searchPlaceholder="Search payment status..."
        />
      </div>

      <div className="hidden md:block rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {th("Order#", "orderNumber")}
              {th("Customer")}
              {th("Items")}
              {th("Type", "orderType")}
              {th("Total", "total")}
              {th("Payment", "paymentStatus")}
              {th("Status", "orderStatus")}
              {th("NCM")}
              {th("Date", "placedAt")}
            </tr>
          </thead>
          <tbody>
            {orders.map(o => (
              <tr key={o.id} className="hover:bg-gray-50" style={{ borderBottom: `1px solid ${colors.border}` }}>
                <td className="px-4 py-3 text-sm font-medium">
                  <Link to={`/admin/orders/${o.id}`} className="hover:underline" style={{ color: colors.primary }}>
                    {o.orderNumber}
                  </Link>
                </td>
                <td className="px-4 py-3 text-sm" style={{ color: colors.textPrimary }}>
                  {o.customerName}
                </td>
                <td className="px-4 py-3 text-sm" style={{ color: colors.textSecondary }}>
                  {o.items?.length ?? 0}
                </td>
                <td className="px-4 py-3 text-xs" style={{ color: colors.textSecondary }}>
                  {o.orderType === "pickup" ? (
                    <span
                      className="inline-flex items-center px-2 py-1 rounded-full font-semibold"
                      style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
                    >
                      Pickup
                    </span>
                  ) : (
                    "Delivery"
                  )}
                  {o.orderType === "pickup" && o.pickupLocationName ? (
                    <p className="mt-1 text-[11px] line-clamp-2" style={{ color: colors.textMuted }}>
                      {o.pickupLocationName}
                      {o.pickupDateTime ? ` · ${new Date(o.pickupDateTime).toLocaleString()}` : ""}
                    </p>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-sm font-medium">{formatPrice(numPrice(o.total))}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={o.paymentStatus} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={o.orderStatus} />
                </td>
                <td className="px-4 py-3 text-xs max-w-[140px]" style={{ color: colors.textSecondary }}>
                  {o.ncmVendorOrderId || (o.ncmTrackId && o.ncmTrackId.trim()) ? (
                    o.ncmLastDeliveryStatus ? (
                      <span className="line-clamp-2" title={o.ncmLastDeliveryStatus}>
                        {o.ncmLastDeliveryStatus}
                      </span>
                    ) : (
                      <span style={{ color: colors.textMuted }}>—</span>
                    )
                  ) : (
                    <span style={{ color: colors.textMuted }}>—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm" style={{ color: colors.textMuted }}>
                  {new Date(o.placedAt).toLocaleString()}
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

      <div className="md:hidden space-y-3">
        {orders.map(o => (
          <div key={o.id} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <Link to={`/admin/orders/${o.id}`} className="text-sm font-semibold hover:underline" style={{ color: colors.primary }}>
                {o.orderNumber}
              </Link>
              <StatusBadge status={o.orderStatus} />
            </div>
            <p className="text-sm" style={{ color: colors.textPrimary }}>
              {o.customerName}
            </p>
            <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
              {o.orderType === "pickup"
                ? `Pickup${o.pickupLocationName ? ` · ${o.pickupLocationName}` : ""}`
                : "Delivery"}
            </p>
            <div className="flex items-center justify-between mt-2">
              <p className="text-sm font-bold">{formatPrice(numPrice(o.total))}</p>
              <p className="text-xs" style={{ color: colors.textMuted }}>
                {new Date(o.placedAt).toLocaleDateString()}
              </p>
            </div>
            {(o.ncmVendorOrderId || (o.ncmTrackId && o.ncmTrackId.trim())) && o.ncmLastDeliveryStatus ? (
              <p className="text-xs mt-2 line-clamp-2" style={{ color: colors.textSecondary }} title={o.ncmLastDeliveryStatus}>
                NCM: {o.ncmLastDeliveryStatus}
              </p>
            ) : null}
          </div>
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

export default AdminOrders;
