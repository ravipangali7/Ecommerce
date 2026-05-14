import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Minus,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppDialogs } from "@/components/providers/AppDialogProvider";
import { AdminFormToggle } from "@/components/admin/AdminFormToggle";
import { AdminSlugField } from "@/components/admin/AdminSlugField";
import AdminLayout from "@/components/layout/AdminLayout";
import { ImageUploadPreview } from "@/components/admin/ImageUploadPreview";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminListRowActions } from "@/components/admin/AdminListRowActions";
import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { ProductVariantsSection } from "@/components/admin/ProductVariantsSection";
import { AdminRichTextEditor, DEFAULT_PRODUCT_DESCRIPTION_HTML } from "@/components/admin/AdminRichTextEditor";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import colors from "@/constants/colors";
import {
  buildVariantsDataPayload,
  combinationFinalPriceNum,
  defaultCombinationRow,
  getPrimaryCombination,
  normalizePrimaryCombinations,
  orderedAttributesFromRows,
  parseApiVariantsData,
  sumCombinationStock,
  type VariantsEditorState,
} from "@/lib/productVariants";
import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { isAdminListResponse, unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type ProductRow = {
  id: number;
  name: string;
  slug: string;
  sku: string;
  stock: number;
  isActive: boolean;
  isFeatured: boolean;
  price: string;
  finalPrice: string;
  image: string;
};

type ProductImage = { id: number; variation: string; url: string; isMain?: boolean };

type TaxonomyRef = { id: number; name: string; slug: string };
type SubcategoryRef = TaxonomyRef & { categoryId?: number };
type BrandRef = { id: number; name: string; slug: string; image: string | null };

type ProductDetail = ProductRow & {
  description: string;
  shortDescription: string;
  discount: string;
  variantsData: Record<string, unknown>;
  categoryId: number | null;
  brandId: number | null;
  subcategoryId: number | null;
  childCategoryId: number | null;
  unitId: number | null;
  isPos: boolean;
  isLaunch: boolean;
  emiEligible: boolean;
  emiDownpaymentPercentage?: string;
  hasVariations: boolean;
  discountType: string;
  weight: string;
  metaTitle: string;
  metaDescription: string;
  seoKeywords: string;
  prebookAdvance: boolean;
  prebookAdvanceAmount: string;
  isGuaranteed: boolean;
  guaranteeText: string;
  isFeaturedFreeGift: boolean;
  freeProductId: number | null;
  images: ProductImage[];
  category: TaxonomyRef | null;
  subcategory: SubcategoryRef | null;
  childCategory: TaxonomyRef | null;
  brand: BrandRef | null;
};

const PREFIX = "/admin/products";

type CategoryOption = { id: number; name: string; slug: string };
type SubcategoryOption = { id: number; name: string; slug: string; categoryId: number };
type ChildCategoryOption = { id: number; name: string; slug: string; subcategoryId: number };
type BrandOption = { id: number; name: string; slug: string };
type UnitOption = { id: number; name: string };

const WIZARD_STEPS = ["Basics", "Category & brand", "Pricing & variants", "SEO & options", "Review & save"] as const;

/** URL query `tab=` values; index matches wizard step. */
const PRODUCT_FORM_TAB_KEYS = ["basics", "category", "pricing", "seo", "review"] as const;

function productFormTabToStep(tab: string | null): number {
  if (!tab) return 0;
  const i = PRODUCT_FORM_TAB_KEYS.indexOf(tab as (typeof PRODUCT_FORM_TAB_KEYS)[number]);
  return i >= 0 ? i : 0;
}

function productFormStepToTab(step: number): (typeof PRODUCT_FORM_TAB_KEYS)[number] {
  const clamped = Math.max(0, Math.min(PRODUCT_FORM_TAB_KEYS.length - 1, step));
  return PRODUCT_FORM_TAB_KEYS[clamped] ?? "basics";
}

/** Object URLs for queued `File`s; revokes previous URLs when `files` changes or on unmount. */
function useQueuedImagePreviewUrls(files: File[]) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const created = files.map(file => URL.createObjectURL(file));
    setUrls(created);
    return () => {
      for (const u of created) URL.revokeObjectURL(u);
    };
  }, [files]);
  return urls;
}

const BASICS_TOGGLES = [
  { key: "isActive" as const, label: "Active in store" },
  { key: "isFeatured" as const, label: "Featured" },
  { key: "isLaunch" as const, label: "Launch / new" },
  { key: "isPos" as const, label: "POS" },
  { key: "emiEligible" as const, label: "EMI eligible (product page)" },
];

function patchProductRowsInListCache(
  old: AdminListResponse<ProductRow> | ProductRow[] | undefined,
  productId: number,
  nextStock: number,
): AdminListResponse<ProductRow> | ProductRow[] | undefined {
  if (!old) return old;
  const mapRow = (row: ProductRow) => (row.id === productId ? { ...row, stock: nextStock } : row);
  if (Array.isArray(old)) return old.map(mapRow);
  if (isAdminListResponse<ProductRow>(old)) {
    return { ...old, results: old.results.map(mapRow) };
  }
  return old;
}

function AdminProductStockCell({
  stock,
  busy,
  onIncrement,
  onDecrement,
}: {
  stock: number;
  busy: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label="Stock">
      <button
        type="button"
        onClick={onDecrement}
        disabled={busy || stock <= 0}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-semibold transition-opacity disabled:opacity-40 disabled:pointer-events-none"
        style={{
          borderColor: colors.error,
          backgroundColor: colors.errorLight,
          color: colors.error,
        }}
        aria-label="Decrease stock by one"
      >
        <Minus size={14} strokeWidth={2.5} aria-hidden />
      </button>
      <span className="min-w-[2.5rem] text-center tabular-nums font-medium">{stock}</span>
      <button
        type="button"
        onClick={onIncrement}
        disabled={busy}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-semibold transition-opacity disabled:opacity-40 disabled:pointer-events-none"
        style={{
          borderColor: colors.success,
          backgroundColor: colors.successLight,
          color: colors.success,
        }}
        aria-label="Increase stock by one"
      >
        <Plus size={14} strokeWidth={2.5} aria-hidden />
      </button>
    </div>
  );
}

function ProductList() {
  const { confirm } = useAppDialogs();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>("createdAt");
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
    queryKey: ["admin", "/admin/products/", listQuery],
    queryFn: () =>
      apiGet<AdminListResponse<ProductRow> | ProductRow[]>("/admin/products/", { query: listQuery }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data as AdminListResponse<ProductRow>) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      const d = data as AdminListResponse<ProductRow>;
      return { count: d.count, totalPages: d.totalPages, limit: d.limit, page: d.page };
    }
    return { count: rows.length, totalPages: 1, limit: 25, page: 1 };
  }, [data, rows.length]);

  const del = useMutation({
    mutationFn: (id: number) => apiDelete(`/admin/products/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "/admin/products/"] }),
  });

  const patchStock = useMutation({
    mutationFn: async ({ id, nextStock }: { id: number; nextStock: number }) => {
      await apiPatch<ProductDetail>(`/admin/products/${id}/`, { stock: nextStock });
    },
    onMutate: async ({ id, nextStock }) => {
      await qc.cancelQueries({ queryKey: ["admin", "/admin/products/"] });
      const snapshots = qc.getQueriesData({
        queryKey: ["admin", "/admin/products/"],
        exact: false,
      });
      qc.setQueriesData(
        { queryKey: ["admin", "/admin/products/"], exact: false },
        old => patchProductRowsInListCache(old as AdminListResponse<ProductRow> | ProductRow[] | undefined, id, nextStock),
      );
      return { snapshots };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.snapshots?.forEach(([key, data]) => {
        qc.setQueryData(key, data);
      });
    },
    onSettled: (_data, _err, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin", "/admin/products/"] });
      if (vars) void qc.invalidateQueries({ queryKey: ["admin", `/admin/products/${vars.id}/`] });
    },
  });

  const onSort = useCallback(
    (key: string) => {
      if (sortBy === key) setSortDir(d => (d === "asc" ? "desc" : "asc"));
      else {
        setSortBy(key);
        setSortDir(["name", "sku"].includes(key) ? "asc" : "desc");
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
        title="Products"
        count={meta.count}
        newTo={`${PREFIX}/new`}
        extra={
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
            <input
              type="search"
              placeholder="Search name, SKU, category, brand…"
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
      <div className="rounded-xl overflow-hidden hidden md:block" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              <th className="text-left px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }} />
              {th("Name", "name")}
              {th("SKU", "sku")}
              {th("Stock", "stock")}
              {th("Price", "price")}
              {th("Active", "isActive")}
              <th className="text-right px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => (
              <tr key={p.id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                <td className="px-4 py-2">
                  <img src={p.image || "/placeholder.svg"} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />
                </td>
                <td className="px-4 py-2 font-medium">{p.name}</td>
                <td className="px-4 py-2" style={{ color: colors.textMuted }}>{p.sku}</td>
                <td className="px-4 py-2">
                  <AdminProductStockCell
                    stock={p.stock}
                    busy={patchStock.isPending && patchStock.variables?.id === p.id}
                    onIncrement={() => patchStock.mutate({ id: p.id, nextStock: p.stock + 1 })}
                    onDecrement={() => patchStock.mutate({ id: p.id, nextStock: Math.max(0, p.stock - 1) })}
                  />
                </td>
                <td className="px-4 py-2">{formatPrice(numPrice(p.finalPrice))}</td>
                <td className="px-4 py-2">
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium"
                    style={{ color: p.isActive ? colors.success : colors.gray600 }}
                  >
                    {p.isActive ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />}
                    {p.isActive ? "On" : "Off"}
                  </span>
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-right">
                  <AdminListRowActions
                    className="justify-end"
                    viewTo={`${PREFIX}/${p.id}`}
                    editTo={`${PREFIX}/${p.id}/edit`}
                    onDestructive={() => {
                      void (async () => {
                        if (await confirm(`Delete product “${p.name}”? This cannot be undone.`)) del.mutate(p.id);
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
      <div className="md:hidden space-y-2">
        {rows.map(p => (
          <div key={p.id} className="rounded-xl p-3 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <p className="font-medium">{p.name}</p>
            <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                Stock
              </span>
              <AdminProductStockCell
                stock={p.stock}
                busy={patchStock.isPending && patchStock.variables?.id === p.id}
                onIncrement={() => patchStock.mutate({ id: p.id, nextStock: p.stock + 1 })}
                onDecrement={() => patchStock.mutate({ id: p.id, nextStock: Math.max(0, p.stock - 1) })}
              />
            </div>
            <div className="flex items-center gap-0.5 mt-2">
              <AdminListRowActions
                viewTo={`${PREFIX}/${p.id}`}
                editTo={`${PREFIX}/${p.id}/edit`}
                onDestructive={() => {
                  void (async () => {
                    if (await confirm(`Delete product “${p.name}”? This cannot be undone.`)) del.mutate(p.id);
                  })();
                }}
              />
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
}

function ProductView() {
  const { id } = useParams();
  const pid = Number(id);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", `/admin/products/${pid}/`],
    queryFn: () => apiGet<ProductDetail>(`/admin/products/${pid}/`),
    enabled: Number.isFinite(pid),
  });

  useEffect(() => {
    setGalleryIdx(0);
  }, [pid, data?.id]);

  const viewModel = useMemo(() => {
    if (!data) return null;
    const raw = data.variantsData as Record<string, unknown> | unknown[];
    let variantsState: VariantsEditorState;
    if (Array.isArray(raw)) {
      const combinations: VariantsEditorState["combinations"] = raw.map(item => {
        if (!item || typeof item !== "object") return defaultCombinationRow("");
        const o = item as Record<string, unknown>;
        const dt = o.discountType === "percentage" ? "percentage" : "flat";
        return {
          key: String(o.key ?? ""),
          primary: !!o.primary,
          price: String(o.price ?? "0"),
          discount: String(o.discount ?? "0"),
          discountType: dt,
          stock: String(o.stock ?? "0"),
          imageUrl: String(o.imageUrl ?? ""),
        };
      });
      variantsState = {
        enabled: combinations.length > 0,
        attributeRows: [{ name: "", valuesCsv: "" }],
        combinations: normalizePrimaryCombinations(combinations),
      };
    } else {
      variantsState = parseApiVariantsData(raw as Record<string, unknown>, data.hasVariations, {
        price: data.price,
        discount: data.discount,
        discountType: data.discountType,
        stock: String(data.stock),
      });
    }
    const attributeLines = variantsState.enabled
      ? orderedAttributesFromRows(variantsState.attributeRows).map(a => `${a.name}: ${a.values.join(", ")}`)
      : [];
    const imgs = data.images?.length ? data.images : [];
    const variantStockTotal = variantsState.enabled ? sumCombinationStock(variantsState) : data.stock;
    return { data, variantsState, attributeLines, imgs, variantStockTotal };
  }, [data]);

  return (
    <AdminLayout>
      <div className="mb-5">
        <Link
          to={PREFIX}
          className="text-sm font-medium inline-flex items-center gap-1 rounded-lg px-1 -ml-1 py-0.5 hover:underline"
          style={{ color: colors.primary }}
        >
          ← Products
        </Link>
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {viewModel && (() => {
        const { data, variantsState, attributeLines, imgs, variantStockTotal } = viewModel;
        const mainSrc = imgs[galleryIdx]?.url || data.image || "/placeholder.svg";
        const storefrontPath = `/product/${data.slug}`;
        return (
          <div
            className="rounded-2xl overflow-hidden max-w-5xl shadow-sm"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className={`grid gap-0 ${imgs.length ? "lg:grid-cols-12" : ""}`}>
              {imgs.length > 0 && (
                <div
                  className="lg:col-span-5 p-6 lg:p-8 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r"
                  style={{ backgroundColor: colors.gray50, borderColor: colors.border }}
                >
                  <div
                    className="relative aspect-square w-full max-h-[min(420px,55vh)] mx-auto rounded-xl overflow-hidden bg-white"
                    style={{ border: `1px solid ${colors.border}` }}
                  >
                    <img src={mainSrc} alt="" className="w-full h-full object-contain p-2" loading="lazy" />
                  </div>
                  {imgs.length > 1 && (
                    <div className="flex flex-wrap gap-2 justify-center">
                      {imgs.map((im, i) => (
                        <button
                          key={im.id}
                          type="button"
                          onClick={() => setGalleryIdx(i)}
                          className="relative rounded-lg overflow-hidden shrink-0 transition"
                          style={{
                            width: 72,
                            height: 72,
                            boxShadow: galleryIdx === i ? `0 0 0 2px ${colors.primary}, 0 0 0 4px ${colors.gray50}` : undefined,
                          }}
                          title={im.variation || `Image ${i + 1}`}
                        >
                          <img src={im.url} alt="" className="w-full h-full object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className={`p-6 lg:p-8 space-y-6 ${imgs.length ? "lg:col-span-7" : ""}`}>
                <header className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>
                      {data.name}
                    </h1>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className="text-xs font-semibold uppercase px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor: data.isActive ? colors.successLight : colors.gray100,
                          color: data.isActive ? colors.success : colors.gray600,
                        }}
                      >
                        {data.isActive ? "Active" : "Inactive"}
                      </span>
                      {data.isFeatured && (
                        <span
                          className="text-xs font-semibold uppercase px-2.5 py-1 rounded-full"
                          style={{ backgroundColor: colors.accentLight, color: colors.warning }}
                        >
                          Featured
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" style={{ color: colors.textMuted }}>
                    <span>
                      SKU <span className="font-medium" style={{ color: colors.textSecondary }}>{data.sku}</span>
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline">
                      ·
                    </span>
                    <span>
                      Stock{" "}
                      <span className="font-medium" style={{ color: colors.textSecondary }}>
                        {variantsState.enabled ? variantStockTotal : data.stock}
                        {variantsState.enabled && variantsState.combinations.length > 1 ? " (variants)" : ""}
                      </span>
                    </span>
                  </div>
                  <p className="text-2xl font-bold" style={{ color: colors.textPrimary }}>
                    {formatPrice(numPrice(data.finalPrice))}
                  </p>
                  <div className="flex flex-wrap gap-3 text-sm">
                    <Link
                      to={storefrontPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium hover:underline"
                      style={{ color: colors.primary }}
                    >
                      View on store <ExternalLink className="w-3.5 h-3.5" aria-hidden />
                    </Link>
                    <span style={{ color: colors.border }} className="hidden sm:inline">
                      |
                    </span>
                    <span style={{ color: colors.textMuted }}>
                      /{data.slug}
                    </span>
                  </div>
                  {(data.category || data.brand) && (
                    <p className="text-sm" style={{ color: colors.textSecondary }}>
                      {[data.category?.name, data.subcategory?.name, data.childCategory?.name].filter(Boolean).join(" → ")}
                      {data.brand && (
                        <>
                          {data.category || data.subcategory || data.childCategory ? " · " : ""}
                          Brand: {data.brand.name}
                        </>
                      )}
                    </p>
                  )}
                </header>

                {data.shortDescription ? (
                  <section>
                    <h2 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: colors.textMuted }}>
                      Short description
                    </h2>
                    <p className="text-sm leading-relaxed rounded-lg p-4" style={{ backgroundColor: colors.gray50, color: colors.textSecondary }}>
                      {data.shortDescription}
                    </p>
                  </section>
                ) : null}

                {!imgs.length && (
                  <div
                    className="flex items-center gap-3 rounded-xl p-4 text-sm"
                    style={{ backgroundColor: colors.gray50, border: `1px dashed ${colors.border}`, color: colors.textMuted }}
                  >
                    <ImageOff className="w-5 h-5 shrink-0" aria-hidden />
                    No gallery images yet. Add images when editing this product.
                  </div>
                )}

                {variantsState.enabled && variantsState.combinations.length > 0 ? (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.textMuted }}>
                      Variants
                    </h2>
                    {attributeLines.length > 0 && (
                      <ul className="text-sm space-y-1 list-disc list-inside" style={{ color: colors.textSecondary }}>
                        {attributeLines.map(line => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    )}
                    <div className="rounded-xl overflow-x-auto hidden sm:block" style={{ border: `1px solid ${colors.border}` }}>
                      <table className="w-full text-sm text-left min-w-[640px]">
                        <thead>
                          <tr style={{ backgroundColor: colors.gray50 }}>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase" style={{ color: colors.gray700 }}>
                              Preview
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase" style={{ color: colors.gray700 }}>
                              Combination
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase" style={{ color: colors.gray700 }}>
                              Price
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase" style={{ color: colors.gray700 }}>
                              Discount
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase" style={{ color: colors.gray700 }}>
                              Final
                            </th>
                            <th className="px-3 py-2.5 font-semibold text-xs uppercase text-right" style={{ color: colors.gray700 }}>
                              Stock
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {variantsState.combinations.map(row => {
                            const priceNum = Number(row.price) || 0;
                            const discNum = Number(row.discount) || 0;
                            const finalNum = combinationFinalPriceNum(priceNum, discNum, row.discountType);
                            const discLabel =
                              row.discountType === "percentage" ? `${discNum}%` : formatPrice(numPrice(String(discNum)));
                            return (
                              <tr key={row.key} style={{ borderTop: `1px solid ${colors.border}` }}>
                                <td className="px-3 py-2 align-middle w-16">
                                  {row.imageUrl ? (
                                    <img src={row.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover" style={{ border: `1px solid ${colors.border}` }} loading="lazy" />
                                  ) : (
                                    <span className="text-xs" style={{ color: colors.textMuted }}>
                                      —
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 align-middle">
                                  <span className="font-medium" style={{ color: colors.textPrimary }}>
                                    {row.key.replace(/\//g, " · ")}
                                  </span>
                                  {row.primary && (
                                    <span
                                      className="ml-2 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded"
                                      style={{ backgroundColor: colors.primaryLight, color: colors.primaryDark }}
                                    >
                                      Primary
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 align-middle whitespace-nowrap">{formatPrice(numPrice(row.price))}</td>
                                <td className="px-3 py-2 align-middle whitespace-nowrap" style={{ color: colors.textSecondary }}>
                                  {discNum > 0 ? discLabel : "—"}
                                </td>
                                <td className="px-3 py-2 align-middle font-semibold whitespace-nowrap">{formatPrice(finalNum)}</td>
                                <td className="px-3 py-2 align-middle text-right tabular-nums">{row.stock}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="sm:hidden space-y-3">
                      {variantsState.combinations.map(row => {
                        const priceNum = Number(row.price) || 0;
                        const discNum = Number(row.discount) || 0;
                        const finalNum = combinationFinalPriceNum(priceNum, discNum, row.discountType);
                        const discLabel =
                          row.discountType === "percentage" ? `${discNum}%` : formatPrice(numPrice(String(discNum)));
                        return (
                          <div
                            key={row.key}
                            className="rounded-xl p-4 space-y-2"
                            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.gray50 }}
                          >
                            <div className="flex gap-3">
                              {row.imageUrl ? (
                                <img src={row.imageUrl} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" style={{ border: `1px solid ${colors.border}` }} loading="lazy" />
                              ) : null}
                              <div>
                                <p className="font-medium" style={{ color: colors.textPrimary }}>
                                  {row.key.replace(/\//g, " · ")}
                                </p>
                                {row.primary && (
                                  <span
                                    className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded inline-block mt-1"
                                    style={{ backgroundColor: colors.primaryLight, color: colors.primaryDark }}
                                  >
                                    Primary
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs" style={{ color: colors.textSecondary }}>
                              <div>
                                Final: <span className="font-semibold" style={{ color: colors.textPrimary }}>{formatPrice(finalNum)}</span>
                              </div>
                              <div className="text-right">Stock: {row.stock}</div>
                              <div>List: {formatPrice(numPrice(row.price))}</div>
                              <div className="text-right">Off: {discNum > 0 ? discLabel : "—"}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : (
                  <section>
                    <h2 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: colors.textMuted }}>
                      Variants
                    </h2>
                    <p className="text-sm rounded-lg p-4" style={{ backgroundColor: colors.gray50, color: colors.textMuted }}>
                      No variant combinations for this product. Turn on variants in the editor to manage multiple SKUs from one listing.
                    </p>
                  </section>
                )}

                <footer className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to={`${PREFIX}/${pid}/edit`}
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                    style={{ backgroundColor: colors.primary }}
                  >
                    Edit product
                  </Link>
                </footer>
              </div>
            </div>
          </div>
        );
      })()}
    </AdminLayout>
  );
}

function getEmptyForm() {
  return {
    name: "",
    sku: "",
    slug: "",
    shortDescription: "",
    description: DEFAULT_PRODUCT_DESCRIPTION_HTML,
    stock: "0",
    price: "0",
    discount: "0",
    discountType: "flat",
    categoryId: "",
    brandId: "",
    subcategoryId: "",
    childCategoryId: "",
    unitId: "",
    weight: "0",
    isActive: true,
    isFeatured: false,
    isLaunch: true,
    isPos: false,
    emiEligible: false,
    emiDownpaymentPercentage: "0",
    metaTitle: "",
    metaDescription: "",
    seoKeywords: "",
    prebookAdvance: false,
    prebookAdvanceAmount: "0",
    isGuaranteed: false,
    guaranteeText: "",
    isFeaturedFreeGift: false,
    freeProductId: "",
  };
}

function ProductForm({ mode }: { mode: "create" | "edit" }) {
  const { alert, confirm } = useAppDialogs();
  const { id } = useParams();
  const pid = mode === "edit" ? Number(id) : NaN;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabQuery = searchParams.get("tab");
  const qc = useQueryClient();
  const { data: existing, isLoading } = useQuery({
    queryKey: ["admin", `/admin/products/${pid}/`],
    queryFn: () => apiGet<ProductDetail>(`/admin/products/${pid}/`),
    enabled: mode === "edit" && Number.isFinite(pid),
  });

  const [form, setForm] = useState(() => getEmptyForm());
  const [step, setStepState] = useState(() => productFormTabToStep(searchParams.get("tab")));
  const syncingStepFromUrl = useRef(false);
  const lastHydratedEditProductId = useRef<number | null>(null);
  const [slugTaken, setSlugTaken] = useState(false);
  const [variantsState, setVariantsState] = useState<VariantsEditorState>({
    enabled: false,
    attributeRows: [{ name: "", valuesCsv: "" }],
    combinations: [],
  });
  const [variantImageFiles, setVariantImageFiles] = useState<Record<string, File | undefined>>({});
  const [mainImageFile, setMainImageFile] = useState<File | null>(null);
  /** Create flow: extra gallery files uploaded after save (non-main). */
  const [createGalleryFiles, setCreateGalleryFiles] = useState<File[]>([]);
  const createGalleryPreviewUrls = useQueuedImagePreviewUrls(createGalleryFiles);
  const [createGalleryVariation, setCreateGalleryVariation] = useState("");
  const [selectedCreateGalleryIndices, setSelectedCreateGalleryIndices] = useState<Set<number>>(() => new Set());
  /** Edit flow: queue multiple files then upload in one action. */
  const [editUploadQueue, setEditUploadQueue] = useState<File[]>([]);
  const editUploadPreviewUrls = useQueuedImagePreviewUrls(editUploadQueue);
  const [editUploadVariation, setEditUploadVariation] = useState("");
  const [selectedImageIds, setSelectedImageIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    const fromUrl = productFormTabToStep(tabQuery);
    setStepState(s => {
      if (s === fromUrl) return s;
      syncingStepFromUrl.current = true;
      return fromUrl;
    });
  }, [tabQuery]);

  useEffect(() => {
    if (syncingStepFromUrl.current) {
      syncingStepFromUrl.current = false;
      return;
    }
    const tab = productFormStepToTab(step);
    setSearchParams(
      prev => {
        const p = new URLSearchParams(prev);
        if (p.get("tab") === tab) return prev;
        p.set("tab", tab);
        return p;
      },
      { replace: false },
    );
  }, [step, setSearchParams]);

  const setStep = useCallback((next: number | ((prev: number) => number)) => {
    setStepState(prev => {
      const resolved = typeof next === "function" ? (next as (p: number) => number)(prev) : next;
      return Math.max(0, Math.min(WIZARD_STEPS.length - 1, resolved));
    });
  }, []);

  const { data: categories = [] } = useQuery({
    queryKey: ["admin", "/admin/categories/"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<CategoryOption> | CategoryOption[]>("/admin/categories/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<CategoryOption>);
    },
  });
  const { data: brands = [] } = useQuery({
    queryKey: ["admin", "/admin/brands/"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<BrandOption> | BrandOption[]>("/admin/brands/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<BrandOption>);
    },
  });
  const { data: subcategories = [] } = useQuery({
    queryKey: ["admin", "/admin/subcategories/", form.categoryId],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<SubcategoryOption> | SubcategoryOption[]>(
        "/admin/subcategories/",
        { query: { categoryId: form.categoryId, limit: 200, page: 1 } },
      );
      return unwrapAdminList(raw as AdminListResponse<SubcategoryOption>);
    },
    enabled: !!form.categoryId,
  });
  const { data: childCategories = [] } = useQuery({
    queryKey: ["admin", "/admin/child-categories/", form.subcategoryId],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<ChildCategoryOption> | ChildCategoryOption[]>(
        "/admin/child-categories/",
        { query: { subcategoryId: form.subcategoryId, limit: 200, page: 1 } },
      );
      return unwrapAdminList(raw as AdminListResponse<ChildCategoryOption>);
    },
    enabled: !!form.subcategoryId,
  });
  const { data: units = [] } = useQuery({
    queryKey: ["admin", "/admin/units/"],
    queryFn: () => apiGet<UnitOption[]>("/admin/units/"),
  });

  const { data: adminSettings } = useQuery({
    queryKey: ["admin", "/admin/settings/"],
    queryFn: () => apiGet<{ emiEnable?: boolean }>("/admin/settings/"),
  });
  const emiGloballyOn = adminSettings?.emiEnable === true;

  const { data: productPickerList = [] } = useQuery({
    queryKey: ["admin", "/admin/products/", "picker"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<ProductRow> | ProductRow[]>("/admin/products/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<ProductRow>);
    },
  });

  const freeProductOptions = useMemo(
    () => productPickerList.filter(p => !(mode === "edit" && Number.isFinite(pid) && p.id === pid)),
    [productPickerList, mode, pid],
  );

  useEffect(() => {
    if (mode === "create") {
      lastHydratedEditProductId.current = null;
      setForm(getEmptyForm());
      setVariantsState({ enabled: false, attributeRows: [{ name: "", valuesCsv: "" }], combinations: [] });
      setVariantImageFiles({});
      setMainImageFile(null);
      setCreateGalleryFiles([]);
      setCreateGalleryVariation("");
      setSelectedCreateGalleryIndices(new Set());
      setEditUploadQueue([]);
      setEditUploadVariation("");
      setSelectedImageIds(new Set());
      setSlugTaken(false);
      setStep(0);
      setSearchParams(
        prev => {
          const p = new URLSearchParams(prev);
          p.set("tab", "basics");
          return p;
        },
        { replace: true },
      );
    }
    // Only on `mode` entry: do not depend on `setSearchParams` / `setStep` (unstable or would re-run and wipe the wizard).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset must run once per create mount, not on every render
  }, [mode]);

  useEffect(() => {
    if (mode !== "edit" || !existing) return;
    if (lastHydratedEditProductId.current === existing.id) return;
    lastHydratedEditProductId.current = existing.id;
    setForm({
      name: existing.name,
      sku: existing.sku,
      slug: existing.slug,
      shortDescription: existing.shortDescription || "",
      description: existing.description || "",
      stock: String(existing.stock),
      price: existing.price,
      discount: existing.discount,
      discountType: existing.discountType,
      categoryId: existing.categoryId != null ? String(existing.categoryId) : "",
      brandId: existing.brandId != null ? String(existing.brandId) : "",
      subcategoryId: existing.subcategoryId != null ? String(existing.subcategoryId) : "",
      childCategoryId: existing.childCategoryId != null ? String(existing.childCategoryId) : "",
      unitId: existing.unitId != null ? String(existing.unitId) : "",
      weight: String(existing.weight ?? "0"),
      isActive: existing.isActive,
      isFeatured: existing.isFeatured,
      isLaunch: existing.isLaunch,
      isPos: existing.isPos,
      emiEligible: existing.emiEligible,
      emiDownpaymentPercentage: existing.emiDownpaymentPercentage ?? "0",
      metaTitle: existing.metaTitle || "",
      metaDescription: existing.metaDescription || "",
      seoKeywords: existing.seoKeywords || "",
      prebookAdvance: existing.prebookAdvance,
      prebookAdvanceAmount: existing.prebookAdvanceAmount,
      isGuaranteed: existing.isGuaranteed,
      guaranteeText: existing.guaranteeText || "",
      isFeaturedFreeGift: existing.isFeaturedFreeGift,
      freeProductId: existing.freeProductId != null ? String(existing.freeProductId) : "",
    });
    setVariantsState(
      parseApiVariantsData(existing.variantsData, existing.hasVariations, {
        price: existing.price,
        discount: existing.discount,
        discountType: existing.discountType,
        stock: String(existing.stock),
      }),
    );
    setVariantImageFiles({});
    setMainImageFile(null);
    setCreateGalleryFiles([]);
    setCreateGalleryVariation("");
    setSelectedCreateGalleryIndices(new Set());
    setEditUploadQueue([]);
    setEditUploadVariation("");
    setSelectedImageIds(new Set());
    setSlugTaken(false);
  }, [mode, existing]);

  const save = useMutation({
    mutationFn: async () => {
      const variantFilesSnapshot = { ...variantImageFiles };
      const mainImageSnapshot = mainImageFile;
      const createGallerySnapshot = [...createGalleryFiles];
      const createGalleryVariationSnapshot = createGalleryVariation;
      const variantsData = buildVariantsDataPayload(variantsState);
      const primary = variantsState.enabled ? getPrimaryCombination(variantsState) : null;
      const stockVal = variantsState.enabled ? sumCombinationStock(variantsState) : Number(form.stock) || 0;
      const priceVal = variantsState.enabled && primary ? primary.price : form.price;
      const discountVal = variantsState.enabled && primary ? primary.discount : form.discount;
      const discountTypeVal = variantsState.enabled && primary ? primary.discountType : form.discountType;

      const body: Record<string, unknown> = {
        name: form.name,
        sku: form.sku,
        slug: form.slug || undefined,
        shortDescription: form.shortDescription,
        description: form.description,
        stock: stockVal,
        price: String(priceVal || "0"),
        discount: String(discountVal || "0"),
        discountType: discountTypeVal,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        brandId: form.brandId ? Number(form.brandId) : null,
        subcategoryId: form.subcategoryId ? Number(form.subcategoryId) : null,
        childCategoryId: form.childCategoryId ? Number(form.childCategoryId) : null,
        unitId: form.unitId ? Number(form.unitId) : null,
        weight: String(form.weight || "0"),
        isActive: form.isActive,
        isFeatured: form.isFeatured,
        isLaunch: form.isLaunch,
        isPos: form.isPos,
        emiEligible: form.emiEligible,
        emiDownpaymentPercentage: String(form.emiDownpaymentPercentage || "0"),
        hasVariations: variantsState.enabled,
        metaTitle: form.metaTitle,
        metaDescription: form.metaDescription,
        seoKeywords: form.seoKeywords,
        prebookAdvance: form.prebookAdvance,
        prebookAdvanceAmount: String(form.prebookAdvanceAmount || "0"),
        isGuaranteed: form.isGuaranteed,
        guaranteeText: form.guaranteeText,
        isFeaturedFreeGift: form.isFeaturedFreeGift,
        freeProductId: form.freeProductId ? Number(form.freeProductId) : null,
        variantsData,
      };
      const saved: ProductDetail =
        mode === "create"
          ? await apiPost<ProductDetail>("/admin/products/", body)
          : await apiPatch<ProductDetail>(`/admin/products/${pid}/`, body);
      if (mainImageSnapshot) {
        const fdMain = new FormData();
        fdMain.append("image", mainImageSnapshot);
        fdMain.append("variation", "");
        fdMain.append("isMain", "true");
        await apiPostForm<ProductImage>(`/admin/products/${saved.id}/images/`, fdMain);
      }
      const createGalleryVarTrim = createGalleryVariationSnapshot.trim();
      let lastCreateGalleryUploadedUrl: string | undefined;
      for (const galleryFile of createGallerySnapshot) {
        const fdG = new FormData();
        fdG.append("image", galleryFile);
        fdG.append("variation", createGalleryVarTrim);
        const uploadedG = await apiPostForm<ProductImage>(`/admin/products/${saved.id}/images/`, fdG);
        if (uploadedG?.url) lastCreateGalleryUploadedUrl = uploadedG.url;
      }
      if (createGalleryVarTrim && lastCreateGalleryUploadedUrl && variantsState.enabled) {
        const latestVariantsData = buildVariantsDataPayload(variantsState);
        const combinationsRaw = latestVariantsData.combinations;
        const nextCombinations = Array.isArray(combinationsRaw)
          ? combinationsRaw.map(item => {
              if (!item || typeof item !== "object") return item;
              const row = item as Record<string, unknown>;
              if (String(row.key ?? "") !== createGalleryVarTrim) return row;
              return { ...row, imageUrl: lastCreateGalleryUploadedUrl };
            })
          : combinationsRaw;
        await apiPatch<ProductDetail>(`/admin/products/${saved.id}/`, {
          variantsData: {
            ...latestVariantsData,
            combinations: nextCombinations,
          },
        });
      }
      const uploadedVariantUrls: Record<string, string> = {};
      for (const [key, file] of Object.entries(variantFilesSnapshot)) {
        if (!file) continue;
        const fd = new FormData();
        fd.append("image", file);
        fd.append("variation", key);
        const uploaded = await apiPostForm<ProductImage>(`/admin/products/${saved.id}/images/`, fd);
        if (uploaded?.url) uploadedVariantUrls[key] = uploaded.url;
      }
      if (Object.keys(uploadedVariantUrls).length > 0 && variantsState.enabled) {
        const latestVariantsData = buildVariantsDataPayload(variantsState);
        const combinationsRaw = latestVariantsData.combinations;
        const nextCombinations = Array.isArray(combinationsRaw)
          ? combinationsRaw.map(item => {
              if (!item || typeof item !== "object") return item;
              const row = item as Record<string, unknown>;
              const key = String(row.key ?? "");
              const uploadedUrl = uploadedVariantUrls[key];
              if (!uploadedUrl) return row;
              return { ...row, imageUrl: uploadedUrl };
            })
          : combinationsRaw;
        await apiPatch<ProductDetail>(`/admin/products/${saved.id}/`, {
          variantsData: {
            ...latestVariantsData,
            combinations: nextCombinations,
          },
        });
      }
      return saved;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "/admin/products/"] });
      if (mode === "edit" && Number.isFinite(pid)) {
        void qc.invalidateQueries({ queryKey: ["admin", `/admin/products/${pid}/`] });
      }
      setVariantImageFiles({});
      setMainImageFile(null);
      setCreateGalleryFiles([]);
      setCreateGalleryVariation("");
      setSelectedCreateGalleryIndices(new Set());
      navigate(PREFIX);
    },
  });

  const addImagesBatch = useMutation({
    mutationFn: async ({ files, variation }: { files: File[]; variation: string }) => {
      if (!files.length || !Number.isFinite(pid)) return;
      const varTrim = variation.trim();
      for (const file of files) {
        const fd = new FormData();
        fd.append("image", file);
        fd.append("variation", varTrim);
        const uploaded = await apiPostForm<ProductImage>(`/admin/products/${pid}/images/`, fd);
        if (uploaded?.url && varTrim && variantsState.enabled) {
          const latestVariantsData = buildVariantsDataPayload(variantsState);
          const combinationsRaw = latestVariantsData.combinations;
          const nextCombinations = Array.isArray(combinationsRaw)
            ? combinationsRaw.map(item => {
                if (!item || typeof item !== "object") return item;
                const row = item as Record<string, unknown>;
                if (String(row.key ?? "") !== varTrim) return row;
                return { ...row, imageUrl: uploaded.url };
              })
            : combinationsRaw;
          await apiPatch<ProductDetail>(`/admin/products/${pid}/`, {
            variantsData: {
              ...latestVariantsData,
              combinations: nextCombinations,
            },
          });
        }
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", `/admin/products/${pid}/`] });
      setEditUploadQueue([]);
      setEditUploadVariation("");
    },
  });

  const delImagesBatch = useMutation({
    mutationFn: async (ids: number[]) => {
      for (const imgId of ids) {
        await apiDelete(`/admin/product-images/${imgId}/`);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", `/admin/products/${pid}/`] });
      setSelectedImageIds(new Set());
    },
  });

  const tryNext = async () => {
    if (step === 0) {
      if (!form.name.trim() || !form.sku.trim()) {
        void alert({
          title: "Missing required fields",
          description: "Product name and SKU are required to continue.",
        });
        return;
      }
    }
    if (step === 2 && variantsState.enabled) {
      if (variantsState.combinations.length === 0) {
        void alert({
          title: "Variants incomplete",
          description: "Add at least one variant type with comma-separated values so combinations can be generated.",
        });
        return;
      }
    }
    setStep(s => Math.min(WIZARD_STEPS.length - 1, s + 1));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (step !== WIZARD_STEPS.length - 1) return;
    if (!form.name.trim() || !form.sku.trim()) {
      void alert({
        title: "Missing required fields",
        description: "Product name and SKU are required before you can save.",
      });
      return;
    }
    if (slugTaken) {
      void alert({
        title: "Slug already in use",
        description: "Pick a different slug before saving.",
      });
      return;
    }
    if (variantsState.enabled && variantsState.combinations.length === 0) {
      void alert({
        title: "Variants incomplete",
        description: "Enable variants only after defining valid variant types and values.",
      });
      return;
    }
    save.mutate();
  };

  const variantsPricingLocked = variantsState.enabled;

  const setVariantImageOne = (key: string, file: File | undefined) => {
    setVariantImageFiles(prev => {
      const next = { ...prev };
      if (file) next[key] = file;
      else delete next[key];
      return next;
    });
  };

  if (mode === "edit" && isLoading) {
    return (
      <AdminLayout>
        <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>
      </AdminLayout>
    );
  }

  const imgs = existing?.images ?? [];
  const mainImageExistingUrl =
    mode === "edit" && existing
      ? imgs.find(im => im.isMain)?.url || imgs[0]?.url || existing.image || null
      : null;

  return (
    <AdminLayout>
      <div className="mb-4">
        <Link to={PREFIX} className="text-sm font-medium" style={{ color: colors.primary }}>← Products</Link>
      </div>
      <form onSubmit={onSubmit} className="rounded-xl p-6 max-w-4xl space-y-5" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>{mode === "create" ? "Add product" : "Edit product"}</h1>
        {(save.isError || addImagesBatch.isError || delImagesBatch.isError) && (
          <p className="text-sm" style={{ color: colors.error }}>
            {String(
              (save.error as Error)?.message ||
                (addImagesBatch.error as Error)?.message ||
                (delImagesBatch.error as Error)?.message,
            )}
          </p>
        )}
        <div className="flex flex-wrap gap-2 text-xs font-medium" role="tablist" aria-label="Product form steps">
          {WIZARD_STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={i === step}
              className="px-2 py-1 rounded-md cursor-pointer"
              style={{
                backgroundColor: i === step ? colors.primaryLight : colors.gray50,
                color: i === step ? colors.primary : colors.textMuted,
                border: `1px solid ${i === step ? colors.primary : colors.border}`,
              }}
              onClick={() => setStep(i)}
            >
              {i + 1}. {label}
            </button>
          ))}
        </div>

        <div className={step === 0 ? "space-y-4" : "hidden"}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Name *</span>
                <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </label>
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>SKU *</span>
                <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.sku} onChange={e => setForm(f => ({ ...f, sku: e.target.value }))} disabled={mode === "edit"} />
              </label>
              <div className="sm:col-span-2">
                <AdminSlugField
                  label="Slug"
                  value={form.slug}
                  onChange={v => setForm(f => ({ ...f, slug: v }))}
                  resource="product"
                  excludeId={mode === "edit" && Number.isFinite(pid) ? pid : undefined}
                  mode={mode}
                  sourceValue={form.name}
                  autoFromSource={mode === "create"}
                  onAvailabilityChange={({ status }) => {
                    if (status === "taken") setSlugTaken(true);
                    else if (status === "available" || status === "idle" || status === "error") setSlugTaken(false);
                  }}
                />
              </div>
            </div>
            <label className="block text-sm space-y-1">
              <span style={{ color: colors.textSecondary }}>Short description</span>
              <textarea className="w-full min-h-[72px] px-3 py-2 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.shortDescription} onChange={e => setForm(f => ({ ...f, shortDescription: e.target.value }))} />
            </label>
            <AdminRichTextEditor
              label="Description"
              value={form.description}
              onChange={v => setForm(f => ({ ...f, description: v }))}
              placeholder="Product description…"
              minHeightPx={220}
            />
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-x-6 gap-y-2 text-sm">
              {BASICS_TOGGLES.map(({ key, label }) => (
                <AdminFormToggle
                  key={key}
                  id={`product-flag-${key}`}
                  className="sm:min-w-[200px]"
                  checked={form[key]}
                  onCheckedChange={v => setForm(f => ({ ...f, [key]: v }))}
                  label={label}
                />
              ))}
            </div>
            {emiGloballyOn ? (
              <label className="block text-sm space-y-1 max-w-xs">
                <span style={{ color: colors.textSecondary }}>
                  EMI minimum down payment (% of financed price)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form.emiDownpaymentPercentage}
                  onChange={e => setForm(f => ({ ...f, emiDownpaymentPercentage: e.target.value }))}
                  placeholder="0"
                />
                <span className="text-xs block" style={{ color: colors.textMuted }}>
                  Leave 0 for no extra minimum. Shown to customers when they apply for EMI on this product (max 99.99%).
                </span>
              </label>
            ) : null}
        </div>

        <div className={step === 1 ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "hidden"}>
            <label className="text-sm space-y-1 sm:col-span-2">
              <span style={{ color: colors.textSecondary }}>Category</span>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={form.categoryId}
                onChange={value => setForm(f => ({ ...f, categoryId: value, subcategoryId: "", childCategoryId: "" }))}
                options={[
                  { value: "", label: "- None -" },
                  ...categories.map(c => ({ value: String(c.id), label: c.name })),
                ]}
                placeholder="Category"
                searchPlaceholder="Search category..."
              />
            </label>
            <label className="text-sm space-y-1 sm:col-span-2">
              <span style={{ color: colors.textSecondary }}>Subcategory</span>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={form.subcategoryId}
                disabled={!form.categoryId}
                onChange={value => setForm(f => ({ ...f, subcategoryId: value, childCategoryId: "" }))}
                options={[
                  { value: "", label: "- None -" },
                  ...subcategories.map(s => ({ value: String(s.id), label: s.name })),
                ]}
                placeholder="Subcategory"
                searchPlaceholder="Search subcategory..."
              />
            </label>
            <label className="text-sm space-y-1 sm:col-span-2">
              <span style={{ color: colors.textSecondary }}>Child category</span>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={form.childCategoryId}
                disabled={!form.subcategoryId}
                onChange={value => setForm(f => ({ ...f, childCategoryId: value }))}
                options={[
                  { value: "", label: "- None -" },
                  ...childCategories.map(c => ({ value: String(c.id), label: c.name })),
                ]}
                placeholder="Child category"
                searchPlaceholder="Search child category..."
              />
            </label>
            <label className="text-sm space-y-1 sm:col-span-2">
              <span style={{ color: colors.textSecondary }}>Brand</span>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={form.brandId}
                onChange={value => setForm(f => ({ ...f, brandId: value }))}
                options={[
                  { value: "", label: "- None -" },
                  ...brands.map(b => ({ value: String(b.id), label: b.name })),
                ]}
                placeholder="Brand"
                searchPlaceholder="Search brand..."
              />
            </label>
        </div>

        <div className={step === 2 ? "space-y-4" : "hidden"}>
            <div className="space-y-2 pb-4 border-b" style={{ borderColor: colors.border }}>
              <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Main image</p>
              <p className="text-xs" style={{ color: colors.textMuted }}>
                {mode === "create"
                  ? "Used for listings and as the default product photo. On save, this becomes the primary image. Add more gallery images on the Review & save step."
                  : "Used for listings and as the default product photo. When you choose a new file and save, it becomes the primary image. Add more gallery images from the Review step."}
              </p>
              <ImageUploadPreview
                label="Main product image"
                className="text-sm max-w-md"
                selectedFile={mainImageFile ?? undefined}
                onFileChange={file => setMainImageFile(file ?? null)}
                existingUrl={mainImageExistingUrl}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Weight</span>
                <input type="number" step="0.01" className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.weight} onChange={e => setForm(f => ({ ...f, weight: e.target.value }))} />
              </label>
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Unit (optional)</span>
                <AdminSearchableSelect
                  className="h-10 rounded-lg text-sm"
                  value={form.unitId}
                  onChange={value => setForm(f => ({ ...f, unitId: value }))}
                  options={[
                    { value: "", label: "- None -" },
                    ...units.map(u => ({ value: String(u.id), label: u.name })),
                  ]}
                  placeholder="Unit"
                  searchPlaceholder="Search unit..."
                />
              </label>
            </div>
            <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Base pricing & inventory</p>
            <p className="text-xs" style={{ color: colors.textMuted }}>
              {variantsPricingLocked
                ? "Variants are enabled: price, discount, and stock come from the variant matrix (primary row for list price)."
                : "Used when the product has no variants."}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Stock</span>
                <input type="number" className="w-full h-10 px-3 rounded-lg text-sm disabled:opacity-50" style={{ border: `1px solid ${colors.border}` }} value={form.stock} disabled={variantsPricingLocked} onChange={e => setForm(f => ({ ...f, stock: e.target.value }))} />
              </label>
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Price</span>
                <input type="number" step="0.01" className="w-full h-10 px-3 rounded-lg text-sm disabled:opacity-50" style={{ border: `1px solid ${colors.border}` }} value={form.price} disabled={variantsPricingLocked} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
              </label>
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Discount</span>
                <input type="number" step="0.01" className="w-full h-10 px-3 rounded-lg text-sm disabled:opacity-50" style={{ border: `1px solid ${colors.border}` }} value={form.discount} disabled={variantsPricingLocked} onChange={e => setForm(f => ({ ...f, discount: e.target.value }))} />
              </label>
              <label className="text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>Discount type</span>
                <AdminSearchableSelect
                  className="h-10 rounded-lg text-sm disabled:opacity-50"
                  value={form.discountType}
                  disabled={variantsPricingLocked}
                  onChange={value => setForm(f => ({ ...f, discountType: value }))}
                  options={[
                    { value: "flat", label: "Flat" },
                    { value: "percentage", label: "Percentage" },
                  ]}
                  placeholder="Discount type"
                  searchPlaceholder="Search discount type..."
                />
              </label>
            </div>
            <ProductVariantsSection
              variantsState={variantsState}
              onVariantsStateChange={setVariantsState}
              onVariantImageFile={setVariantImageOne}
              variantImageFiles={variantImageFiles}
              existingImages={imgs.map(im => ({ variation: im.variation, url: im.url }))}
            />
        </div>

        <div className={step === 3 ? "space-y-6" : "hidden"}>
            <div className="space-y-3">
              <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>SEO</p>
              <div className="grid grid-cols-1 gap-3">
                <label className="text-sm space-y-1">
                  <span style={{ color: colors.textSecondary }}>Meta title</span>
                  <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.metaTitle} onChange={e => setForm(f => ({ ...f, metaTitle: e.target.value }))} />
                </label>
                <label className="text-sm space-y-1">
                  <span style={{ color: colors.textSecondary }}>Meta description</span>
                  <textarea className="w-full min-h-[80px] px-3 py-2 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.metaDescription} onChange={e => setForm(f => ({ ...f, metaDescription: e.target.value }))} />
                </label>
                <label className="text-sm space-y-1">
                  <span style={{ color: colors.textSecondary }}>SEO keywords</span>
                  <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.seoKeywords} onChange={e => setForm(f => ({ ...f, seoKeywords: e.target.value }))} />
                </label>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t" style={{ borderColor: colors.border }}>
              <AdminFormToggle
                id="product-flag-prebookAdvance"
                alignEnd
                className="w-full max-w-xl"
                checked={form.prebookAdvance}
                onCheckedChange={v =>
                  setForm(f => ({
                    ...f,
                    prebookAdvance: v,
                    prebookAdvanceAmount: v ? f.prebookAdvanceAmount : "0",
                  }))
                }
                label={<span className="font-medium">Pre-book advance</span>}
              />
              {form.prebookAdvance && (
                <label className="text-sm space-y-1 block max-w-md">
                  <span style={{ color: colors.textSecondary }}>Advance amount</span>
                  <input type="number" step="0.01" className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.prebookAdvanceAmount} onChange={e => setForm(f => ({ ...f, prebookAdvanceAmount: e.target.value }))} />
                </label>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t" style={{ borderColor: colors.border }}>
              <AdminFormToggle
                id="product-flag-isGuaranteed"
                alignEnd
                className="w-full max-w-xl"
                checked={form.isGuaranteed}
                onCheckedChange={v =>
                  setForm(f => ({
                    ...f,
                    isGuaranteed: v,
                    guaranteeText: v ? f.guaranteeText : "",
                  }))
                }
                label={<span className="font-medium">Product guarantee</span>}
              />
              {form.isGuaranteed && (
                <label className="text-sm space-y-1 block max-w-xl">
                  <span style={{ color: colors.textSecondary }}>Guarantee text</span>
                  <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={form.guaranteeText} onChange={e => setForm(f => ({ ...f, guaranteeText: e.target.value }))} />
                </label>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t" style={{ borderColor: colors.border }}>
              <AdminFormToggle
                id="product-flag-isFeaturedFreeGift"
                alignEnd
                className="w-full max-w-xl"
                checked={form.isFeaturedFreeGift}
                onCheckedChange={v =>
                  setForm(f => ({
                    ...f,
                    isFeaturedFreeGift: v,
                    freeProductId: v ? f.freeProductId : "",
                  }))
                }
                label={<span className="font-medium">Featured free gift</span>}
              />
              {form.isFeaturedFreeGift && (
                <label className="text-sm space-y-1 block max-w-xl">
                  <span style={{ color: colors.textSecondary }}>Gift product</span>
                  <AdminSearchableSelect
                    className="h-10 rounded-lg text-sm"
                    value={form.freeProductId}
                    onChange={value => setForm(f => ({ ...f, freeProductId: value }))}
                    options={[
                      { value: "", label: "- Select product -" },
                      ...freeProductOptions.map(p => ({ value: String(p.id), label: `${p.name} (${p.sku})` })),
                    ]}
                    placeholder="- Select product -"
                    searchPlaceholder="Search gift product..."
                  />
                </label>
              )}
            </div>
        </div>

        <div className={step === 4 ? "space-y-4 text-sm" : "hidden"} style={{ color: colors.textSecondary }}>
            <p className="font-medium" style={{ color: colors.textPrimary }}>Review</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong style={{ color: colors.textPrimary }}>Name:</strong> {form.name || "—"}</li>
              <li><strong style={{ color: colors.textPrimary }}>SKU:</strong> {form.sku || "—"}</li>
              <li><strong style={{ color: colors.textPrimary }}>Variants:</strong> {variantsState.enabled ? "On" : "Off"}</li>
              <li><strong style={{ color: colors.textPrimary }}>Category / brand:</strong>{" "}
                {categories.find(c => String(c.id) === form.categoryId)?.name ?? "—"} · {brands.find(b => String(b.id) === form.brandId)?.name ?? "—"}
              </li>
              {form.prebookAdvance && (
                <li><strong style={{ color: colors.textPrimary }}>Pre-book advance:</strong> {form.prebookAdvanceAmount}</li>
              )}
              {form.isGuaranteed && form.guaranteeText && (
                <li><strong style={{ color: colors.textPrimary }}>Guarantee:</strong> {form.guaranteeText}</li>
              )}
              {form.isFeaturedFreeGift && form.freeProductId && (
                <li>
                  <strong style={{ color: colors.textPrimary }}>Free gift:</strong>{" "}
                  {productPickerList.find(p => String(p.id) === form.freeProductId)?.name ?? `Product #${form.freeProductId}`}
                </li>
              )}
            </ul>
            {mode === "create" && (
              <div className="border-t pt-4 space-y-3" style={{ borderColor: colors.border }}>
                <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Product images</p>
                <p className="text-xs" style={{ color: colors.textMuted }}>
                  Select queued images with the checkbox, then remove several at once (no upload until you save). Optional variation label applies to every queued file in this batch (leave blank for gallery-only).
                </p>
                <div className="flex flex-wrap gap-3 items-center">
                  <button
                    type="button"
                    className="h-9 px-3 rounded-lg text-xs font-medium disabled:opacity-50"
                    style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
                    disabled={selectedCreateGalleryIndices.size === 0}
                    onClick={() => {
                      void (async () => {
                        const snap = new Set(selectedCreateGalleryIndices);
                        const n = snap.size;
                        if (
                          n > 0 &&
                          (await confirm({
                            title: `Remove ${n} image(s) from the queue?`,
                            description: "These files will not be uploaded when you save.",
                            confirmLabel: "Remove all",
                          }))
                        ) {
                          setCreateGalleryFiles(prev => prev.filter((_, i) => !snap.has(i)));
                          setSelectedCreateGalleryIndices(new Set());
                        }
                      })();
                    }}
                  >
                    Delete selected ({selectedCreateGalleryIndices.size})
                  </button>
                  {selectedCreateGalleryIndices.size > 0 ? (
                    <button
                      type="button"
                      className="text-xs font-medium"
                      style={{ color: colors.primary }}
                      onClick={() => setSelectedCreateGalleryIndices(new Set())}
                    >
                      Clear selection
                    </button>
                  ) : null}
                  <span className="text-xs" style={{ color: colors.textMuted }}>
                    {createGalleryFiles.length
                      ? `${createGalleryFiles.length} file(s) will upload when you save`
                      : "No extra images queued"}
                  </span>
                </div>
                {createGalleryFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {createGalleryFiles.map((f, idx) => {
                      const preview = createGalleryPreviewUrls[idx];
                      return (
                        <div key={preview ?? `${f.name}-${idx}`} className="relative flex flex-col items-start gap-1">
                          <label className="flex flex-col gap-1 cursor-pointer">
                            <span className="flex items-center gap-1 text-xs" style={{ color: colors.textMuted }}>
                              <input
                                type="checkbox"
                                checked={selectedCreateGalleryIndices.has(idx)}
                                onChange={() => {
                                  setSelectedCreateGalleryIndices(prev => {
                                    const n = new Set(prev);
                                    if (n.has(idx)) n.delete(idx);
                                    else n.add(idx);
                                    return n;
                                  });
                                }}
                                className="rounded"
                              />
                              Select
                            </span>
                            <span className="relative inline-block">
                              {preview ? (
                                <img
                                  src={preview}
                                  alt=""
                                  className="w-20 h-20 object-cover rounded-lg"
                                  style={{ border: `1px solid ${colors.border}` }}
                                />
                              ) : (
                                <span
                                  className="w-20 h-20 rounded-lg flex items-center justify-center text-[10px] text-center px-1"
                                  style={{ border: `1px solid ${colors.border}`, color: colors.textMuted }}
                                >
                                  No preview
                                </span>
                              )}
                            </span>
                          </label>
                          <button
                            type="button"
                            className="text-[10px] font-medium"
                            style={{ color: colors.error }}
                            onClick={() => {
                              setCreateGalleryFiles(prev => prev.filter((_, j) => j !== idx));
                              setSelectedCreateGalleryIndices(prev => {
                                const n = new Set<number>();
                                for (const i of prev) {
                                  if (i === idx) continue;
                                  n.add(i > idx ? i - 1 : i);
                                }
                                return n;
                              });
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="space-y-2 pt-2">
                  <label className="text-sm space-y-1 block max-w-md">
                    <span style={{ color: colors.textSecondary }}>Variation label (optional, same for all files in batch)</span>
                    <input
                      className="h-10 px-3 rounded-lg text-sm w-full"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={createGalleryVariation}
                      onChange={e => setCreateGalleryVariation(e.target.value)}
                      placeholder="e.g. Color/Red or leave empty for gallery"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="h-9 px-3 rounded-lg text-xs font-medium"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                      onClick={() => document.getElementById("product-create-gallery-review-input")?.click()}
                    >
                      Choose files
                    </button>
                    <input
                      id="product-create-gallery-review-input"
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={e => {
                        const list = e.target.files;
                        if (!list?.length) return;
                        setCreateGalleryFiles(prev => [...prev, ...Array.from(list)]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
            {mode === "edit" && (
              <div className="border-t pt-4 space-y-3" style={{ borderColor: colors.border }}>
                <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>Product images</p>
                <p className="text-xs" style={{ color: colors.textMuted }}>
                  Select images with the checkbox, then delete in one confirmation. Upload several files at once; optional variation label applies to each file (leave blank for gallery).
                </p>
                <div className="flex flex-wrap gap-3 items-center">
                  <button
                    type="button"
                    className="h-9 px-3 rounded-lg text-xs font-medium disabled:opacity-50"
                    style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
                    disabled={selectedImageIds.size === 0 || delImagesBatch.isPending}
                    onClick={() => {
                      void (async () => {
                        const ids = [...selectedImageIds];
                        if (
                          await confirm({
                            title: `Remove ${ids.length} image(s)?`,
                            description: "These images will be permanently removed from the product.",
                            confirmLabel: "Remove all",
                          })
                        )
                          delImagesBatch.mutate(ids);
                      })();
                    }}
                  >
                    Delete selected ({selectedImageIds.size})
                  </button>
                  {selectedImageIds.size > 0 ? (
                    <button
                      type="button"
                      className="text-xs font-medium"
                      style={{ color: colors.primary }}
                      onClick={() => setSelectedImageIds(new Set())}
                    >
                      Clear selection
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {imgs.map(im => (
                    <div key={im.id} className="relative flex flex-col items-start gap-1">
                      <label className="flex flex-col gap-1 cursor-pointer">
                        <span className="flex items-center gap-1 text-xs" style={{ color: colors.textMuted }}>
                          <input
                            type="checkbox"
                            checked={selectedImageIds.has(im.id)}
                            onChange={() => {
                              setSelectedImageIds(prev => {
                                const n = new Set(prev);
                                if (n.has(im.id)) n.delete(im.id);
                                else n.add(im.id);
                                return n;
                              });
                            }}
                            className="rounded"
                          />
                          Select
                        </span>
                        <span className="relative inline-block">
                          <img src={im.url} alt="" className="w-20 h-20 object-cover rounded-lg" style={{ border: `1px solid ${colors.border}` }} loading="lazy" />
                          {im.isMain ? (
                            <span
                              className="absolute top-1 left-1 text-[10px] font-semibold px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: colors.primary, color: colors.white }}
                            >
                              Main
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 pt-2">
                  <label className="text-sm space-y-1 block max-w-md">
                    <span style={{ color: colors.textSecondary }}>Variation label (optional, same for all files in batch)</span>
                    <input
                      className="h-10 px-3 rounded-lg text-sm w-full"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={editUploadVariation}
                      onChange={e => setEditUploadVariation(e.target.value)}
                      placeholder="e.g. Color/Red or leave empty for gallery"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="h-9 px-3 rounded-lg text-xs font-medium"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                      onClick={() => document.getElementById("product-edit-gallery-batch-input")?.click()}
                    >
                      Choose files
                    </button>
                    <input
                      id="product-edit-gallery-batch-input"
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={e => {
                        const list = e.target.files;
                        if (!list?.length) return;
                        setEditUploadQueue(prev => [...prev, ...Array.from(list)]);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      className="h-10 px-3 rounded-lg text-sm font-medium text-white"
                      style={{ backgroundColor: colors.primary }}
                      disabled={editUploadQueue.length === 0 || addImagesBatch.isPending}
                      onClick={() => addImagesBatch.mutate({ files: editUploadQueue, variation: editUploadVariation })}
                    >
                      {addImagesBatch.isPending ? "Uploading…" : `Upload all (${editUploadQueue.length})`}
                    </button>
                  </div>
                  {editUploadQueue.length > 0 && (
                    <ul className="text-xs space-y-2" style={{ color: colors.textSecondary }}>
                      {editUploadQueue.map((f, idx) => {
                        const preview = editUploadPreviewUrls[idx];
                        return (
                          <li key={preview ?? `${f.name}-${idx}`} className="flex items-center gap-2 max-w-lg">
                            {preview ? (
                              <img
                                src={preview}
                                alt=""
                                className="w-14 h-14 shrink-0 object-cover rounded-lg"
                                style={{ border: `1px solid ${colors.border}` }}
                              />
                            ) : null}
                            <span className="truncate flex-1 min-w-0">{f.name}</span>
                            <button
                              type="button"
                              className="shrink-0 font-medium"
                              style={{ color: colors.error }}
                              onClick={() => setEditUploadQueue(prev => prev.filter((_, j) => j !== idx))}
                            >
                              Remove
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
        </div>

        <div className="flex flex-wrap gap-2 pt-4 border-t" style={{ borderColor: colors.border }}>
          {step > 0 && (
            <button type="button" onClick={() => setStep(s => Math.max(0, s - 1))} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${colors.border}` }}>
              Back
            </button>
          )}
          {step < WIZARD_STEPS.length - 1 && (
            <button type="button" onClick={() => void tryNext()} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: colors.primary }}>
              Next
            </button>
          )}
          {step === WIZARD_STEPS.length - 1 && (
            <button type="submit" disabled={save.isPending || slugTaken} className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60" style={{ backgroundColor: colors.primary }}>
              {save.isPending ? "Saving…" : "Save"}
            </button>
          )}
          <Link to={PREFIX} className="px-4 py-2 rounded-lg text-sm self-center" style={{ border: `1px solid ${colors.border}` }}>Cancel</Link>
        </div>
      </form>
    </AdminLayout>
  );
}

export default function ProductCrud() {
  return (
    <Routes>
      <Route index element={<ProductList />} />
      <Route path="new" element={<ProductForm mode="create" />} />
      <Route path=":id" element={<ProductView />} />
      <Route path=":id/edit" element={<ProductForm mode="edit" />} />
    </Routes>
  );
}
