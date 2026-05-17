import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, ShoppingBag, Star, Eye, Gift } from "lucide-react";
import { toast } from "sonner";
import colors from "@/constants/colors";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { isAuthenticated, isCustomerSession } from "@/lib/auth";
import { formatPrice, getFinalPrice, numPrice } from "@/lib/formatPrice";

type BrandRow = { id: number; name: string; slug: string; image?: string | null };

export type FreeProductSummary = { id: number; name: string; slug: string; image?: string | null };

export interface ProductCardProduct {
  id: number;
  name: string;
  slug: string;
  price: number | string;
  discount: number | string;
  discountType: "percentage" | "flat";
  finalPrice?: number | string;
  /** When true, catalog discount is ignored; `finalPrice` is list price minus flash pivot only. */
  flashDealActive?: boolean;
  flashDiscountType?: "percentage" | "flat" | string;
  flashDiscountValue?: number | string;
  image: string;
  rating: number;
  reviewCount: number;
  stock: number;
  isFeatured: boolean;
  isLaunch: boolean;
  emiEligible: boolean;
  brandId: number | null;
  /** Present on catalog list/detail payloads for filtering and display. */
  categoryId?: number | null;
  brand?: BrandRow | null;
  /** When true, opens the product page so the shopper can pick a variant before adding to cart. */
  hasVariations?: boolean;
  /** Bundled free gift shown on the card image when configured in admin. */
  freeProduct?: FreeProductSummary | null;
}

interface ProductCardProps {
  product: ProductCardProduct;
  onAddToCart?: () => void;
}

const ProductCard = ({ product, onAddToCart }: ProductCardProps) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const { data: wishlistItems = [] } = useQuery({
    queryKey: ["account", "wishlist"],
    queryFn: () => apiGet<ProductCardProduct[]>("/account/wishlist/"),
    enabled: isCustomerSession(),
    staleTime: 60_000,
  });
  const inWishlist = wishlistItems.some(p => p.id === product.id);

  const invalidateWishlist = () => {
    qc.invalidateQueries({ queryKey: ["wishlist"] });
    qc.invalidateQueries({ queryKey: ["account", "wishlist"] });
  };

  const addWishlist = useMutation({
    mutationFn: () => apiPost("/account/wishlist/add/", { productId: product.id }),
    onSuccess: () => {
      invalidateWishlist();
      toast.success("Saved to wishlist");
    },
    onError: (e: Error) => toast.error(e.message || "Could not add to wishlist"),
  });

  const removeWishlist = useMutation({
    mutationFn: () => apiDelete(`/account/wishlist/${product.id}/`),
    onSuccess: () => {
      invalidateWishlist();
      toast.success("Removed from wishlist");
    },
    onError: (e: Error) => toast.error(e.message || "Could not remove from wishlist"),
  });

  const addCart = useMutation({
    mutationFn: () =>
      apiPost("/cart/add/", {
        productId: product.id,
        quantity: 1,
        variationDetails: "",
        variationsData: {},
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["cart", "count"] });
      toast.success("Added to cart");
    },
    onError: (e: Error) => toast.error(e.message || "Could not add to cart"),
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["brands"],
    queryFn: () => apiGet<BrandRow[]>("/brands/"),
    staleTime: 300_000,
  });

  const price = numPrice(product.price);
  const discount = numPrice(product.discount);
  const finalPrice =
    product.finalPrice !== undefined && product.finalPrice !== ""
      ? numPrice(product.finalPrice)
      : getFinalPrice(product);
  const flashOn = Boolean(product.flashDealActive);
  const hasDiscount =
    flashOn || discount > 0 || (finalPrice !== price && price > 0);
  const outOfStock = product.stock === 0;
  const brand =
    product.brand ?? (product.brandId != null ? brands.find(b => b.id === product.brandId) : undefined);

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
            className="absolute bottom-2 right-2 z-20 w-[30%] max-w-[4.75rem] min-w-[3.25rem] flex flex-col overflow-hidden rounded-xl bg-white shadow-lg transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]"
            style={{ borderWidth: 2, borderStyle: "solid", borderColor: colors.success }}
            title={`Free gift: ${product.freeProduct.name}`}
            aria-label={`View free gift: ${product.freeProduct.name}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="relative flex h-11 sm:h-12 items-center justify-center bg-white px-1 pt-0.5">
              {product.freeProduct.image ? (
                <img
                  src={product.freeProduct.image}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                  loading="lazy"
                />
              ) : (
                <Gift size={22} strokeWidth={1.5} style={{ color: colors.success }} aria-hidden />
              )}
            </div>
            <div
              className="py-0.5 text-center text-[8px] font-bold uppercase leading-tight tracking-wide text-white sm:text-[9px]"
              style={{ background: colors.freeGiftBannerGradient }}
            >
              FREE
            </div>
          </Link>
        )}

        <button
          type="button"
          className="absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm disabled:opacity-50"
          style={{ backgroundColor: "rgba(255,255,255,0.95)" }}
          aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={inWishlist}
          disabled={addWishlist.isPending || removeWishlist.isPending}
          onClick={e => {
            e.preventDefault();
            e.stopPropagation();
            if (!isAuthenticated()) {
              navigate("/login", { state: { from: location } });
              return;
            }
            if (!isCustomerSession()) {
              toast.error("Wishlist is only available for customer accounts.");
              return;
            }
            if (inWishlist) removeWishlist.mutate();
            else addWishlist.mutate();
          }}
        >
          <Heart
            size={16}
            strokeWidth={1.5}
            fill={inWishlist ? colors.error : "none"}
            style={{ color: inWishlist ? colors.error : colors.textMuted }}
          />
        </button>

        <div
          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300"
          style={{ backgroundColor: "rgba(255,255,255,0.5)", backdropFilter: "blur(4px)" }}
        >
          <Link
            to={`/product/${product.slug}`}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium shadow-premium transition-transform duration-200 hover:scale-105"
            style={{ backgroundColor: colors.white, color: colors.textPrimary }}
          >
            <Eye size={14} strokeWidth={1.5} /> Quick View
          </Link>
        </div>
      </div>

      <div className="p-3.5 md:p-4">
        {brand && (
          <div className="flex items-center gap-1.5 mb-1.5">
            {brand.image && <img src={brand.image} alt="" className="w-4 h-4 rounded object-contain" loading="lazy" />}
            <span className="text-[11px] font-medium" style={{ color: colors.textMuted }}>
              {brand.name}
            </span>
          </div>
        )}
        <Link to={`/product/${product.slug}`}>
          <h3 className="text-sm font-medium line-clamp-2 mb-2 transition-colors hover:text-pink-500" style={{ color: colors.textPrimary }}>
            {product.name}
          </h3>
        </Link>

        <div className="flex items-center gap-1 mb-2.5">
          <div className="flex">
            {[1, 2, 3, 4, 5].map(star => (
              <Star
                key={star}
                size={12}
                fill={star <= Math.round(product.rating) ? colors.accent : "none"}
                color={star <= Math.round(product.rating) ? colors.accent : colors.gray300}
              />
            ))}
          </div>
          <span className="text-[11px]" style={{ color: colors.textMuted }}>
            ({product.reviewCount})
          </span>
        </div>

        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-lg font-bold" style={{ color: colors.textPrimary }}>
            {formatPrice(finalPrice)}
          </span>
          {hasDiscount && <span className="text-xs line-through" style={{ color: colors.textMuted }}>{formatPrice(price)}</span>}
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
          disabled={outOfStock || addCart.isPending}
          onClick={() => {
            if (outOfStock) return;
            if (product.hasVariations) {
              navigate(`/product/${product.slug}`);
              return;
            }
            if (onAddToCart) {
              onAddToCart();
              return;
            }
            addCart.mutate();
          }}
        >
          <ShoppingBag size={14} strokeWidth={1.5} />
          {outOfStock ? "Out of Stock" : product.hasVariations ? "Choose options" : addCart.isPending ? "Adding…" : "Add to Cart"}
        </button>
      </div>
    </div>
  );
};

export default ProductCard;
