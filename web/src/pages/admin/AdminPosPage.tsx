import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, List, Minus, Plus, Search, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { isAdminListResponse, unwrapAdminList } from "@/lib/adminList";
import { combinationFinalPriceNum, getStorefrontVariantCombinations, type StorefrontVariantCombo } from "@/lib/productVariants";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ProductRow = {
  id: number;
  name: string;
  sku: string;
  finalPrice: string;
  image: string;
  stock: number;
  isActive: boolean;
  hasVariations: boolean;
  categoryId: number | null;
};

type CategoryRow = {
  id: number;
  name: string;
  slug: string;
  status: boolean;
  productsCount: number;
};

type AdminProductDetail = {
  id: number;
  name: string;
  finalPrice: string;
  hasVariations: boolean;
  variantsData: Record<string, unknown>;
};

type ShippingRow = { id: number; place: string; price: string; status: boolean };

type CustomerRow = { id: number; name: string; email: string; phone: string };

type CustomerDetail = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

type PosCartLine = {
  key: string;
  productId: number;
  name: string;
  image: string;
  quantity: number;
  unitPrice: number;
  variationsData: Record<string, unknown>;
  variationLabel: string;
};

type OrderCreated = { id: number; orderNumber: string };

const POS_PAGE_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 350;

const emptyForm = () => ({
  fullName: "",
  email: "",
  phone: "",
  country: "Nepal",
  state: "",
  city: "",
  address: "",
  postalCode: "",
  sameAsBilling: true,
});

const AdminPosPage = () => {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [productPage, setProductPage] = useState(1);
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [customerId, setCustomerId] = useState<number | "">("");
  const [shippingPlaceId, setShippingPlaceId] = useState<number | "">("");
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponValid, setCouponValid] = useState<boolean | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [markPaid, setMarkPaid] = useState(false);
  const [orderNotes, setOrderNotes] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [variantProduct, setVariantProduct] = useState<ProductRow | null>(null);
  const [variantDetail, setVariantDetail] = useState<AdminProductDetail | null>(null);
  const [selectedCombo, setSelectedCombo] = useState<StorefrontVariantCombo | null>(null);
  const [productView, setProductView] = useState<"card" | "list">("card");
  const [categoryTab, setCategoryTab] = useState<number | "all">("all");

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  useEffect(() => {
    setProductPage(1);
  }, [debouncedSearch, categoryTab]);

  const productsQuery = useQuery({
    queryKey: ["admin", "products", "pos", productPage, debouncedSearch, categoryTab],
    queryFn: async () => {
      const query: Record<string, string | number | boolean> = {
        limit: POS_PAGE_SIZE,
        page: productPage,
        isActive: true,
      };
      if (debouncedSearch) query.search = debouncedSearch;
      if (categoryTab !== "all") query.categoryId = categoryTab;
      const raw = await apiGet<AdminListResponse<ProductRow> | ProductRow[]>("/admin/products/", { query });
      if (isAdminListResponse<ProductRow>(raw)) return raw;
      const legacy = unwrapAdminList(raw as AdminListResponse<ProductRow>);
      return {
        results: legacy,
        count: legacy.length,
        page: 1,
        limit: POS_PAGE_SIZE,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      } satisfies AdminListResponse<ProductRow>;
    },
    placeholderData: prev => prev,
  });

  const products = productsQuery.data?.results ?? [];
  const productCount = productsQuery.data?.count ?? 0;
  const productTotalPages = productsQuery.data?.totalPages ?? 1;
  const productHasPrev = productsQuery.data?.hasPrev ?? false;
  const productHasNext = productsQuery.data?.hasNext ?? false;
  const productsLoading = productsQuery.isLoading;
  const productsFetching = productsQuery.isFetching;

  const { data: categories = [] } = useQuery({
    queryKey: ["admin", "categories", "pos"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<CategoryRow> | CategoryRow[]>("/admin/categories/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<CategoryRow>);
    },
  });

  const { data: shippingPlaces = [] } = useQuery({
    queryKey: ["admin", "shipping-places", "pos"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<ShippingRow> | ShippingRow[]>("/admin/shipping-places/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<ShippingRow>);
    },
  });

  const { data: adminStoreSettings } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => apiGet<{ freeShippingAbove?: string }>("/admin/settings/"),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ["admin", "customers", "pos"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<CustomerRow> | CustomerRow[]>("/admin/customers/", {
        query: { limit: 200, page: 1 },
      });
      return unwrapAdminList(raw as AdminListResponse<CustomerRow>);
    },
  });

  const { data: selectedCustomer } = useQuery({
    queryKey: ["admin", "customers", customerId],
    queryFn: () => apiGet<CustomerDetail>(`/admin/customers/${customerId}/`),
    enabled: typeof customerId === "number",
  });

  const applyCustomerPrefill = useCallback((c: CustomerDetail) => {
    const full = [c.firstName, c.lastName].filter(Boolean).join(" ").trim();
    setForm(f => ({
      ...f,
      fullName: full || f.fullName,
      email: c.email || f.email,
      phone: c.phone || f.phone,
    }));
  }, []);

  const openVariantPicker = async (p: ProductRow) => {
    setVariantProduct(p);
    setSelectedCombo(null);
    try {
      const d = await apiGet<AdminProductDetail>(`/admin/products/${p.id}/`);
      setVariantDetail(d);
      const combos = getStorefrontVariantCombinations(d.variantsData, d.hasVariations);
      setSelectedCombo(combos?.[0] ?? null);
    } catch {
      toast.error("Could not load product variants.");
      setVariantProduct(null);
      setVariantDetail(null);
    }
  };

  const addSimpleProduct = (p: ProductRow) => {
    const unit = numPrice(p.finalPrice);
    const key = `${p.id}::`;
    setCart(prev => {
      const i = prev.findIndex(l => l.key === key);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantity: next[i].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          name: p.name,
          image: p.image,
          quantity: 1,
          unitPrice: unit,
          variationsData: {},
          variationLabel: "",
        },
      ];
    });
    toast.success(`Added ${p.name}`);
  };

  const confirmVariantAdd = () => {
    if (!variantProduct || !selectedCombo) return;
    const unit = combinationFinalPriceNum(
      selectedCombo.price,
      selectedCombo.discount,
      selectedCombo.discountType,
    );
    const key = `${variantProduct.id}::${selectedCombo.key}`;
    setCart(prev => {
      const i = prev.findIndex(l => l.key === key);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantity: next[i].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          productId: variantProduct.id,
          name: variantProduct.name,
          image: variantProduct.image,
          quantity: 1,
          unitPrice: unit,
          variationsData: { combination: selectedCombo.key },
          variationLabel: selectedCombo.key,
        },
      ];
    });
    toast.success(`Added ${variantProduct.name}`);
    setVariantProduct(null);
    setVariantDetail(null);
    setSelectedCombo(null);
  };

  const categoryTabs = useMemo(() => {
    return categories
      .filter(c => c.status && c.productsCount > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories]);

  useEffect(() => {
    if (categoryTab !== "all" && !categoryTabs.some(c => c.id === categoryTab)) {
      setCategoryTab("all");
    }
  }, [categoryTab, categoryTabs]);

  const onProductActivate = (p: ProductRow) => {
    if (p.hasVariations) openVariantPicker(p);
    else addSimpleProduct(p);
  };

  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0), [cart]);

  const freeShippingAbove = useMemo(() => {
    const raw = adminStoreSettings?.freeShippingAbove;
    if (raw == null || String(raw).trim() === "") return 20000;
    const n = numPrice(String(raw));
    return Number.isFinite(n) ? n : 20000;
  }, [adminStoreSettings]);

  const shippingFee = useMemo(() => {
    let fee = 0;
    if (shippingPlaceId) {
      const sp = shippingPlaces.find(x => x.id === shippingPlaceId);
      if (sp?.status) fee = numPrice(sp.price);
    }
    if (freeShippingAbove > 0 && subtotal >= freeShippingAbove) return 0;
    return fee;
  }, [shippingPlaceId, shippingPlaces, subtotal, freeShippingAbove]);

  const total = Math.max(0, subtotal + shippingFee - couponDiscount);
  const walkInRequiresEmail = customerId === "";
  const walkInEmailOk = !walkInRequiresEmail || (form.email.trim().includes("@") && form.email.trim().length >= 5);

  const validateCoupon = useMutation({
    mutationFn: () =>
      apiPost<{ valid: boolean; discount?: string }>("/checkout/validate-coupon/", {
        code: couponCode.trim(),
        subtotal: subtotal.toFixed(2),
      }),
    onSuccess: res => {
      if (res.valid && res.discount != null) {
        setCouponDiscount(numPrice(res.discount));
        setCouponValid(true);
      } else {
        setCouponDiscount(0);
        setCouponValid(false);
      }
    },
    onError: () => {
      setCouponDiscount(0);
      setCouponValid(false);
    },
  });

  const createOrder = useMutation({
    mutationFn: () =>
      apiPost<OrderCreated>("/admin/pos/orders/", {
        lines: cart.map(l => ({
          productId: l.productId,
          quantity: l.quantity,
          variationsData: l.variationsData,
          variation: l.variationLabel,
        })),
        customerId: customerId === "" ? undefined : customerId,
        shippingPlaceId: shippingPlaceId === "" ? undefined : shippingPlaceId,
        couponCode: couponCode.trim() || undefined,
        paymentMethod,
        markPaid,
        orderNotes: orderNotes.trim() || undefined,
        adminNote: adminNote.trim() || undefined,
        sameAsBilling: form.sameAsBilling,
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        country: form.country,
        state: form.state,
        city: form.city,
        address: form.address,
        postalCode: form.postalCode,
      }),
    onSuccess: data => {
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      toast.success(`Order ${data.orderNumber} created.`, {
        description: (
          <Link to={`/admin/orders/${data.id}`} className="underline font-semibold text-sm" style={{ color: colors.primary }}>
            Open order details
          </Link>
        ),
      });
      setCart([]);
      setCouponCode("");
      setCouponDiscount(0);
      setCouponValid(null);
      setOrderNotes("");
      setAdminNote("");
      setMarkPaid(false);
      setCustomerId("");
      setShippingPlaceId("");
      setForm(emptyForm());
    },
    onError: (e: Error) => toast.error(e.message || "Could not create order"),
  });

  const updateQty = (key: string, delta: number) => {
    setCart(prev =>
      prev
        .map(l => (l.key === key ? { ...l, quantity: Math.max(1, l.quantity + delta) } : l))
        .filter(l => l.quantity > 0),
    );
  };

  const removeLine = (key: string) => setCart(prev => prev.filter(l => l.key !== key));

  const combos = useMemo(
    () =>
      variantDetail ? getStorefrontVariantCombinations(variantDetail.variantsData, variantDetail.hasVariations) : null,
    [variantDetail],
  );

  const onPickCustomer = (id: number | "") => {
    setCustomerId(id);
    if (id === "") setForm(emptyForm());
  };

  return (
    <AdminLayout>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>
          Point of sale
        </h1>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          Search products, add to cart, then complete shipping and payment.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 xl:items-stretch gap-4 xl:min-h-[min(760px,calc(100dvh-9.5rem))]">
        <div
          className="rounded-xl p-4 shadow-premium flex flex-col min-h-0 xl:h-full"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
        >
          <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <Search size={18} className="shrink-0" style={{ color: colors.textMuted }} />
              <input
                type="search"
                placeholder="Search by name, SKU, or ID…"
                className="flex-1 h-10 px-3 rounded-lg text-sm min-w-0"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
              />
            </div>
            <div
              className="flex rounded-lg p-0.5 shrink-0"
              style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
              role="group"
              aria-label="Product layout"
            >
              <button
                type="button"
                className={cn(
                  "h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-xs font-semibold transition-colors",
                  productView === "card" ? "shadow-sm" : "opacity-70",
                )}
                style={{
                  backgroundColor: productView === "card" ? colors.white : "transparent",
                  color: colors.textPrimary,
                }}
                onClick={() => setProductView("card")}
              >
                <LayoutGrid size={16} aria-hidden />
                Cards
              </button>
              <button
                type="button"
                className={cn(
                  "h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-xs font-semibold transition-colors",
                  productView === "list" ? "shadow-sm" : "opacity-70",
                )}
                style={{
                  backgroundColor: productView === "list" ? colors.white : "transparent",
                  color: colors.textPrimary,
                }}
                onClick={() => setProductView("list")}
              >
                <List size={16} aria-hidden />
                List
              </button>
            </div>
          </div>

          <div className="mb-3 -mx-1 px-1 overflow-x-auto pb-1 shrink-0" style={{ WebkitOverflowScrolling: "touch" }}>
            <div className="flex gap-1.5 min-w-min">
              <button
                type="button"
                onClick={() => setCategoryTab("all")}
                className="shrink-0 h-9 px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: categoryTab === "all" ? colors.primary : colors.white,
                  color: categoryTab === "all" ? colors.white : colors.textSecondary,
                  border: `1px solid ${categoryTab === "all" ? colors.primary : colors.border}`,
                }}
              >
                All
              </button>
              {categoryTabs.map(c => {
                const active = categoryTab === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryTab(c.id)}
                    className="shrink-0 h-9 px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors max-w-[200px] truncate"
                    style={{
                      backgroundColor: active ? colors.primary : colors.white,
                      color: active ? colors.white : colors.textSecondary,
                      border: `1px solid ${active ? colors.primary : colors.border}`,
                    }}
                    title={c.name}
                  >
                    {c.name}
                    <span className="opacity-80 font-normal"> ({c.productsCount})</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 min-h-[1.25rem] mb-1">
            {productsLoading && products.length === 0 ? (
              <p className="text-sm" style={{ color: colors.textMuted }}>
                Loading products…
              </p>
            ) : productsFetching ? (
              <p className="text-xs" style={{ color: colors.textMuted }}>
                Updating…
              </p>
            ) : null}
          </div>

          <div
            className={cn(
              "flex flex-col flex-1 min-h-0 max-xl:max-h-[min(560px,58vh)] xl:flex-1 xl:min-h-0",
            )}
          >
            <div
              className={cn(
                "overflow-y-auto pr-1 min-h-0 flex-1",
                productView === "card" ? "grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3" : "space-y-2",
              )}
            >
              {products.map(p =>
              productView === "card" ? (
                <button
                  key={p.id}
                  type="button"
                  className="flex flex-col rounded-xl text-left transition-shadow hover:shadow-md overflow-hidden h-full min-h-[220px]"
                  style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                  onClick={() => onProductActivate(p)}
                >
                  <div className="aspect-square w-full overflow-hidden bg-gray-100 relative">
                    {p.image ? (
                      <img src={p.image} alt="" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs" style={{ color: colors.textMuted }}>
                        No image
                      </div>
                    )}
                    {p.hasVariations ? (
                      <span
                        className="absolute top-2 right-2 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: colors.primary, color: colors.white }}
                      >
                        Variants
                      </span>
                    ) : null}
                  </div>
                  <div className="p-3 flex flex-col flex-1 min-h-0">
                    <div className="font-medium text-sm line-clamp-2 leading-snug mb-1" style={{ color: colors.textPrimary }}>
                      {p.name}
                    </div>
                    <div className="text-xs mt-auto space-y-0.5" style={{ color: colors.textMuted }}>
                      <div className="font-semibold" style={{ color: colors.primary }}>
                        {formatPrice(numPrice(p.finalPrice))}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Stock {p.stock}</span>
                        <ShoppingBag size={16} style={{ color: colors.primary }} className="shrink-0 opacity-80" aria-hidden />
                      </div>
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  key={p.id}
                  type="button"
                  className="w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors hover:opacity-95"
                  style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                  onClick={() => onProductActivate(p)}
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-gray-100">
                    {p.image ? <img src={p.image} alt="" className="w-full h-full object-cover" loading="lazy" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm truncate" style={{ color: colors.textPrimary }}>
                      {p.name}
                    </div>
                    <div className="text-xs flex flex-wrap gap-x-2" style={{ color: colors.textMuted }}>
                      <span>{formatPrice(numPrice(p.finalPrice))}</span>
                      <span>Stock {p.stock}</span>
                      {p.hasVariations ? <span className="font-semibold" style={{ color: colors.primary }}>Variants</span> : null}
                    </div>
                  </div>
                  <ShoppingBag size={18} style={{ color: colors.primary }} className="shrink-0" />
                </button>
              ))}
              {!productsLoading && products.length === 0 && (
                <p
                  className={cn("text-sm text-center py-8", productView === "card" && "col-span-full")}
                  style={{ color: colors.textMuted }}
                >
                  No matching active products in this category.
                </p>
              )}
            </div>

            {productCount > 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-2 shrink-0 border-t"
                style={{ borderColor: colors.border }}
              >
                <p className="text-xs" style={{ color: colors.textMuted }}>
                  Page {productPage} of {productTotalPages} · {productCount} product{productCount === 1 ? "" : "s"}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="h-9 px-3 rounded-lg text-xs font-semibold disabled:opacity-40"
                    style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                    disabled={!productHasPrev || productsFetching}
                    onClick={() => setProductPage(p => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="h-9 px-3 rounded-lg text-xs font-semibold disabled:opacity-40"
                    style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                    disabled={!productHasNext || productsFetching}
                    onClick={() => setProductPage(p => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 min-h-0 xl:h-full xl:min-h-0">
          <div className="rounded-xl p-4 shadow-premium shrink-0" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <h2 className="font-semibold mb-3" style={{ color: colors.textPrimary }}>
              Cart
            </h2>
            {cart.length === 0 ? (
              <p className="text-sm py-6 text-center" style={{ color: colors.textMuted }}>
                Cart is empty. Tap a product to add.
              </p>
            ) : (
              <ul className="space-y-2 mb-3">
                {cart.map(l => (
                  <li
                    key={l.key}
                    className="flex items-center gap-2 p-2 rounded-lg text-sm"
                    style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                  >
                    <div className="w-10 h-10 rounded-md overflow-hidden shrink-0 bg-gray-100">
                      {l.image ? <img src={l.image} alt="" className="w-full h-full object-cover" loading="lazy" /> : null}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate" style={{ color: colors.textPrimary }}>
                        {l.name}
                      </div>
                      {l.variationLabel ? (
                        <div className="text-xs truncate" style={{ color: colors.textMuted }}>
                          {l.variationLabel}
                        </div>
                      ) : null}
                      <div className="text-xs" style={{ color: colors.textMuted }}>
                        {formatPrice(l.unitPrice)} × {l.quantity} = {formatPrice(l.unitPrice * l.quantity)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        className="h-8 w-8 rounded-lg flex items-center justify-center"
                        style={{ border: `1px solid ${colors.border}` }}
                        onClick={() => updateQty(l.key, -1)}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="w-6 text-center text-sm font-medium">{l.quantity}</span>
                      <button
                        type="button"
                        className="h-8 w-8 rounded-lg flex items-center justify-center"
                        style={{ border: `1px solid ${colors.border}` }}
                        onClick={() => updateQty(l.key, 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} />
                      </button>
                      <button
                        type="button"
                        className="h-8 w-8 rounded-lg flex items-center justify-center ml-1"
                        style={{ border: `1px solid ${colors.border}`, color: colors.error }}
                        onClick={() => removeLine(l.key)}
                        aria-label="Remove line"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="text-sm space-y-1 pt-2" style={{ borderTop: `1px solid ${colors.border}` }}>
              <div className="flex justify-between">
                <span style={{ color: colors.textMuted }}>Subtotal</span>
                <span className="font-medium">{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textMuted }}>Shipping</span>
                <span className="font-medium">{formatPrice(shippingFee)}</span>
              </div>
              {couponDiscount > 0 ? (
                <div className="flex justify-between" style={{ color: colors.success }}>
                  <span>Coupon</span>
                  <span className="font-medium">−{formatPrice(couponDiscount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold pt-1">
                <span style={{ color: colors.textPrimary }}>Total</span>
                <span style={{ color: colors.primary }}>{formatPrice(total)}</span>
              </div>
            </div>
          </div>

          <div
            className="rounded-xl p-4 shadow-premium flex flex-col flex-1 min-h-0 overflow-hidden"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <h2 className="shrink-0 font-semibold mb-3" style={{ color: colors.textPrimary }}>
              Checkout
            </h2>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: colors.textMuted }}>
                Link account (optional)
              </label>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={customerId === "" ? "" : String(customerId)}
                onChange={value => onPickCustomer(value === "" ? "" : Number(value))}
                options={[
                  { value: "", label: "Walk-in (no account)" },
                  ...customers.map(c => ({ value: String(c.id), label: `${c.name} — ${c.email}` })),
                ]}
                placeholder="Walk-in (no account)"
                searchPlaceholder="Search customer..."
              />
              {selectedCustomer && (
                <button
                  type="button"
                  className="mt-2 text-xs font-semibold"
                  style={{ color: colors.primary }}
                  onClick={() => applyCustomerPrefill(selectedCustomer)}
                >
                  Fill name, email, phone from account
                </button>
              )}
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: colors.textMuted }}>
                Shipping zone
              </label>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={shippingPlaceId === "" ? "" : String(shippingPlaceId)}
                onChange={value => setShippingPlaceId(value === "" ? "" : Number(value))}
                options={[
                  { value: "", label: "No zone (Rs.0)" },
                  ...shippingPlaces
                    .filter(s => s.status)
                    .map(s => ({ value: String(s.id), label: `${s.place} — ${s.price}` })),
                ]}
                placeholder="No zone (Rs.0)"
                searchPlaceholder="Search shipping zone..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                placeholder="Full name *"
                className="h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={form.fullName}
                onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))}
              />
              <input
                placeholder="Email *"
                type="email"
                className="h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              />
              <input
                placeholder="Phone"
                className="h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              />
              <input
                placeholder="City"
                className="h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={form.city}
                onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
              />
              <input
                placeholder="Street address"
                className="h-10 px-3 rounded-lg text-sm sm:col-span-2"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={form.address}
                onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
              />
            </div>
            <div className="flex flex-wrap gap-2 items-end">
              <input
                placeholder="Coupon code"
                className="flex-1 min-w-[140px] h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                value={couponCode}
                onChange={e => {
                  setCouponCode(e.target.value);
                  setCouponValid(null);
                  setCouponDiscount(0);
                }}
              />
              <button
                type="button"
                className="h-10 px-4 rounded-lg text-sm font-semibold"
                style={{ backgroundColor: colors.gray100, border: `1px solid ${colors.border}` }}
                disabled={!couponCode.trim() || subtotal <= 0 || validateCoupon.isPending}
                onClick={() => validateCoupon.mutate()}
              >
                Apply
              </button>
              {couponValid === true && <span className="text-xs font-medium" style={{ color: colors.success }}>Applied</span>}
              {couponValid === false && <span className="text-xs font-medium" style={{ color: colors.error }}>Invalid</span>}
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: colors.textMuted }}>
                Payment method
              </label>
              <AdminSearchableSelect
                className="h-10 rounded-lg text-sm"
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={[
                  { value: "cod", label: "Cash on delivery" },
                  { value: "cash", label: "Cash (in store)" },
                  { value: "qr", label: "QR payment" },
                  { value: "esewa", label: "eSewa" },
                  { value: "khalti", label: "Khalti" },
                  { value: "bank", label: "Bank transfer" },
                ]}
                placeholder="Select payment method"
                searchPlaceholder="Search payment method..."
              />
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={markPaid} onChange={e => setMarkPaid(e.target.checked)} />
              <span style={{ color: colors.textPrimary }}>Payment received (mark order as paid)</span>
            </label>
            <textarea
              placeholder="Customer-visible order notes (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-lg text-sm resize-none"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={orderNotes}
              onChange={e => setOrderNotes(e.target.value)}
            />
            <textarea
              placeholder="Internal admin note (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-lg text-sm resize-none"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={adminNote}
              onChange={e => setAdminNote(e.target.value)}
            />
            </div>
            <div className="shrink-0 pt-3 mt-1" style={{ borderTop: `1px solid ${colors.border}` }}>
              <button
                type="button"
                className="w-full h-11 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: colors.primary }}
                disabled={cart.length === 0 || !form.fullName.trim() || !walkInEmailOk || createOrder.isPending}
                onClick={() => {
                  if (!walkInEmailOk) {
                    toast.error("Enter a valid email for walk-in orders.");
                    return;
                  }
                  createOrder.mutate();
                }}
              >
                {createOrder.isPending ? "Creating…" : "Create order"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={!!variantProduct && !!variantDetail} onOpenChange={open => !open && setVariantProduct(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{variantProduct?.name}</DialogTitle>
          </DialogHeader>
          {combos && combos.length > 0 ? (
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {combos.map(c => {
                const unit = combinationFinalPriceNum(c.price, c.discount, c.discountType);
                const active = selectedCombo?.key === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    className="w-full text-left p-3 rounded-xl text-sm transition-colors"
                    style={{
                      border: `2px solid ${active ? colors.primary : colors.border}`,
                      backgroundColor: active ? colors.primaryLight : colors.white,
                    }}
                    onClick={() => setSelectedCombo(c)}
                  >
                    <div className="font-medium" style={{ color: colors.textPrimary }}>
                      {c.key}
                    </div>
                    <div className="text-xs mt-1" style={{ color: colors.textMuted }}>
                      {formatPrice(unit)} · Stock {c.stock}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No variant combinations found. Try editing this product in admin.
            </p>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <button
              type="button"
              className="h-10 px-4 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              onClick={() => {
                setVariantProduct(null);
                setVariantDetail(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="h-10 px-4 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: colors.primary }}
              disabled={!selectedCombo || selectedCombo.stock < 1}
              onClick={confirmVariantAdd}
            >
              Add to cart
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default AdminPosPage;
