import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, ExternalLink, Search, X } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";

export type AdminRefundRow = {
  id: number;
  orderId: number;
  orderNumber: string;
  orderAmount: string;
  refundAmount: string;
  currency: string;
  status: string;
  customerName: string;
  customerEmail: string;
  customerReason: string;
  adminNotes: string;
  rejectedReason: string;
  createdAt: string;
  processedAt: string;
  processedByName: string;
  adminAttachmentUrl: string | null;
};

const AdminRefundsPage = () => {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"pending" | "all">("pending");
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveNoteId, setApproveNoteId] = useState<number | null>(null);
  const [approveNote, setApproveNote] = useState("");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const listQuery = useMemo(
    () => ({
      page,
      limit: 25,
      status: statusFilter === "all" ? "all" : "pending",
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }),
    [page, debouncedSearch, statusFilter],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "refunds", listQuery],
    queryFn: () => apiGet<AdminListResponse<AdminRefundRow>>("/admin/refunds/", { query: listQuery }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return { count: data.count, totalPages: data.totalPages, limit: data.limit, page: data.page };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  const approve = useMutation({
    mutationFn: ({ id, note }: { id: number; note?: string }) =>
      apiPost<AdminRefundRow>(`/admin/refunds/${id}/approve/`, { note: note ?? "" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "refunds"] });
      toast.success("Refund approved");
      setApproveNoteId(null);
      setApproveNote("");
    },
    onError: (e: Error) => toast.error(e.message || "Approve failed"),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      apiPost<AdminRefundRow>(`/admin/refunds/${id}/reject/`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "refunds"] });
      toast.success("Refund rejected");
      setRejectId(null);
      setRejectReason("");
    },
    onError: (e: Error) => toast.error(e.message || "Reject failed"),
  });

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Refunds
      </h1>
      <p className="text-sm mb-4 max-w-2xl" style={{ color: colors.textSecondary }}>
        Review customer refund requests. Approving deducts the amount from store balance and records a refund transaction.
        Rejecting requires a reason visible to your team; the customer can submit a new request if funds are still available on the order.
      </p>
      <div className="flex gap-2 mb-4 flex-wrap items-center">
        <div className="flex-1 min-w-[200px] max-w-md relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
          <input
            type="search"
            placeholder="Search customer, order #, notes…"
            className="w-full h-9 pl-9 pr-3 rounded-lg text-sm"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </div>
        {(["pending", "all"] as const).map(f => (
          <button
            key={f}
            type="button"
            className="h-9 px-4 rounded-lg text-xs font-semibold"
            style={{
              backgroundColor: statusFilter === f ? colors.primary : colors.white,
              color: statusFilter === f ? colors.white : colors.textSecondary,
              border: `1px solid ${statusFilter === f ? colors.primary : colors.border}`,
            }}
            onClick={() => setStatusFilter(f)}
          >
            {f === "pending" ? "Pending review" : "All"}
          </button>
        ))}
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}

      {!isLoading && !error && !rows.length ? (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>No refund requests in this view.</p>
        </div>
      ) : null}

      <div className="hidden lg:block rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {["#", "Order", "Customer", "Amount", "Reason", "Status", "Attachment", "Actions"].map(h => (
                <th key={h} className="text-left text-xs uppercase font-semibold px-3 py-3" style={{ color: colors.gray700 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} style={{ borderTop: `1px solid ${colors.border}` }}>
                <td className="px-3 py-2 font-mono text-xs">{r.id}</td>
                <td className="px-3 py-2">
                  <Link
                    to={`/admin/orders/${r.orderId}`}
                    className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                    style={{ color: colors.primary }}
                  >
                    {r.orderNumber || `#${r.orderId}`}
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden />
                  </Link>
                  <div className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                    Order total {formatPrice(numPrice(r.orderAmount))}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="text-xs font-medium">{r.customerName || "—"}</div>
                  <div className="text-xs" style={{ color: colors.textMuted }}>{r.customerEmail}</div>
                </td>
                <td className="px-3 py-2 font-medium">{formatPrice(numPrice(r.refundAmount))}</td>
                <td className="px-3 py-2 text-xs max-w-[220px]">
                  <span className="line-clamp-3">{r.customerReason || "—"}</span>
                </td>
                <td className="px-3 py-2">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-3 py-2">
                  {r.adminAttachmentUrl ? (
                    <a href={r.adminAttachmentUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold" style={{ color: colors.primary }}>
                      View
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1 items-center">
                    {r.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          className="h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          style={{ backgroundColor: colors.success, color: colors.white }}
                          disabled={approve.isPending}
                          onClick={() => {
                            setApproveNoteId(r.id);
                            setApproveNote("");
                          }}
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          className="h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border"
                          style={{ borderColor: colors.border, color: colors.error }}
                          onClick={() => {
                            setRejectId(r.id);
                            setRejectReason("");
                          }}
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs" style={{ color: colors.textMuted }}>
                        {r.processedAt ? new Date(r.processedAt).toLocaleString() : "—"}
                        {r.processedByName ? ` · ${r.processedByName}` : ""}
                      </span>
                    )}
                  </div>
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
          <div key={r.id} className="rounded-xl p-4 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <div className="flex justify-between items-start mb-2">
              <span className="font-mono text-xs">#{r.id}</span>
              <StatusBadge status={r.status} />
            </div>
            <p className="font-semibold">{formatPrice(numPrice(r.refundAmount))}</p>
            <p className="text-xs mt-1">
              <Link to={`/admin/orders/${r.orderId}`} className="font-semibold inline-flex items-center gap-1" style={{ color: colors.primary }}>
                {r.orderNumber || `Order #${r.orderId}`}
                <ChevronRight className="w-3.5 h-3.5" aria-hidden />
              </Link>
            </p>
            <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
              {r.customerName} · {r.customerEmail}
            </p>
            {r.customerReason ? (
              <p className="text-xs mt-2" style={{ color: colors.textSecondary }}>
                {r.customerReason}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 mt-3">
              {r.adminAttachmentUrl ? (
                <a
                  href={r.adminAttachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-w-[120px] h-9 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1"
                  style={{ borderColor: colors.border, color: colors.primary }}
                >
                  Attachment <ExternalLink className="w-3 h-3" aria-hidden />
                </a>
              ) : null}
              {r.status === "pending" ? (
                <>
                  <button
                    type="button"
                    className="flex-1 min-w-[100px] h-9 rounded-lg text-xs font-semibold"
                    style={{ backgroundColor: colors.success, color: colors.white }}
                    disabled={approve.isPending}
                    onClick={() => {
                      setApproveNoteId(r.id);
                      setApproveNote("");
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="flex-1 min-w-[100px] h-9 rounded-lg text-xs font-semibold border"
                    style={{ borderColor: colors.error, color: colors.error }}
                    onClick={() => setRejectId(r.id)}
                  >
                    Reject
                  </button>
                </>
              ) : null}
            </div>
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

      {rejectId != null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(15,23,42,0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-refund-title"
        >
          <div className="max-w-md w-full rounded-2xl p-6 shadow-xl" style={{ backgroundColor: colors.white }}>
            <h2 id="reject-refund-title" className="font-bold mb-2" style={{ color: colors.textPrimary }}>
              Reject refund
            </h2>
            <p className="text-xs mb-3" style={{ color: colors.textMuted }}>A reason is required.</p>
            <textarea
              className="w-full min-h-[100px] p-3 rounded-xl text-sm mb-4"
              style={{ border: `1px solid ${colors.border}` }}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="e.g. Request exceeds available refundable balance"
            />
            <div className="flex gap-2 justify-end">
              <button type="button" className="h-10 px-4 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} onClick={() => setRejectId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="h-10 px-4 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: colors.error }}
                disabled={reject.isPending || !rejectReason.trim()}
                onClick={() => reject.mutate({ id: rejectId, reason: rejectReason.trim() })}
              >
                {reject.isPending ? "…" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {approveNoteId != null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(15,23,42,0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-refund-title"
        >
          <div className="max-w-md w-full rounded-2xl p-6 shadow-xl" style={{ backgroundColor: colors.white }}>
            <h2 id="approve-refund-title" className="font-bold mb-2" style={{ color: colors.textPrimary }}>
              Approve refund
            </h2>
            <p className="text-xs mb-3" style={{ color: colors.textMuted }}>Optional internal note (stored on the refund record).</p>
            <textarea
              className="w-full min-h-[100px] p-3 rounded-xl text-sm mb-4"
              style={{ border: `1px solid ${colors.border}` }}
              value={approveNote}
              onChange={e => setApproveNote(e.target.value)}
              placeholder="e.g. Verified with bank / goodwill adjustment"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                className="h-10 px-4 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                onClick={() => {
                  setApproveNoteId(null);
                  setApproveNote("");
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="h-10 px-4 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: colors.success }}
                disabled={approve.isPending}
                onClick={() => approve.mutate({ id: approveNoteId, note: approveNote.trim() })}
              >
                {approve.isPending ? "…" : "Approve refund"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminRefundsPage;
