import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiDelete, apiGet, apiPatch } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";

type Row = {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  name: string;
  email: string;
  phone: string;
  question: string;
  answer: string;
  answeredAt: string;
  isPublic: boolean;
  isRead: boolean;
  isAnswered: boolean;
  createdAt: string;
};

const AdminProductInquiries = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isAnswered, setIsAnswered] = useState("");
  const [isPublic, setIsPublic] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, isAnswered, isPublic]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25, sortBy: "createdAt", sortDir: "desc" };
    if (debouncedSearch) q.search = debouncedSearch;
    if (isAnswered === "true" || isAnswered === "false") q.isAnswered = isAnswered;
    if (isPublic === "true" || isPublic === "false") q.isPublic = isPublic;
    return q;
  }, [page, debouncedSearch, isAnswered, isPublic]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "product-inquiries", listQuery],
    queryFn: () => apiGet<AdminListResponse<Row>>("/admin/product-inquiries/", { query: listQuery }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return { count: data.count, totalPages: data.totalPages, limit: data.limit, page: data.page };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      apiPatch<Row>(`/admin/product-inquiries/${id}/`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "product-inquiries"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not update inquiry"),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiDelete(`/admin/product-inquiries/${id}/delete/`),
    onSuccess: () => {
      toast.success("Inquiry deleted");
      qc.invalidateQueries({ queryKey: ["admin", "product-inquiries"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not delete inquiry"),
  });

  const handleReply = (row: Row) => {
    const text = (drafts[row.id] ?? row.answer ?? "").trim();
    if (!text) {
      toast.error("Please type a reply first.");
      return;
    }
    patch.mutate(
      { id: row.id, body: { answer: text } },
      {
        onSuccess: () => {
          toast.success("Reply saved");
          setDrafts(prev => {
            const next = { ...prev };
            delete next[row.id];
            return next;
          });
        },
      },
    );
  };

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Product Q&amp;A
      </h1>
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="flex-1 min-w-[200px] max-w-md relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
          <input
            type="search"
            placeholder="Search question, customer, product…"
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </div>
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={isAnswered}
          onChange={setIsAnswered}
          options={[
            { value: "", label: "Status: All" },
            { value: "false", label: "Awaiting reply" },
            { value: "true", label: "Answered" },
          ]}
          placeholder="Status: All"
          searchPlaceholder="Search status..."
        />
        <AdminSearchableSelect
          className="h-10 rounded-lg text-sm min-w-[170px]"
          value={isPublic}
          onChange={setIsPublic}
          options={[
            { value: "", label: "Visibility: All" },
            { value: "true", label: "Public" },
            { value: "false", label: "Private" },
          ]}
          placeholder="Visibility: All"
          searchPlaceholder="Search visibility..."
        />
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      <div className="space-y-3">
        {rows.map(r => {
          const draft = drafts[r.id];
          const replyValue = draft !== undefined ? draft : r.answer;
          return (
            <div
              key={r.id}
              className="rounded-xl p-4"
              style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                    {r.productName}
                    <span className="ml-2 text-xs font-normal" style={{ color: colors.textMuted }}>
                      #{r.productId}
                    </span>
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                    {r.name} · {r.email}
                    {r.phone ? ` · ${r.phone}` : ""}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {r.isAnswered ? <StatusBadge status="approved" /> : <StatusBadge status="pending" />}
                  {r.isPublic ? (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{ backgroundColor: colors.successLight, color: colors.success }}
                    >
                      Public
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{ backgroundColor: colors.gray200, color: colors.textMuted }}
                    >
                      Private
                    </span>
                  )}
                </div>
              </div>

              <div
                className="text-sm whitespace-pre-line p-3 rounded-lg mb-3"
                style={{ backgroundColor: colors.gray50, color: colors.textSecondary }}
              >
                {r.question}
              </div>

              <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                Reply
              </label>
              <textarea
                className="w-full min-h-[90px] px-3 py-2 rounded-xl text-sm mb-2"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                placeholder="Type a reply for this customer…"
                value={replyValue}
                onChange={e => setDrafts(prev => ({ ...prev, [r.id]: e.target.value }))}
                maxLength={5000}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="h-9 px-4 rounded-lg text-xs font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: colors.primary }}
                  disabled={patch.isPending}
                  onClick={() => handleReply(r)}
                >
                  {r.isAnswered ? "Update reply" : "Send reply"}
                </button>
                <button
                  type="button"
                  className="h-9 px-3 rounded-lg text-xs font-semibold disabled:opacity-50"
                  style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
                  disabled={patch.isPending || !r.isAnswered}
                  onClick={() => patch.mutate({ id: r.id, body: { isPublic: !r.isPublic } })}
                  title={r.isAnswered ? "" : "Reply first to publish"}
                >
                  {r.isPublic ? "Unpublish" : "Publish"}
                </button>
                <button
                  type="button"
                  className="h-9 px-3 rounded-lg text-xs font-semibold"
                  style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ id: r.id, body: { isRead: !r.isRead } })}
                >
                  {r.isRead ? "Mark unread" : "Mark read"}
                </button>
                <button
                  type="button"
                  className="h-9 px-3 rounded-lg text-xs font-semibold ml-auto inline-flex items-center gap-1"
                  style={{ border: `1px solid ${colors.error}`, color: colors.error }}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (confirm("Delete this inquiry? This cannot be undone.")) remove.mutate(r.id);
                  }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          );
        })}
        {!isLoading && rows.length === 0 && (
          <p className="text-sm" style={{ color: colors.textMuted }}>
            No product inquiries match the current filters.
          </p>
        )}
      </div>

      <AdminListPagination
        page={meta.page}
        totalPages={meta.totalPages}
        count={meta.count}
        limit={meta.limit}
        onPageChange={setPage}
      />
    </AdminLayout>
  );
};

export default AdminProductInquiries;
