import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";

type CartLine = {
  id: number;
  quantity: number;
  variation: string;
  linePrice?: string;
  isFreeGift?: boolean;
  product: {
    id: number;
    name: string;
    slug: string;
    finalPrice: string;
    image: string;
  };
};

type ShippingPlace = { id: number; place: string; price: string };

type OrderCreated = { orderNumber: string; id: number };
type CheckoutPrefillOrder = {
  id: number;
  customerEmail?: string;
  shippingEmail?: string;
  shippingName?: string;
  shippingPhone?: string;
  shippingCity?: string;
  shippingAddress?: string;
  shippingPostalCode?: string;
  shippingPlaceId?: number | null;
};

type MeProfile = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  points?: number;
  earnCode?: string;
  shippingAddress?: {
    fullName?: string;
    phone?: string;
    line1?: string;
    street?: string;
    city?: string;
    postalCode?: string;
  };
};

const steps = ["Shipping", "Review"];

/** Checkout is cash on delivery only; sent as `cod` → `cash_on_delivery` on the server. */
const CHECKOUT_PAYMENT_METHOD = "cod";

const EARN_CODE_STORAGE_KEY = "EcommerceEarnCode";

const CheckoutPage = () => {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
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
  const [shippingPlaceId, setShippingPlaceId] = useState<number | "">("");
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponValid, setCouponValid] = useState<boolean | null>(null);
  const [orderDone, setOrderDone] = useState<OrderCreated | null>(null);
  const [usePoints, setUsePoints] = useState(0);
  const didAutofillRef = useRef(false);
  const didApplyUrlPointsRef = useRef(false);

  const { data: lines = [], isLoading: cartLoading } = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiGet<CartLine[]>("/cart/"),
    retry: false,
  });

  const { data: places = [] } = useQuery({
    queryKey: ["shipping-places"],
    queryFn: () => apiGet<ShippingPlace[]>("/shipping-places/"),
    staleTime: 120_000,
  });

  const { data: publicSettings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<MeProfile>("/auth/me/"),
    enabled: isAuthenticated(),
  });

  const { data: myOrders = [] } = useQuery({
    queryKey: ["account", "orders"],
    queryFn: () => apiGet<CheckoutPrefillOrder[]>("/account/orders/"),
    enabled: isAuthenticated(),
  });

  useEffect(() => {
    if (!isAuthenticated() || didAutofillRef.current) return;

    const latestOrder = myOrders[0];
    if (latestOrder) {
      const latestPlaceId = typeof latestOrder.shippingPlaceId === "number" ? latestOrder.shippingPlaceId : "";
      setShippingPlaceId(latestPlaceId);
      setForm(prev => ({
        ...prev,
        fullName: latestOrder.shippingName ?? "",
        email: latestOrder.shippingEmail || latestOrder.customerEmail || "",
        phone: latestOrder.shippingPhone ?? "",
        city: latestOrder.shippingCity ?? "",
        address: latestOrder.shippingAddress ?? "",
        postalCode: latestOrder.shippingPostalCode ?? "",
      }));
      didAutofillRef.current = true;
      return;
    }

    if (me) {
      const addr = me.shippingAddress ?? {};
      const profileName = `${me.firstName ?? ""} ${me.lastName ?? ""}`.trim();
      setForm(prev => ({
        ...prev,
        fullName: addr.fullName || profileName,
        email: me.email ?? "",
        phone: addr.phone || me.phone || "",
        city: addr.city ?? "",
        address: addr.line1 || addr.street || "",
        postalCode: addr.postalCode ?? "",
      }));
      didAutofillRef.current = true;
    }
  }, [me, myOrders]);

  const subtotal = useMemo(
    () =>
      lines.reduce((s, ln) => {
        const unit = numPrice(ln.linePrice ?? ln.product.finalPrice);
        return s + unit * ln.quantity;
      }, 0),
    [lines],
  );

  const freeShippingAbove = useMemo(() => {
    const raw = publicSettings?.freeShippingAbove;
    if (raw == null || String(raw).trim() === "") return 20000;
    const n = numPrice(String(raw));
    return Number.isFinite(n) ? n : 20000;
  }, [publicSettings]);

  const shippingFee = useMemo(() => {
    let fee = 0;
    if (shippingPlaceId) {
      const sp = places.find(p => p.id === shippingPlaceId);
      fee = sp ? numPrice(sp.price) : 0;
    }
    if (freeShippingAbove > 0 && subtotal >= freeShippingAbove) return 0;
    return fee;
  }, [shippingPlaceId, places, subtotal, freeShippingAbove]);

  const payableBeforePoints = Math.max(0, subtotal + shippingFee - couponDiscount);
  const maxPointsSpend = useMemo(() => {
    if (!isAuthenticated()) return 0;
    const cartCap = Math.floor(payableBeforePoints);
    if (me == null) return Math.max(0, cartCap);
    const bal = me.points ?? 0;
    return Math.min(cartCap, Math.max(0, bal));
  }, [payableBeforePoints, me]);

  useEffect(() => {
    if (!isAuthenticated()) return;
    const raw = searchParams.get("usePoints");
    if (raw == null || raw === "") return;
    setStep(1);
    if (didApplyUrlPointsRef.current) return;
    const n = parseInt(raw, 10);
    if (Number.isNaN(n) || n < 0) return;
    didApplyUrlPointsRef.current = true;
    setUsePoints(n);
  }, [searchParams]);

  useEffect(() => {
    if (cartLoading) return;
    setUsePoints(p => Math.min(Math.max(0, p), maxPointsSpend));
  }, [maxPointsSpend, cartLoading]);

  const total = Math.max(0, payableBeforePoints - usePoints);

  const validateCoupon = useMutation({
    mutationFn: async () => {
      const res = await apiPost<{ valid: boolean; discount?: string }>("/checkout/validate-coupon/", {
        code: couponCode.trim(),
        subtotal: subtotal.toFixed(2),
      });
      return res;
    },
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

  const placeOrder = useMutation({
    mutationFn: () => {
      const storedEarn = (typeof localStorage !== "undefined" && localStorage.getItem(EARN_CODE_STORAGE_KEY)) || "";
      const earnFromUser = (me as MeProfile | undefined)?.earnCode?.trim() || "";
      const earnCode = (storedEarn || earnFromUser).slice(0, 32);

      const jsonBody: Record<string, unknown> = {
        shippingPlaceId: shippingPlaceId || undefined,
        couponCode: couponCode.trim() || undefined,
        sameAsBilling: form.sameAsBilling,
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        country: form.country,
        state: form.state,
        city: form.city,
        address: form.address,
        postalCode: form.postalCode,
        paymentMethod: CHECKOUT_PAYMENT_METHOD,
      };
      if (isAuthenticated() && usePoints > 0) {
        jsonBody.usePoints = usePoints;
      }
      if (isAuthenticated() && earnCode) {
        jsonBody.earnCode = earnCode;
      }
      return apiPost<OrderCreated>("/checkout/", jsonBody);
    },
    onSuccess: data => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["cart", "count"] });
      qc.invalidateQueries({ queryKey: ["auth", "me"] });
      qc.invalidateQueries({ queryKey: ["account", "redeem-eligible"] });
      setOrderDone({ orderNumber: data.orderNumber, id: data.id });
    },
  });

  if (orderDone) {
    return (
      <WebsiteLayout>
        <div className="max-w-lg mx-auto px-4 py-16 text-center animate-fade-in-up">
          <div className="w-20 h-20 rounded-2xl mx-auto mb-6 flex items-center justify-center" style={{ backgroundColor: colors.successLight }}>
            <Check size={40} style={{ color: colors.success }} />
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>
            Order Placed Successfully!
          </h1>
          <p className="text-lg font-semibold mb-1" style={{ color: colors.primary }}>
            {orderDone.orderNumber}
          </p>
          <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
            Thank you for your order. We will send you tracking details soon.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link
              to="/"
              className="px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 hover:shadow-md min-h-[48px] flex items-center"
              style={{ backgroundColor: colors.primary, color: colors.white }}
            >
              Continue Shopping
            </Link>
            {isAuthenticated() ? (
              <Link
                to="/account/orders"
                className="px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 hover:shadow-md min-h-[48px] flex items-center"
                style={{ border: `1.5px solid ${colors.primary}`, color: colors.primary }}
              >
                My Orders
              </Link>
            ) : (
              <Link
                to="/register"
                className="px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 hover:shadow-md min-h-[48px] flex items-center"
                style={{ border: `1.5px solid ${colors.primary}`, color: colors.primary }}
              >
                Create account
              </Link>
            )}
          </div>
        </div>
      </WebsiteLayout>
    );
  }

  return (
    <WebsiteLayout>
      <div className="max-w-[900px] mx-auto px-4 py-6">
        {!isAuthenticated() && (
          <div
            className="mb-4 rounded-xl px-4 py-3 text-sm"
            style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}`, color: colors.textSecondary }}
          >
            Checking out as a guest. Save your carts and history anytime by{" "}
            <Link to="/login" state={{ from: { pathname: "/checkout" } }} className="font-semibold" style={{ color: colors.primary }}>
              signing in
            </Link>
            .
          </div>
        )}
        {cartLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading cart…</p>}
        {!cartLoading && lines.length === 0 && (
          <div className="rounded-xl p-6 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <p className="mb-4" style={{ color: colors.textPrimary }}>
              Your cart is empty.
            </p>
            <Link to="/" className="text-sm font-semibold" style={{ color: colors.primary }}>
              Continue shopping
            </Link>
          </div>
        )}

        {lines.length > 0 && (
          <>
            <div className="flex items-center justify-center mb-8">
              {steps.map((s, i) => (
                <div key={s} className="flex items-center">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold transition-all duration-300"
                      style={{ backgroundColor: i <= step ? colors.primary : colors.gray200, color: i <= step ? colors.white : colors.textMuted }}
                    >
                      {i < step ? <Check size={14} /> : i + 1}
                    </div>
                    <span className="text-sm font-medium hidden sm:inline" style={{ color: i <= step ? colors.textPrimary : colors.textMuted }}>
                      {s}
                    </span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className="w-12 md:w-20 h-0.5 mx-2 rounded-full transition-colors" style={{ backgroundColor: i < step ? colors.primary : colors.gray200 }} />
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2">
                {step === 0 && (
                  <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                    <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
                      Shipping
                    </h2>
                    <label className="text-xs font-semibold mb-1.5 block" style={{ color: colors.textPrimary }}>
                      Delivery area
                    </label>
                    <select
                      className="w-full h-11 px-3 rounded-xl text-sm mb-4"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={shippingPlaceId}
                      onChange={e => setShippingPlaceId(e.target.value ? Number(e.target.value) : "")}
                    >
                      <option value="">Select place (optional)</option>
                      {places.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.place} — {formatPrice(numPrice(p.price))}
                        </option>
                      ))}
                    </select>
                    <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
                      Address
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(
                        [
                          { key: "fullName", label: "Full Name" },
                          { key: "email", label: "Email" },
                          { key: "phone", label: "Phone" },
                          { key: "city", label: "City" },
                          { key: "address", label: "Street Address", full: true },
                          { key: "postalCode", label: "Postal Code" },
                        ] as const
                      ).map(f => (
                        <div key={f.key} className={"full" in f && f.full ? "md:col-span-2" : ""}>
                          <label className="text-xs font-semibold mb-1.5 block" style={{ color: colors.textPrimary }}>
                            {f.label}
                          </label>
                          <input
                            type="text"
                            className="w-full h-11 px-3 rounded-xl text-sm transition-all duration-200 focus:shadow-md min-h-[44px]"
                            style={{ border: `1px solid ${colors.border}` }}
                            value={form[f.key]}
                            onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                          />
                        </div>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 mt-4 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={form.sameAsBilling}
                        onChange={e => setForm({ ...form, sameAsBilling: e.target.checked })}
                        className="w-4 h-4"
                        style={{ accentColor: colors.primary }}
                      />
                      <span className="text-sm" style={{ color: colors.textSecondary }}>
                        Billing address same as shipping
                      </span>
                    </label>
                    <div className="mt-4 flex flex-wrap gap-2 items-end">
                      <div className="flex-1 min-w-[160px]">
                        <label className="text-xs font-semibold mb-1.5 block" style={{ color: colors.textPrimary }}>
                          Coupon
                        </label>
                        <input
                          type="text"
                          className="w-full h-11 px-3 rounded-xl text-sm"
                          style={{ border: `1px solid ${colors.border}` }}
                          value={couponCode}
                          onChange={e => {
                            setCouponCode(e.target.value);
                            setCouponValid(null);
                          }}
                          placeholder="Code"
                        />
                      </div>
                      <button
                        type="button"
                        className="h-11 px-4 rounded-xl text-sm font-semibold"
                        style={{ border: `1px solid ${colors.border}` }}
                        onClick={() => validateCoupon.mutate()}
                        disabled={validateCoupon.isPending || !couponCode.trim()}
                      >
                        Apply
                      </button>
                    </div>
                    {couponValid === true && <p className="text-xs mt-1" style={{ color: colors.success }}>Coupon applied</p>}
                    {couponValid === false && <p className="text-xs mt-1" style={{ color: colors.error }}>Invalid or expired coupon</p>}
                    <button
                      type="button"
                      className="mt-6 h-12 px-8 rounded-xl text-sm font-semibold transition-all duration-200 hover:shadow-md min-h-[48px]"
                      style={{ backgroundColor: colors.primary, color: colors.white }}
                      onClick={() => setStep(1)}
                    >
                      Continue to Review
                    </button>
                  </div>
                )}

                {step === 1 && (
                  <div className="rounded-2xl p-5 md:p-6 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                    <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
                      Review Order
                    </h2>
                    {lines.map(item => (
                      <div key={item.id} className="flex gap-3 py-3" style={{ borderBottom: `1px solid ${colors.border}` }}>
                        <img src={item.product.image || "/placeholder.svg"} alt={item.product.name} className="w-16 h-16 rounded-xl object-cover" loading="lazy" />
                        <div className="flex-1">
                          <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                            {item.product.name}
                          </p>
                          <p className="text-xs" style={{ color: colors.textMuted }}>
                            Qty: {item.quantity} · {item.variation || "—"}
                            {item.isFreeGift && (
                              <span className="block mt-0.5" style={{ color: colors.success }}>
                                Free gift item
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    ))}
                    {isAuthenticated() && (
                      <div className="mt-4 p-4 rounded-xl text-sm space-y-3" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                        <p className="font-semibold" style={{ color: colors.textPrimary }}>
                          Loyalty points
                        </p>
                        <p className="text-xs" style={{ color: colors.textSecondary }}>
                          Balance: {(me?.points ?? 0).toLocaleString()} pts · Up to {maxPointsSpend.toLocaleString()} pts can apply to this order
                          (subtotal + shipping − coupon).
                        </p>
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="flex-1 min-w-[120px]">
                            <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                              Points to use
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={maxPointsSpend}
                              className="w-full h-10 px-3 rounded-lg text-sm"
                              style={{ border: `1px solid ${colors.border}` }}
                              value={usePoints || ""}
                              onChange={e => {
                                const v = parseInt(e.target.value, 10);
                                if (Number.isNaN(v)) setUsePoints(0);
                                else setUsePoints(Math.min(Math.max(0, v), maxPointsSpend));
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            className="h-10 px-3 rounded-lg text-xs font-semibold"
                            style={{ border: `1px solid ${colors.border}`, color: colors.primary }}
                            onClick={() => setUsePoints(maxPointsSpend)}
                          >
                            Use max
                          </button>
                          <button
                            type="button"
                            className="h-10 px-3 rounded-lg text-xs font-semibold"
                            style={{ border: `1px solid ${colors.border}`, color: colors.textSecondary }}
                            onClick={() => setUsePoints(0)}
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                    {placeOrder.isError && (
                      <p className="text-sm mt-2" style={{ color: colors.error }}>
                        {(placeOrder.error as Error).message}
                      </p>
                    )}
                    <div className="flex gap-3 mt-6">
                      <button
                        type="button"
                        className="h-12 px-6 rounded-xl text-sm font-semibold transition-all duration-200 storefront-hover-surface-subtle min-h-[48px]"
                        style={{ border: `1px solid ${colors.border}`, color: colors.textSecondary }}
                        onClick={() => setStep(0)}
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        className="h-12 px-8 rounded-xl text-sm font-semibold transition-all duration-200 hover:shadow-md min-h-[48px] disabled:opacity-60"
                        style={{ backgroundColor: colors.primary, color: colors.white }}
                        disabled={placeOrder.isPending}
                        onClick={() => placeOrder.mutate()}
                      >
                        {placeOrder.isPending ? "Placing…" : "Place Order"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="h-fit rounded-2xl p-5 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                <h3 className="font-semibold mb-3 text-sm" style={{ color: colors.textPrimary }}>
                  Order Summary
                </h3>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span style={{ color: colors.textSecondary }}>Subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: colors.textSecondary }}>Shipping</span>
                    <span>{shippingFee === 0 ? "—" : formatPrice(shippingFee)}</span>
                  </div>
                  {couponDiscount > 0 && (
                    <div className="flex justify-between">
                      <span style={{ color: colors.textSecondary }}>Coupon</span>
                      <span>-{formatPrice(couponDiscount)}</span>
                    </div>
                  )}
                  {isAuthenticated() && usePoints > 0 && (
                    <div className="flex justify-between">
                      <span style={{ color: colors.textSecondary }}>Points</span>
                      <span>-{formatPrice(usePoints)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold pt-2 text-base" style={{ borderTop: `1px solid ${colors.border}` }}>
                    <span>Total</span>
                    <span style={{ color: colors.primary }}>{formatPrice(total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {lines.length > 0 && (
        <div className="md:hidden fixed bottom-16 left-0 right-0 z-40 p-3 shadow-premium" style={{ backgroundColor: colors.white, borderTop: `1px solid ${colors.border}` }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs" style={{ color: colors.textMuted }}>
                Total
              </p>
              <p className="text-lg font-bold" style={{ color: colors.primary }}>
                {formatPrice(total)}
              </p>
            </div>
            <button
              type="button"
              className="h-12 px-8 rounded-xl text-sm font-semibold min-h-[48px]"
              style={{ backgroundColor: colors.primary, color: colors.white }}
              onClick={() => {
                if (step < 1) setStep(step + 1);
                else placeOrder.mutate();
              }}
              disabled={placeOrder.isPending}
            >
              {step === 1 ? (placeOrder.isPending ? "…" : "Place Order") : "Continue"}
            </button>
          </div>
        </div>
      )}
    </WebsiteLayout>
  );
};

export default CheckoutPage;
