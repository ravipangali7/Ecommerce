import { Link } from "react-router-dom";
import { Heart, Star, Gift, GitCompare } from "lucide-react";
import colors from "@/constants/colors";
import type { ProductCardProduct } from "@/components/shared/productCard/types";
import { useProductCardLogic } from "@/components/shared/productCard/useProductCardLogic";

const CosmeticProductCard = ({ product, onAddToCart }: { product: ProductCardProduct; onAddToCart?: () => void }) => {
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
    addCartPending,
    wishlistPending,
  } = useProductCardLogic(product, onAddToCart);

  const cosmeticCartLabel = outOfStock
    ? "OUT OF STOCK"
    : product.hasVariations
      ? "CHOOSE OPTIONS"
      : addCartPending
        ? "ADDING…"
        : "ADD TO CART";

  return (
    <div
      className="group flex flex-col h-full rounded-xl overflow-hidden bg-white border transition-all duration-300 hover:shadow-premium-lg hover:-translate-y-0.5"
      style={{ borderColor: colors.border }}
    >
      <div className="relative aspect-[4/5] overflow-hidden p-4 md:p-5" style={{ backgroundColor: "#FFFBFC" }}>
        <Link to={`/product/${product.slug}`} className="block h-full">
          <img
            src={product.image || "/placeholder.svg"}
            alt={product.name}
            className={`cosmetic-product-card__img w-full h-full object-contain transition-transform duration-500 group-hover:scale-105 ${outOfStock ? "opacity-50" : ""}`}
            loading="lazy"
          />
        </Link>
        {hasDiscount && (
          <span
            className="absolute top-3 left-3 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide rounded-full"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            Sale
          </span>
        )}
        <div className="absolute top-3 right-3 flex flex-col gap-2">
          <button
            type="button"
            className="w-9 h-9 rounded-full flex items-center justify-center shadow-sm border disabled:opacity-50"
            style={{ backgroundColor: colors.white, borderColor: colors.border }}
            aria-label="Wishlist"
            disabled={wishlistPending}
            onClick={toggleWishlist}
          >
            <Heart size={16} fill={inWishlist ? colors.primary : "none"} style={{ color: colors.primary }} />
          </button>
          <Link
            to={`/product/${product.slug}`}
            className="w-9 h-9 rounded-full flex items-center justify-center shadow-sm border"
            style={{ backgroundColor: colors.white, borderColor: colors.border }}
            aria-label="View product"
          >
            <GitCompare size={15} style={{ color: colors.textMuted }} />
          </Link>
        </div>
        {product.freeProduct && (
          <Link to={`/product/${product.freeProduct.slug}`} className="absolute bottom-3 left-3 z-10" onClick={e => e.stopPropagation()}>
            <span className="flex items-center gap-1 px-2 py-1 rounded-full text-[9px] font-bold uppercase" style={{ backgroundColor: colors.success, color: colors.white }}>
              <Gift size={12} /> Free gift
            </span>
          </Link>
        )}
      </div>
      <div className="flex flex-col flex-1 px-3 pb-3 md:px-4 md:pb-4 text-center">
        {brand && (
          <span className="text-[10px] uppercase tracking-[0.14em] mb-1 font-medium" style={{ color: colors.textMuted }}>
            {brand.name}
          </span>
        )}
        <Link to={`/product/${product.slug}`}>
          <h3 className="text-xs md:text-sm font-medium line-clamp-2 mb-2 min-h-[2.25rem] leading-snug" style={{ color: colors.textPrimary }}>
            {product.name}
          </h3>
        </Link>
        <div className="flex items-center justify-center gap-0.5 mb-2">
          {[1, 2, 3, 4, 5].map(star => (
            <Star
              key={star}
              size={11}
              fill={star <= Math.round(product.rating) ? colors.accent : "none"}
              color={star <= Math.round(product.rating) ? colors.accent : colors.gray300}
            />
          ))}
        </div>
        <div className="flex items-baseline justify-center gap-2 mb-3">
          <span className="text-base md:text-lg font-bold" style={{ color: colors.primary }}>
            {fmt(finalPrice)}
          </span>
          {hasDiscount && (
            <span className="text-xs line-through" style={{ color: colors.textMuted }}>
              {fmt(price)}
            </span>
          )}
        </div>
        <button
          type="button"
          className="w-full mt-auto py-2.5 md:py-3 text-[10px] md:text-[11px] font-bold uppercase tracking-[0.12em] rounded-full transition-all hover:opacity-90 disabled:opacity-40"
          style={{ backgroundColor: outOfStock ? colors.gray300 : colors.primary, color: colors.white }}
          disabled={outOfStock || addCartPending}
          onClick={handleAddToCart}
        >
          {cosmeticCartLabel}
        </button>
      </div>
    </div>
  );
};

export default CosmeticProductCard;
