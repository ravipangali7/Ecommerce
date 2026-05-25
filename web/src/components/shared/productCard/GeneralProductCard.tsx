import { Link } from "react-router-dom";
import { Heart, ShoppingBag, Star, Eye, Gift } from "lucide-react";
import colors from "@/constants/colors";
import type { ProductCardProduct } from "@/components/shared/productCard/types";
import { useProductCardLogic } from "@/components/shared/productCard/useProductCardLogic";

const GeneralProductCard = ({ product, onAddToCart }: { product: ProductCardProduct; onAddToCart?: () => void }) => {
  const {
    brand,
    price,
    finalPrice,
    hasDiscount,
    outOfStock,
    inWishlist,
    formatPrice: fmt,
    toggleWishlist,
    handleAddToCart,
    cartLabel,
    addCartPending,
    wishlistPending,
  } = useProductCardLogic(product, onAddToCart);

  return (
    <div
      className="group rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 shadow-premium hover:shadow-premium-lg"
      style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
    >
      <div className="relative aspect-square overflow-hidden">
        <img
          src={product.image || "/placeholder.svg"}
          alt={product.name}
          className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 ${outOfStock ? "grayscale" : ""}`}
          loading="lazy"
        />
        {hasDiscount && (
          <div className="absolute top-2.5 left-2.5 z-10">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shadow-sm" style={{ backgroundColor: colors.primary, color: colors.white }}>
              Offer
            </span>
          </div>
        )}
        {product.freeProduct && (
          <Link
            to={`/product/${product.freeProduct.slug}`}
            className="absolute bottom-2 right-2 z-20 w-[30%] max-w-[4.75rem] min-w-[3.25rem] flex flex-col overflow-hidden rounded-xl bg-white shadow-lg"
            style={{ borderWidth: 2, borderStyle: "solid", borderColor: colors.success }}
            onClick={e => e.stopPropagation()}
          >
            <div className="relative h-11 sm:h-12 overflow-hidden bg-white">
              {product.freeProduct.image ? (
                <img src={product.freeProduct.image} alt="" className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <Gift size={22} strokeWidth={1.5} style={{ color: colors.success }} aria-hidden />
              )}
            </div>
            <div className="py-0.5 text-center text-[8px] font-bold uppercase text-white sm:text-[9px]" style={{ background: colors.freeGiftBannerGradient }}>
              FREE
            </div>
          </Link>
        )}
        <button
          type="button"
          className="absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm disabled:opacity-50"
          style={{ backgroundColor: "rgba(255,255,255,0.95)" }}
          aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
          disabled={wishlistPending}
          onClick={toggleWishlist}
        >
          <Heart size={16} strokeWidth={1.5} fill={inWishlist ? colors.error : "none"} style={{ color: inWishlist ? colors.error : colors.textMuted }} />
        </button>
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300" style={{ backgroundColor: "rgba(255,255,255,0.5)", backdropFilter: "blur(4px)" }}>
          <Link to={`/product/${product.slug}`} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium shadow-premium" style={{ backgroundColor: colors.white, color: colors.textPrimary }}>
            <Eye size={14} strokeWidth={1.5} /> Quick View
          </Link>
        </div>
      </div>
      <div className="p-3.5 md:p-4">
        {brand && (
          <div className="flex items-center gap-1.5 mb-1.5">
            {brand.image && <img src={brand.image} alt="" className="w-4 h-4 rounded object-cover" loading="lazy" />}
            <span className="text-[11px] font-medium" style={{ color: colors.textMuted }}>{brand.name}</span>
          </div>
        )}
        <Link to={`/product/${product.slug}`}>
          <h3 className="text-sm font-medium line-clamp-2 mb-2 transition-colors hover:opacity-80" style={{ color: colors.textPrimary }}>{product.name}</h3>
        </Link>
        <div className="flex items-center gap-1 mb-2.5">
          <div className="flex">
            {[1, 2, 3, 4, 5].map(star => (
              <Star key={star} size={12} fill={star <= Math.round(product.rating) ? colors.accent : "none"} color={star <= Math.round(product.rating) ? colors.accent : colors.gray300} />
            ))}
          </div>
          <span className="text-[11px]" style={{ color: colors.textMuted }}>({product.reviewCount})</span>
        </div>
        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-lg font-bold" style={{ color: colors.textPrimary }}>{fmt(finalPrice)}</span>
          {hasDiscount && <span className="text-xs line-through" style={{ color: colors.textMuted }}>{fmt(price)}</span>}
        </div>
        {product.emiEligible && (
          <p className="text-[10px] px-2.5 py-1 rounded-lg inline-block mb-2.5" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>
            EMI Available
          </p>
        )}
        <button
          type="button"
          className="w-full h-10 md:h-11 rounded-xl text-xs font-semibold transition-all duration-200 hover:shadow-md disabled:opacity-40 min-h-[44px] flex items-center justify-center gap-1"
          style={{ backgroundColor: outOfStock ? colors.gray300 : colors.primary, color: colors.white }}
          disabled={outOfStock || addCartPending}
          onClick={handleAddToCart}
        >
          <ShoppingBag size={14} strokeWidth={1.5} />
          {cartLabel}
        </button>
      </div>
    </div>
  );
};

export default GeneralProductCard;
