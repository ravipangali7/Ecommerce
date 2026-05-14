import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2, ArrowLeft, Tag } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiDelete, apiPatch, apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type CartLine = {
  id: number;
  quantity: number;
  variation: string;
  linePrice?: string;
  isFreeGift?: boolean;
  parentProductId?: number | null;
  product: {
    id: number;
    name: string;
    slug: string;
    price: string;
    discount: string;
    discountType: "percentage" | "flat";
    finalPrice: string;
    image: string;
  };
};

const CartPage = () => {
  const qc = useQueryClient();
  const { data: lines = [], isLoading, error } = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiGet<CartLine[]>("/cart/"),
    retry: false,
  });

  const invalidateCart = () => {
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["cart", "count"] });
  };

  const updateQty = useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) =>
      apiPatch<CartLine>(`/cart/lines/${id}/`, { quantity }),
    onSuccess: invalidateCart,
  });

  const removeLine = useMutation({
    mutationFn: (id: number) => apiDelete(`/cart/lines/${id}/`),
    onSuccess: invalidateCart,
  });

  const subtotal = lines.reduce((sum, item) => {
    const fp = numPrice(item.linePrice ?? item.product.finalPrice);
    return sum + fp * item.quantity;
  }, 0);
  const shipping = subtotal > 200000 ? 0 : 100;
  const total = subtotal + shipping;

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6">
        <h1 className="text-xl font-bold mb-6" style={{ color: colors.textPrimary }}>Shopping Cart ({lines.length})</h1>
        {error && <p className="mb-4 text-sm" style={{ color: colors.error }}>{(error as Error).message}</p>}
        {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
        {!isLoading && lines.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-lg font-medium mb-2" style={{ color: colors.textPrimary }}>Your cart is empty</p>
            <Link to="/" className="inline-flex px-6 py-3 rounded-xl text-sm font-semibold" style={{ backgroundColor: colors.primary, color: colors.white }}>Shop Now</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-4">
              {lines.map(item => {
                const fp = numPrice(item.linePrice ?? item.product.finalPrice);
                const isFreeGift = Boolean(item.isFreeGift);
                return (
                  <div key={item.id} className="flex gap-4 p-4 rounded-2xl shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                    <img src={item.product.image || "/placeholder.svg"} alt={item.product.name} className="w-20 h-20 md:w-24 md:h-24 rounded-xl object-cover" loading="lazy" />
                    <div className="flex-1 min-w-0">
                      <Link to={`/product/${item.product.slug}`} className="text-sm font-semibold line-clamp-1" style={{ color: colors.textPrimary }}>{item.product.name}</Link>
                      {item.variation && <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>{item.variation}</p>}
                      {isFreeGift && <p className="text-xs mt-0.5 font-semibold" style={{ color: colors.success }}>Free gift (auto-managed)</p>}
                      <p className="text-base font-bold mt-1" style={{ color: colors.textPrimary }}>{formatPrice(fp)}</p>
                      <div className="flex items-center justify-between mt-2">
                        <div className="inline-flex items-center rounded-xl" style={{ border: `1px solid ${colors.border}` }}>
                          <button type="button" className="w-9 h-9 flex items-center justify-center rounded-l-xl disabled:opacity-50" disabled={isFreeGift} onClick={() => updateQty.mutate({ id: item.id, quantity: Math.max(1, item.quantity - 1) })}><Minus size={14} /></button>
                          <span className="w-10 text-center text-sm font-medium">{item.quantity}</span>
                          <button type="button" className="w-9 h-9 flex items-center justify-center rounded-r-xl disabled:opacity-50" disabled={isFreeGift} onClick={() => updateQty.mutate({ id: item.id, quantity: item.quantity + 1 })}><Plus size={14} /></button>
                        </div>
                        {!isFreeGift && (
                          <button type="button" className="p-2 rounded-xl" style={{ color: colors.error }} onClick={() => removeLine.mutate(item.id)}><Trash2 size={16} /></button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: colors.primary }}><ArrowLeft size={14} /> Continue Shopping</Link>
            </div>
            <div className="md:sticky md:top-28 h-fit">
              <div className="rounded-2xl p-5 shadow-premium" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                <h3 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>Order Summary</h3>
                <div className="space-y-2.5 text-sm mb-4">
                  <div className="flex justify-between"><span style={{ color: colors.textSecondary }}>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
                  <div className="flex justify-between"><span style={{ color: colors.textSecondary }}>Shipping</span><span>{shipping === 0 ? "Free" : formatPrice(shipping)}</span></div>
                </div>
                <div className="flex gap-2 mb-4">
                  <span className="text-xs flex items-center gap-1" style={{ color: colors.textMuted }}><Tag size={12} /> Coupon at checkout</span>
                </div>
                <div className="flex justify-between font-bold pt-3 mb-4 text-base" style={{ borderTop: `1px solid ${colors.border}` }}>
                  <span>Total</span><span style={{ color: colors.primary }}>{formatPrice(total)}</span>
                </div>
                <Link to="/checkout" className="w-full h-12 rounded-xl text-sm font-semibold flex items-center justify-center" style={{ backgroundColor: colors.primary, color: colors.white }}>Proceed to Checkout</Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </WebsiteLayout>
  );
};

export default CartPage;
