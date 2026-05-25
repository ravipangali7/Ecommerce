import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useParams, Link, useSearchParams, useMatch } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { ChevronRight, SlidersHorizontal, X } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import { usePageMeta } from "@/components/seo/MetaTagLoader";
import ProductCard from "@/components/shared/ProductCard";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { FALLBACK_SITE_NAME, type StorefrontPublicSettings } from "@/lib/storefrontSettings";
import { getFinalPrice, numPrice } from "@/lib/formatPrice";

type Category = { id: number; name: string; slug: string; image?: string | null };
type Brand = { id: number; name: string; slug: string; image?: string | null };
type ApiProduct = Parameters<typeof ProductCard>[0]["product"];

const priceRanges = [
  { label: "Under Rs 15,000", min: 0, max: 15000 },
  { label: "Rs 15,000 - Rs 30,000", min: 15000, max: 30000 },
  { label: "Rs 30,000 - Rs 60,000", min: 30000, max: 60000 },
  { label: "Rs 60,000 - Rs 100,000", min: 60000, max: 100000 },
  { label: "Above Rs 100,000", min: 100000, max: Infinity },
] as const;

type ListingFilters = {
  priceLabels: string[];
  categoryIds: number[];
  brandIds: number[];
  customMin: string;
  customMax: string;
};

const emptyListingFilters: ListingFilters = {
  priceLabels: [],
  categoryIds: [],
  brandIds: [],
  customMin: "",
  customMax: "",
};

function toggleId(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter(x => x !== id) : [...list, id];
}

function toggleLabel(list: string[], label: string): string[] {
  return list.includes(label) ? list.filter(x => x !== label) : [...list, label];
}

function productMatchesPriceFilter(p: ApiProduct, f: ListingFilters): boolean {
  const fp = getFinalPrice(p);
  if (f.priceLabels.length > 0) {
    const inAnyRange = f.priceLabels.some(lbl => {
      const r = priceRanges.find(x => x.label === lbl);
      if (!r) return false;
      if (r.max === Infinity) return fp >= r.min;
      return fp >= r.min && fp < r.max;
    });
    if (!inAnyRange) return false;
  }
  const cmin = numPrice(f.customMin);
  const cmax = numPrice(f.customMax);
  const hasMin = f.customMin.trim() !== "" && Number.isFinite(cmin);
  const hasMax = f.customMax.trim() !== "" && Number.isFinite(cmax);
  if (hasMin && fp < cmin) return false;
  if (hasMax && fp > cmax) return false;
  return true;
}

type ListingFilterPanelProps = {
  mobile?: boolean;
  draft: ListingFilters;
  setDraft: Dispatch<SetStateAction<ListingFilters>>;
  onApply: () => void;
  onReset: () => void;
  brands: Brand[];
  categories: Category[];
};

function ListingFilterPanel({ mobile, draft, setDraft, onApply, onReset, brands, categories }: ListingFilterPanelProps) {
  return (
    <div className={`${mobile ? "" : "hidden md:block w-[260px] flex-shrink-0"}`}>
      <div className="rounded-2xl p-4 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <h3 className="font-semibold text-sm mb-4" style={{ color: colors.textPrimary }}>Filters</h3>
        <div className="mb-4 pb-4" style={{ borderBottom: `1px solid ${colors.border}` }}>
          <p className="text-xs font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Price Range</p>
          {priceRanges.map(range => (
            <label key={range.label} className="flex items-center gap-2 py-1.5 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                className="w-4 h-4 rounded"
                style={{ accentColor: colors.primary }}
                checked={draft.priceLabels.includes(range.label)}
                onChange={() => setDraft(d => ({ ...d, priceLabels: toggleLabel(d.priceLabels, range.label) }))}
              />
              <span className="text-sm" style={{ color: colors.textSecondary }}>{range.label}</span>
            </label>
          ))}
        </div>
        <div className="mb-4 pb-4" style={{ borderBottom: `1px solid ${colors.border}` }}>
          <p className="text-xs font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Category</p>
          {categories.map(c => (
            <label key={c.id} className="flex items-center gap-2 py-1.5 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                className="w-4 h-4 rounded"
                style={{ accentColor: colors.primary }}
                checked={draft.categoryIds.includes(c.id)}
                onChange={() => setDraft(d => ({ ...d, categoryIds: toggleId(d.categoryIds, c.id) }))}
              />
              {c.image && <img src={c.image} alt="" className="w-4 h-4 rounded object-cover" loading="lazy" />}
              <span className="text-sm" style={{ color: colors.textSecondary }}>{c.name}</span>
            </label>
          ))}
        </div>
        <div className="mb-4 pb-4" style={{ borderBottom: `1px solid ${colors.border}` }}>
          <p className="text-xs font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Brand</p>
          {brands.map(b => (
            <label key={b.id} className="flex items-center gap-2 py-1.5 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                className="w-4 h-4 rounded"
                style={{ accentColor: colors.primary }}
                checked={draft.brandIds.includes(b.id)}
                onChange={() => setDraft(d => ({ ...d, brandIds: toggleId(d.brandIds, b.id) }))}
              />
              {b.image && <img src={b.image} alt="" className="w-4 h-4 rounded object-cover" loading="lazy" />}
              <span className="text-sm" style={{ color: colors.textSecondary }}>{b.name}</span>
            </label>
          ))}
        </div>
        <div className="mb-4">
          <p className="text-xs font-semibold mb-2.5" style={{ color: colors.textPrimary }}>Custom Price</p>
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Min"
              className="w-full h-9 px-3 rounded-xl text-xs"
              style={{ border: `1px solid ${colors.border}` }}
              value={draft.customMin}
              onChange={e => setDraft(d => ({ ...d, customMin: e.target.value }))}
            />
            <input
              type="number"
              placeholder="Max"
              className="w-full h-9 px-3 rounded-xl text-xs"
              style={{ border: `1px solid ${colors.border}` }}
              value={draft.customMax}
              onChange={e => setDraft(d => ({ ...d, customMax: e.target.value }))}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 h-10 rounded-xl text-xs font-semibold min-h-[44px]"
            style={{ backgroundColor: colors.primary, color: colors.white }}
            onClick={onApply}
          >
            Apply
          </button>
          <button
            type="button"
            className="flex-1 h-10 rounded-xl text-xs font-semibold min-h-[44px]"
            style={{ border: `1px solid ${colors.primary}`, color: colors.primary }}
            onClick={onReset}
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}

const ProductListing = () => {
  const { slug } = useParams();
  const brandMatch = useMatch("/brand/:brand");
  const brandSlug = brandMatch?.params?.brand;
  const [searchParams] = useSearchParams();
  const searchQ = searchParams.get("q") || "";
  const [sort, setSort] = useState("relevance");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<ListingFilters>(emptyListingFilters);
  const [appliedFilters, setAppliedFilters] = useState<ListingFilters>(emptyListingFilters);

  const ordering = useMemo(() => {
    if (sort === "price-low") return "price";
    if (sort === "price-high") return "-price";
    if (sort === "newest") return "-created_at";
    return "";
  }, [sort]);

  const skipRouteCategory = appliedFilters.categoryIds.length > 0;

  const productsUrl = useMemo(() => {
    const u = new URLSearchParams();
    if (searchQ) u.set("search", searchQ);
    else if (brandSlug) u.set("brand", brandSlug);
    else if (slug && slug !== "all" && !skipRouteCategory) u.set("category", slug);
    if (ordering) u.set("ordering", ordering);
    const qs = u.toString();
    return `/products/${qs ? `?${qs}` : ""}`;
  }, [slug, brandSlug, searchQ, ordering, skipRouteCategory]);

  const { data: listingSettings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
  });

  const [{ data: categories = [] }, { data: brands = [] }, { data: products = [], isLoading, error }] = useQueries({
    queries: [
      { queryKey: ["categories"], queryFn: () => apiGet<Category[]>("/categories/"), staleTime: 120_000 },
      { queryKey: ["brands"], queryFn: () => apiGet<Brand[]>("/brands/"), staleTime: 120_000 },
      { queryKey: ["products", productsUrl], queryFn: () => apiGet<ApiProduct[]>(productsUrl), staleTime: 60_000 },
    ],
  });

  const siteName = listingSettings?.siteName?.trim() || FALLBACK_SITE_NAME;

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      if (appliedFilters.categoryIds.length > 0) {
        if (p.categoryId == null || !appliedFilters.categoryIds.includes(p.categoryId)) return false;
      }
      if (appliedFilters.brandIds.length > 0) {
        if (p.brandId == null || !appliedFilters.brandIds.includes(p.brandId)) return false;
      }
      return productMatchesPriceFilter(p, appliedFilters);
    });
  }, [products, appliedFilters]);

  const handleApplyFilters = () => {
    setAppliedFilters({ ...draftFilters });
    setFiltersOpen(false);
  };

  const handleResetFilters = () => {
    setDraftFilters(emptyListingFilters);
    setAppliedFilters(emptyListingFilters);
  };

  const categoryName =
    (brandSlug && brands.find(b => b.slug === brandSlug)?.name) ||
    categories.find(c => c.slug === slug)?.name ||
    (searchQ ? `Search: ${searchQ}` : slug) ||
    "All Products";

  const hasFacetedFilters =
    appliedFilters.priceLabels.length > 0 ||
    appliedFilters.brandIds.length > 0 ||
    appliedFilters.categoryIds.length > 0 ||
    appliedFilters.customMin.trim() !== "" ||
    appliedFilters.customMax.trim() !== "";
  const isSearchPage = Boolean(searchQ.trim());
  const canonicalPath = isSearchPage
    ? "/search"
    : brandSlug
      ? `/brand/${brandSlug}`
      : `/category/${slug || "all"}`;

  const listingPageMeta = useMemo(
    () => ({
      title: `${categoryName} Products`,
      description: `Browse ${categoryName} products and compare prices at ${siteName}.`,
      canonicalUrl: canonicalPath,
      robots: isSearchPage || hasFacetedFilters ? ("noindex,follow" as const) : ("index,follow" as const),
      jsonLd: [
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "/" },
            { "@type": "ListItem", position: 2, name: categoryName, item: canonicalPath },
          ],
        },
        {
          "@type": "ItemList",
          name: `${categoryName} products`,
          itemListElement: filteredProducts.slice(0, 24).map((product, index) => ({
            "@type": "ListItem",
            position: index + 1,
            url: `/product/${product.slug}`,
            name: product.name,
          })),
        },
      ],
    }),
    [categoryName, siteName, canonicalPath, isSearchPage, hasFacetedFilters, filteredProducts],
  );

  usePageMeta(listingPageMeta);

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-4">
        <div className="flex items-center gap-1 text-xs mb-4" style={{ color: colors.textMuted }}>
          <Link to="/" className="transition-colors hover:opacity-80" style={{ color: colors.primary }}>Home</Link> <ChevronRight size={12} />
          <span style={{ color: colors.textPrimary }}>{categoryName}</span>
        </div>

        <div className="md:hidden flex gap-2 mb-4">
          <button
            type="button"
            className="flex-1 h-11 rounded-xl text-sm font-medium flex items-center justify-center gap-2 shadow-premium min-h-[48px]"
            style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
            onClick={() => {
              setDraftFilters(appliedFilters);
              setFiltersOpen(true);
            }}
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} /> Filter
          </button>
          <select className="flex-1 h-11 rounded-xl text-sm px-3 shadow-premium min-h-[48px]" style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }} value={sort} onChange={e => setSort(e.target.value)}>
            <option value="relevance">Relevance</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="newest">Newest</option>
          </select>
        </div>

        {filtersOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div className="absolute inset-0" style={{ backgroundColor: colors.overlay }} onClick={() => setFiltersOpen(false)} />
            <div className="absolute bottom-0 left-0 right-0 max-h-[90vh] rounded-t-2xl overflow-y-auto animate-slide-in-up" style={{ backgroundColor: colors.white }}>
              <div className="sticky top-0 flex items-center justify-between p-4" style={{ backgroundColor: colors.white, borderBottom: `1px solid ${colors.border}` }}>
                <h3 className="font-semibold">Filters</h3>
                <button type="button" className="p-2 rounded-xl storefront-hover-surface min-h-[44px] min-w-[44px] flex items-center justify-center" onClick={() => setFiltersOpen(false)}><X size={20} strokeWidth={1.5} /></button>
              </div>
              <div className="p-4">
                <ListingFilterPanel
                  mobile
                  draft={draftFilters}
                  setDraft={setDraftFilters}
                  onApply={handleApplyFilters}
                  onReset={handleResetFilters}
                  brands={brands}
                  categories={categories}
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-6">
          <ListingFilterPanel
            draft={draftFilters}
            setDraft={setDraftFilters}
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
            brands={brands}
            categories={categories}
          />
          <div className="flex-1">
            <div className="hidden md:flex items-center justify-between mb-5 p-3.5 rounded-2xl shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <p className="text-sm" style={{ color: colors.textSecondary }}>
                Showing {filteredProducts.length} products
                {isLoading ? "…" : ""}
              </p>
              <select className="h-9 px-3 rounded-xl text-sm" style={{ border: `1px solid ${colors.border}` }} value={sort} onChange={e => setSort(e.target.value)}>
                <option value="relevance">Relevance</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="newest">Newest</option>
              </select>
            </div>
            {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-5">
              {filteredProducts.map(p => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </WebsiteLayout>
  );
};

export default ProductListing;
