import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Loader2, ShoppingCart } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type ProductRow = {
  id: number;
  name: string;
  slug: string;
  image: string;
  finalPrice: string;
  pointCost: number;
  stock: number;
  canAfford: boolean;
};

type RedeemPayload = {
  availablePoints: number;
  earnCode: string;
  referralCode: string;
  rules: {
    perOrderPoint: number;
    perReferPoint: number;
    perOrderCommission: string;
  };
  products: ProductRow[];
};

const RedeemPage = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["account", "redeem-eligible"],
    queryFn: () => apiGet<RedeemPayload>("/account/redeem-eligible/"),
  });

  const addAndCheckout = useMutation({
    mutationFn: async ({ productId, pointCost }: { productId: number; pointCost: number }) => {
      await apiPost("/cart/add/", { productId, quantity: 1 });
      return pointCost;
    },
    onSuccess: pointCost => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["cart", "count"] });
      navigate(`/checkout?usePoints=${encodeURIComponent(String(pointCost))}`);
    },
    onError: () => setBusyId(null),
  });

  const products = data?.products ?? [];
  const empty = !isLoading && products.length === 0;
  const affordableCount = useMemo(() => products.filter(p => p.canAfford).length, [products]);

  const hint = useMemo(
    () =>
      "Redeemable items use your points at checkout as a discount (up to your cart subtotal). Shipping is paid separately if it applies.",
    [],
  );

  return (
    <CustomerPortalLayout>
      <div className="rounded-2xl p-5 md:p-6 shadow-premium mb-6" style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}>
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl shrink-0" style={{ backgroundColor: colors.white }}>
            <Gift size={22} style={{ color: colors.primary }} strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-lg font-semibold mb-1" style={{ color: colors.textPrimary }}>
              Redeem with points
            </h2>
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              {hint} Only in-stock simple products (no variant picker) are listed so the point price matches checkout.
            </p>
            {data && (
              <p className="text-sm font-semibold mt-2" style={{ color: colors.primary }}>
                Your balance: {data.availablePoints.toLocaleString()} pts
              </p>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p className="text-sm mb-4 p-3 rounded-xl bg-red-50" style={{ color: colors.error }}>
          {(error as Error).message}
        </p>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 text-sm" style={{ color: colors.textMuted }}>
          <Loader2 className="animate-spin" size={18} />
          Loading redeemable products…
        </div>
      )}

      {data && !isLoading && (
        <p className="text-xs mb-4" style={{ color: colors.textMuted }}>
          Order earn: +{data.rules.perOrderPoint} pts (self / no share code) · Referral reward: +{data.rules.perReferPoint} pts · Share
          orders: {data.rules.perOrderCommission}% of subtotal to earn-code owner.
          {products.length > 0 && affordableCount === 0 && (
            <span className="block mt-1 font-medium" style={{ color: colors.textSecondary }}>
              Your balance does not cover any listed item yet; earn more points or pick a lower-priced product.
            </span>
          )}
        </p>
      )}

      {empty && (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="font-medium mb-2" style={{ color: colors.textPrimary }}>
            Nothing to redeem yet
          </p>
          <p className="text-sm mb-4" style={{ color: colors.textSecondary }}>
            There are no in-stock simple products set up for points checkout right now. Check back later or browse the catalog.
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <Link
              to="/account/points"
              className="inline-flex px-4 py-2 rounded-xl text-sm font-semibold"
              style={{ backgroundColor: colors.primary, color: colors.white }}
            >
              Points history
            </Link>
            <button
              type="button"
              className="inline-flex px-4 py-2 rounded-xl text-sm font-semibold"
              style={{ border: `1px solid ${colors.border}`, color: colors.textSecondary }}
              onClick={() => void refetch()}
            >
              Refresh
            </button>
          </div>
        </div>
      )}

      {!isLoading && products.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map(p => {
            const cash = numPrice(p.finalPrice);
            const redeeming = busyId === p.id && addAndCheckout.isPending;
            const canGo = p.canAfford;
            return (
              <div
                key={p.id}
                className="rounded-2xl overflow-hidden shadow-premium flex flex-col"
                style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
              >
                <Link to={`/product/${p.slug}`} className="block aspect-square bg-slate-100">
                  <img src={p.image || "/placeholder.svg"} alt="" className="w-full h-full object-cover" loading="lazy" />
                </Link>
                <div className="p-4 flex flex-col flex-1">
                  <Link to={`/product/${p.slug}`} className="text-sm font-semibold line-clamp-2 hover:underline" style={{ color: colors.textPrimary }}>
                    {p.name}
                  </Link>
                  <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                    Cash {formatPrice(cash)} · Stock {p.stock}
                  </p>
                  <p className="text-sm font-bold mt-2" style={{ color: colors.primary }}>
                    {p.pointCost.toLocaleString()} pts
                    {!canGo && (
                      <span className="block text-xs font-normal mt-0.5" style={{ color: colors.textMuted }}>
                        Need {Math.max(0, p.pointCost - (data?.availablePoints ?? 0)).toLocaleString()} more pts
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={redeeming || !canGo}
                    className="mt-3 w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                    style={{
                      backgroundColor: canGo ? colors.primary : colors.border,
                      color: canGo ? colors.white : colors.textMuted,
                    }}
                    onClick={() => {
                      if (!canGo) return;
                      setBusyId(p.id);
                      addAndCheckout.mutate({ productId: p.id, pointCost: p.pointCost });
                    }}
                  >
                    {redeeming ? <Loader2 className="animate-spin" size={18} /> : <ShoppingCart size={18} />}
                    {canGo ? "Add & checkout" : "Not enough points"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default RedeemPage;
