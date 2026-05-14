import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Calculator, ChevronRight } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import type { ProductCardProduct } from "@/components/shared/ProductCard";

type PublicSettings = {
  emiEnable?: boolean | string;
  emiMinimumAmount?: string;
  emiInterestRate?: string;
  emiTenureOptions?: number[];
  emiProcessingFee?: string;
};

function computeEmiEstimate(params: {
  principalBase: number;
  down: string;
  tenureMonths: number;
  interestRatePct: string | number | undefined;
}) {
  const ratePct = numPrice(params.interestRatePct ?? 0);
  const rate = ratePct / 100;
  const down = numPrice(params.down || 0);
  const principal = params.principalBase - down;
  if (principal <= 0 || params.tenureMonths < 1) {
    return { monthly: 0, interest: 0, total: 0, principal: 0 } as const;
  }
  const interest = principal * rate * (params.tenureMonths / 12);
  const total = principal + interest;
  return { monthly: total / params.tenureMonths, interest, total, principal } as const;
}

const EmiCalculatorPage = () => {
  const [productId, setProductId] = useState<string>("");
  const [tenure, setTenure] = useState(6);
  const [downpayment, setDownpayment] = useState("0");

  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: ["products", "emi-calculator"],
    queryFn: () => apiGet<ProductCardProduct[]>("/products/?emi_eligible=1"),
    staleTime: 60_000,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<PublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const tenureOptions = useMemo(() => {
    const raw = settings?.emiTenureOptions;
    if (Array.isArray(raw) && raw.length) return raw.map(n => Number(n)).filter(n => n > 0);
    return [3, 6, 9, 12];
  }, [settings?.emiTenureOptions]);

  useEffect(() => {
    if (tenureOptions.length && !tenureOptions.includes(tenure)) {
      setTenure(tenureOptions[0]);
    }
  }, [tenureOptions, tenure]);

  useEffect(() => {
    if (!products.length || productId) return;
    setProductId(String(products[0].id));
  }, [products, productId]);

  const selected = useMemo(
    () => products.find(p => String(p.id) === productId) ?? null,
    [products, productId],
  );

  const priceNum = useMemo(() => {
    if (!selected) return 0;
    if (selected.finalPrice !== undefined && selected.finalPrice !== "") return numPrice(selected.finalPrice);
    const price = numPrice(selected.price);
    const discount = numPrice(selected.discount);
    if (selected.discountType === "percentage") {
      return Math.max(0, price - (price * discount) / 100);
    }
    return Math.max(0, price - discount);
  }, [selected]);

  const estimate = useMemo(
    () =>
      computeEmiEstimate({
        principalBase: priceNum,
        down: downpayment,
        tenureMonths: tenure,
        interestRatePct: settings?.emiInterestRate,
      }),
    [priceNum, downpayment, tenure, settings?.emiInterestRate],
  );

  const emiGloballyOn = settings?.emiEnable === true || settings?.emiEnable === "true";
  const minEmi = numPrice(settings?.emiMinimumAmount ?? 0);
  const processingFee = numPrice(settings?.emiProcessingFee ?? 0);

  return (
    <WebsiteLayout>
      <div className="max-w-[720px] mx-auto px-4 py-8 md:py-12">
        <div className="flex items-start gap-4 mb-8">
          <div
            className="h-14 w-14 rounded-2xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
          >
            <Calculator className="w-7 h-7" style={{ color: colors.primary }} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>
              EMI calculator
            </h1>
            <p className="text-sm mt-2 leading-relaxed" style={{ color: colors.textMuted }}>
              Choose a product to use its current price, then adjust tenure and down payment. Figures update instantly and
              use the same estimate rules as on the product page (not a financing offer).
            </p>
          </div>
        </div>

        {!emiGloballyOn && (
          <div className="rounded-xl px-4 py-3 mb-6 text-sm" style={{ backgroundColor: colors.warningLight, color: colors.warning }}>
            EMI checkout is currently turned off in store settings. You can still explore indicative numbers below.
          </div>
        )}

        <div className="rounded-2xl p-5 md:p-8 space-y-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          {loadingProducts && <p className="text-sm" style={{ color: colors.textMuted }}>Loading products…</p>}

          {!loadingProducts && !products.length && (
            <p className="text-sm" style={{ color: colors.textMuted }}>
              No EMI-eligible products are available yet. Ask the store to mark products as EMI eligible, or browse the catalog
              and apply from a product page when EMI is enabled.
            </p>
          )}

          {!loadingProducts && products.length > 0 && (
            <>
              <div>
                <label className="text-xs font-semibold block mb-2" style={{ color: colors.textPrimary }}>
                  Product
                </label>
                <select
                  className="w-full h-11 px-3 rounded-xl text-sm"
                  style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                  value={productId}
                  onChange={e => setProductId(e.target.value)}
                >
                  {products.map(p => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {selected?.hasVariations && (
                  <p className="text-xs mt-2" style={{ color: colors.textMuted }}>
                    Price shown is the default listing amount. Configured variants may differ — open the product for exact combinations.
                  </p>
                )}
              </div>

              {selected && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span style={{ color: colors.textSecondary }}>
                    Price used: <strong style={{ color: colors.textPrimary }}>{formatPrice(priceNum)}</strong>
                  </span>
                  <Link
                    to={`/product/${selected.slug}`}
                    className="inline-flex items-center gap-1 font-semibold text-sm"
                    style={{ color: colors.primary }}
                  >
                    View product <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="text-xs font-semibold block mb-2" style={{ color: colors.textPrimary }}>
                    Tenure (months)
                  </label>
                  <select
                    className="w-full h-11 px-3 rounded-xl text-sm"
                    style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                    value={tenure}
                    onChange={e => setTenure(Number(e.target.value))}
                  >
                    {tenureOptions.map(m => (
                      <option key={m} value={m}>
                        {m} months
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-2" style={{ color: colors.textPrimary }}>
                    Down payment (Rs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="w-full h-11 px-3 rounded-xl text-sm"
                    style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                    value={downpayment}
                    onChange={e => setDownpayment(e.target.value)}
                  />
                </div>
              </div>

              <div
                className="rounded-xl p-5 space-y-3"
                style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
              >
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.textMuted }}>
                  Estimate
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl font-bold tabular-nums" style={{ color: colors.textPrimary }}>
                    {formatPrice(estimate.monthly)}
                  </span>
                  <span className="text-sm" style={{ color: colors.textSecondary }}>
                    / month
                  </span>
                </div>
                <ul className="text-sm space-y-1.5 pt-2" style={{ color: colors.textSecondary }}>
                  <li>Financed principal: {formatPrice(estimate.principal)}</li>
                  <li>Interest component (estimate): {formatPrice(estimate.interest)}</li>
                  <li>Total payable over tenure: {formatPrice(estimate.total)}</li>
                </ul>
              </div>

              <div className="text-xs leading-relaxed space-y-2" style={{ color: colors.textMuted }}>
                <p>
                  Indicative only. Uses annual-style rate factor {numPrice(settings?.emiInterestRate ?? 0)}% applied over the
                  selected tenure, matching the storefront EMI tab. Minimum order value for EMI when enabled: {formatPrice(minEmi)}.
                </p>
                {processingFee > 0 && <p>Processing fee (informational): {formatPrice(processingFee)}</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </WebsiteLayout>
  );
};

export default EmiCalculatorPage;
