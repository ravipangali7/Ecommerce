import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";

type Row = {
  id: number;
  customerName: string;
  productId: number;
  productName: string;
  rating: number;
  review: string;
  isApproved: boolean;
  isReported: boolean;
  createdAt: string;
};

const AdminReviews = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isApproved, setIsApproved] = useState("");
  const [isReported, setIsReported] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, isApproved, isReported]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25, sortBy: "createdAt", sortDir: "desc" };
    if (debouncedSearch) q.search = debouncedSearch;
    if (isApproved === "true" || isApproved === "false") q.isApproved = isApproved;
    if (isReported === "true" || isReported === "false") q.isReported = isReported;
    return q;
  }, [page, debouncedSearch, isApproved, isReported]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "reviews", listQuery],
    queryFn: () => apiGet<AdminListResponse<Row>>("/admin/reviews/", { query: listQuery }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return { count: data.count, totalPages: data.totalPages, limit: data.limit, page: data.page };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  const patch = useMutation({
    mutationFn: ({ id, isApproved: ap }: { id: number; isApproved: boolean }) => apiPatch(`/admin/reviews/${id}/`, { isApproved: ap }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "reviews"] }),
  });

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Reviews
      </h1>
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="flex-1 min-w-[200px] max-w-md relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
          <input
            type="search"
            placeholder="Search review text, product, customer…"
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </div>
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={isApproved}
          onChange={setIsApproved}
          options={[
            { value: "", label: "Approval: All" },
            { value: "true", label: "Approved" },
            { value: "false", label: "Not approved" },
          ]}
          placeholder="Approval: All"
          searchPlaceholder="Search approval..."
        />
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={isReported}
          onChange={setIsReported}
          options={[
            { value: "", label: "Reported: All" },
            { value: "true", label: "Reported" },
            { value: "false", label: "Not reported" },
          ]}
          placeholder="Reported: All"
          searchPlaceholder="Search report status..."
        />
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      <div className="hidden md:block rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {["Product", "Customer", "Rating", "Review", "Flags", "Actions"].map(h => (
                <th key={h} className="text-left text-xs uppercase font-semibold px-4 py-3" style={{ color: colors.gray700 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                <td className="px-4 py-3 font-medium">{r.productName}</td>
                <td className="px-4 py-3 text-xs" style={{ color: colors.textMuted }}>{r.customerName}</td>
                <td className="px-4 py-3 tabular-nums" style={{ color: colors.warning }}>★ {r.rating}</td>
                <td className="px-4 py-3 max-w-xs truncate" title={r.review}>{r.review || "—"}</td>
                <td className="px-4 py-3 space-y-1">
                  {r.isApproved ? <StatusBadge status="approved" /> : <StatusBadge status="pending" />}
                  {r.isReported ? <StatusBadge status="reported" /> : null}
                </td>
                <td className="px-4 py-3">
                  {!r.isApproved ? (
                    <button
                      type="button"
                      className="h-8 px-3 rounded-lg text-xs font-medium text-white"
                      style={{ backgroundColor: colors.success }}
                      disabled={patch.isPending}
                      onClick={() => patch.mutate({ id: r.id, isApproved: true })}
                    >
                      Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="h-8 px-3 rounded-lg text-xs font-medium"
                      style={{ border: `1px solid ${colors.border}` }}
                      disabled={patch.isPending}
                      onClick={() => patch.mutate({ id: r.id, isApproved: false })}
                    >
                      Unapprove
                    </button>
                  )}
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
        {rows.map(r => (
          <div key={r.id} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <div className="flex flex-wrap justify-between gap-2 mb-2">
              <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>{r.productName}</p>
              <span className="text-xs" style={{ color: colors.textMuted }}>
                {r.rating}★ · {new Date(r.createdAt).toLocaleString()}
              </span>
            </div>
            <p className="text-xs mb-1" style={{ color: colors.textMuted }}>{r.customerName}</p>
            <p className="text-sm mb-3" style={{ color: colors.textSecondary }}>{r.review}</p>
            <div className="flex gap-2 flex-wrap">
              {!r.isApproved ? (
                <button
                  type="button"
                  className="h-8 px-3 rounded-lg text-xs font-medium text-white"
                  style={{ backgroundColor: colors.success }}
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ id: r.id, isApproved: true })}
                >
                  Approve
                </button>
              ) : (
                <button
                  type="button"
                  className="h-8 px-3 rounded-lg text-xs font-medium"
                  style={{ border: `1px solid ${colors.border}` }}
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ id: r.id, isApproved: false })}
                >
                  Unapprove
                </button>
              )}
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
    </AdminLayout>
  );
};

export default AdminReviews;
