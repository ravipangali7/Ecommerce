import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppDialogs } from "@/components/providers/AppDialogProvider";
import AdminLayout from "@/components/layout/AdminLayout";
import { ImageUploadPreview } from "@/components/admin/ImageUploadPreview";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminListRowActions } from "@/components/admin/AdminListRowActions";
import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import colors from "@/constants/colors";
import { apiDelete, apiGet, apiPatchForm, apiPostForm } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";

const PREFIX = "/admin/flash-deals";

type Line = { id?: number; productId: string; discountType: string; discountValue: string };
type ProductOption = { id: number; name: string; sku: string };

type DealList = {
  id: number;
  title: string;
  startTime: string;
  endTime: string;
  bannerImage: string | null;
  productCount: number;
};

type DealDetail = DealList & {
  lines: {
    id: number;
    productId: number;
    productName: string;
    productSku: string;
    discountType: string;
    discountValue: string;
  }[];
};

function DealList() {
  const { confirm } = useAppDialogs();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>("startTime");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sortBy, sortDir]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25 };
    if (debouncedSearch) q.search = debouncedSearch;
    if (sortBy) {
      q.sortBy = sortBy;
      q.sortDir = sortDir;
    }
    return q;
  }, [page, debouncedSearch, sortBy, sortDir]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "/admin/flash-deals/", listQuery],
    queryFn: () =>
      apiGet<AdminListResponse<DealList> | DealList[]>("/admin/flash-deals/", { query: listQuery }),
  });
  const rows = useMemo(() => (data ? unwrapAdminList(data as AdminListResponse<DealList>) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      const d = data as AdminListResponse<DealList>;
      return { count: d.count, totalPages: d.totalPages, limit: d.limit, page: d.page };
    }
    return { count: rows.length, totalPages: 1, limit: 25, page: 1 };
  }, [data, rows.length]);

  const del = useMutation({
    mutationFn: (id: number) => apiDelete(`/admin/flash-deals/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "/admin/flash-deals/"] }),
  });

  const onSort = useCallback(
    (key: string) => {
      if (sortBy === key) setSortDir(d => (d === "asc" ? "desc" : "asc"));
      else {
        setSortBy(key);
        setSortDir(key === "title" ? "asc" : "desc");
      }
    },
    [sortBy],
  );

  const th = (label: string, key?: string) => {
    if (!key) {
      return (
        <th key={label} className="text-left px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
          {label}
        </th>
      );
    }
    const active = sortBy === key;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th key={key} className="text-left px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
        <button type="button" className="inline-flex items-center gap-1 hover:opacity-80" onClick={() => onSort(key)}>
          {label}
          <Icon size={14} className={active ? "" : "opacity-40"} aria-hidden />
        </button>
      </th>
    );
  };

  return (
    <AdminLayout>
      <AdminListToolbar
        title="Flash deals"
        count={meta.count}
        newTo={`${PREFIX}/new`}
        extra={
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
            <input
              type="search"
              placeholder="Search title or product…"
              className="w-full h-10 pl-9 pr-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
            />
          </div>
        }
      />
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      <div className="rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {th("Title", "title")}
              {th("Start", "startTime")}
              {th("End", "endTime")}
              <th className="text-left px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                Products
              </th>
              <th className="text-right px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(d => (
              <tr key={d.id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                <td className="px-4 py-2 font-medium">{d.title}</td>
                <td className="px-4 py-2 text-xs" style={{ color: colors.textMuted }}>{new Date(d.startTime).toLocaleString()}</td>
                <td className="px-4 py-2 text-xs" style={{ color: colors.textMuted }}>{new Date(d.endTime).toLocaleString()}</td>
                <td className="px-4 py-2">{d.productCount}</td>
                <td className="px-4 py-2 whitespace-nowrap text-right">
                  <AdminListRowActions
                    className="justify-end"
                    viewTo={`${PREFIX}/${d.id}`}
                    editTo={`${PREFIX}/${d.id}/edit`}
                    onDestructive={() => {
                      void (async () => {
                        if (await confirm(`Delete “${d.title}”? This cannot be undone.`)) del.mutate(d.id);
                      })();
                    }}
                  />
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
    </AdminLayout>
  );
}

function DealView() {
  const { id } = useParams();
  const pid = Number(id);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", `/admin/flash-deals/${pid}/`],
    queryFn: () => apiGet<DealDetail>(`/admin/flash-deals/${pid}/`),
    enabled: Number.isFinite(pid),
  });

  return (
    <AdminLayout>
      <div className="mb-4">
        <Link to={PREFIX} className="text-sm font-medium" style={{ color: colors.primary }}>← Flash deals</Link>
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {data && (
        <div className="rounded-xl p-6 space-y-4 max-w-3xl" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>{data.title}</h1>
          {data.bannerImage && <img src={data.bannerImage} alt="" className="max-h-40 rounded-lg object-cover w-full" loading="lazy" />}
          <table className="w-full text-sm">
            <thead>
              <tr style={{ backgroundColor: colors.gray50 }}>
                <th className="text-left px-2 py-2">Product</th>
                <th className="text-left px-2 py-2">Type</th>
                <th className="text-left px-2 py-2">Value</th>
              </tr>
            </thead>
            <tbody>
              {data.lines?.map(l => (
                <tr key={l.id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                  <td className="px-2 py-2">
                    <span className="font-medium" style={{ color: colors.textPrimary }}>{l.productName}</span>
                    {l.productSku ? (
                      <span className="text-xs block font-mono mt-0.5" style={{ color: colors.textMuted }}>SKU {l.productSku}</span>
                    ) : null}
                  </td>
                  <td className="px-2 py-2">{l.discountType}</td>
                  <td className="px-2 py-2">{formatPrice(numPrice(l.discountValue))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link to={`${PREFIX}/${pid}/edit`} className="inline-block px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: colors.primary }}>Edit</Link>
        </div>
      )}
    </AdminLayout>
  );
}

function DealForm({ mode }: { mode: "create" | "edit" }) {
  const { alert } = useAppDialogs();
  const { id } = useParams();
  const pid = mode === "edit" ? Number(id) : NaN;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: existing, isLoading } = useQuery({
    queryKey: ["admin", `/admin/flash-deals/${pid}/`],
    queryFn: () => apiGet<DealDetail>(`/admin/flash-deals/${pid}/`),
    enabled: mode === "edit" && Number.isFinite(pid),
  });

  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[]>([{ productId: "", discountType: "flat", discountValue: "0" }]);
  const { data: productOptions = [] } = useQuery({
    queryKey: ["admin", "/admin/products/", "picker"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<ProductOption> | ProductOption[]>("/admin/products/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<ProductOption>);
    },
  });

  useEffect(() => {
    if (mode === "create") {
      setTitle("");
      setStartTime("");
      setEndTime("");
      setBannerFile(null);
      setLines([{ productId: "", discountType: "flat", discountValue: "0" }]);
    }
  }, [mode]);

  useEffect(() => {
    if (mode === "edit" && existing) {
      setTitle(existing.title);
      setStartTime(existing.startTime.slice(0, 16));
      setEndTime(existing.endTime.slice(0, 16));
      setBannerFile(null);
      setLines(
        existing.lines?.length
          ? existing.lines.map(l => ({
              id: l.id,
              productId: String(l.productId),
              discountType: l.discountType,
              discountValue: l.discountValue,
            }))
          : [{ productId: "", discountType: "flat", discountValue: "0" }],
      );
    }
  }, [mode, existing]);

  const save = useMutation({
    mutationFn: async () => {
      const linesPayload = lines
        .filter(l => l.productId.trim())
        .map(l => ({
          productId: Number(l.productId),
          discountType: l.discountType,
          discountValue: String(l.discountValue || "0"),
        }));
      const fd = new FormData();
      fd.append("title", title);
      fd.append("startTime", startTime.length === 16 ? `${startTime}:00` : startTime);
      fd.append("endTime", endTime.length === 16 ? `${endTime}:00` : endTime);
      fd.append("lines", JSON.stringify(linesPayload));
      if (bannerFile) fd.append("bannerImage", bannerFile);
      if (mode === "create") return apiPostForm<DealDetail>("/admin/flash-deals/", fd);
      return apiPatchForm<DealDetail>(`/admin/flash-deals/${pid}/`, fd);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "/admin/flash-deals/"] });
      navigate(PREFIX);
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startTime || !endTime) {
      void alert({
        title: "Missing fields",
        description: "Title and start/end times are required before you can save this flash deal.",
      });
      return;
    }
    save.mutate();
  };

  if (mode === "edit" && isLoading) {
    return (
      <AdminLayout>
        <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="mb-4">
        <Link to={PREFIX} className="text-sm font-medium" style={{ color: colors.primary }}>← Flash deals</Link>
      </div>
      <form onSubmit={onSubmit} className="rounded-xl p-6 max-w-2xl space-y-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>{mode === "create" ? "Add flash deal" : "Edit flash deal"}</h1>
        {save.isError && <p className="text-sm" style={{ color: colors.error }}>{(save.error as Error).message}</p>}
        <label className="block text-sm space-y-1">
          <span style={{ color: colors.textSecondary }}>Title</span>
          <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={title} onChange={e => setTitle(e.target.value)} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm space-y-1">
            <span style={{ color: colors.textSecondary }}>Start</span>
            <input type="datetime-local" className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={startTime} onChange={e => setStartTime(e.target.value)} />
          </label>
          <label className="text-sm space-y-1">
            <span style={{ color: colors.textSecondary }}>End</span>
            <input type="datetime-local" className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={endTime} onChange={e => setEndTime(e.target.value)} />
          </label>
        </div>
        <ImageUploadPreview
          label="Banner image"
          selectedFile={bannerFile ?? undefined}
          onFileChange={file => setBannerFile(file ?? null)}
          existingUrl={mode === "edit" ? existing?.bannerImage : undefined}
        />
        <div className="space-y-2">
          <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Products & discounts</p>
          {lines.map((line, i) => (
            <div key={i} className="flex flex-wrap gap-2 items-end p-3 rounded-lg" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
              <label className="text-xs space-y-1">
                <span style={{ color: colors.textMuted }}>Product</span>
                <AdminSearchableSelect
                  className="h-9 rounded-lg text-sm min-w-[220px]"
                  value={line.productId}
                  onChange={value => setLines(ls => ls.map((x, j) => (j === i ? { ...x, productId: value } : x)))}
                  options={[
                    { value: "", label: "- Select product -" },
                    ...productOptions.map(p => ({ value: String(p.id), label: `${p.name} (${p.sku})` })),
                  ]}
                  placeholder="- Select product -"
                  searchPlaceholder="Search product..."
                />
              </label>
              <AdminSearchableSelect
                className="h-9 rounded-lg text-sm min-w-[150px]"
                value={line.discountType}
                onChange={value => setLines(ls => ls.map((x, j) => (j === i ? { ...x, discountType: value } : x)))}
                options={[
                  { value: "flat", label: "Flat" },
                  { value: "percentage", label: "Percentage" },
                ]}
                placeholder="Discount type"
                searchPlaceholder="Search discount type..."
              />
              <label className="text-xs space-y-1">
                <span style={{ color: colors.textMuted }}>Value</span>
                <input type="number" step="0.01" className="h-9 px-2 rounded-lg text-sm w-28" style={{ border: `1px solid ${colors.border}` }} value={line.discountValue} onChange={e => setLines(ls => ls.map((x, j) => (j === i ? { ...x, discountValue: e.target.value } : x)))} />
              </label>
              <button type="button" className="text-xs text-red-600" onClick={() => setLines(ls => ls.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="text-sm font-medium" style={{ color: colors.primary }} onClick={() => setLines(ls => [...ls, { productId: "", discountType: "flat", discountValue: "0" }])}>+ Add product line</button>
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={save.isPending} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: colors.primary }}>{save.isPending ? "Saving…" : "Save"}</button>
          <Link to={PREFIX} className="px-4 py-2 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }}>Cancel</Link>
        </div>
      </form>
    </AdminLayout>
  );
}

export default function FlashDealCrud() {
  return (
    <Routes>
      <Route index element={<DealList />} />
      <Route path="new" element={<DealForm mode="create" />} />
      <Route path=":id" element={<DealView />} />
      <Route path=":id/edit" element={<DealForm mode="edit" />} />
    </Routes>
  );
}
