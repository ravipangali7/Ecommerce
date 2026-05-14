import { Link } from "react-router-dom";
import colors from "@/constants/colors";
import { formatPrice, numPrice } from "@/lib/formatPrice";

/** Matches server `product_summary_card_dict` / storefront list payload subset. */
export type ProductSummary = {
  id: number;
  name: string;
  slug: string;
  sku: string;
  image: string;
  price: string;
  discount: string;
  discountType: "percentage" | "flat";
  finalPrice: string;
  stock: number;
  rating: number;
  reviewCount: number;
  emiEligible: boolean;
  hasVariations: boolean;
  prebookAdvance: boolean;
};

type Props = {
  product: ProductSummary | null | undefined;
  /** When API has no embedded `product` yet */
  fallbackName?: string;
  fallbackSlug?: string;
  className?: string;
};

const ProductSummaryCard = ({ product, fallbackName, fallbackSlug, className = "" }: Props) => {
  if (product) {
    const price = numPrice(product.price);
    const discount = numPrice(product.discount);
    const finalPrice = numPrice(product.finalPrice);
    const hasDiscount = discount > 0 || (finalPrice !== price && price > 0);
    const discountLabel =
      product.discountType === "percentage" ? `${discount}% off` : `${formatPrice(discount)} off`;

    return (
      <div
        className={`flex gap-4 rounded-xl p-4 ${className}`}
        style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
      >
        <Link to={`/product/${product.slug}`} className="shrink-0">
          <img
            src={product.image || "/placeholder.svg"}
            alt=""
            className="w-20 h-20 rounded-lg object-cover"
            loading="lazy"
          />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/product/${product.slug}`} className="text-base font-semibold hover:underline block truncate" style={{ color: colors.textPrimary }}>
            {product.name}
          </Link>
          <p className="text-xs mt-0.5 font-mono truncate" style={{ color: colors.textMuted }}>
            SKU {product.sku}
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-2">
            <span className="text-sm font-bold tabular-nums" style={{ color: colors.primary }}>
              {formatPrice(finalPrice)}
            </span>
            {hasDiscount ? (
              <span className="text-xs line-through tabular-nums" style={{ color: colors.textMuted }}>
                {formatPrice(price)}
              </span>
            ) : null}
            {hasDiscount ? (
              <span className="text-xs font-medium" style={{ color: colors.error }}>
                {discountLabel}
              </span>
            ) : null}
          </div>
          <p className="text-xs mt-1.5" style={{ color: colors.textSecondary }}>
            Stock {product.stock}
            {product.rating > 0 ? ` · ${product.rating}★ (${product.reviewCount})` : ""}
          </p>
        </div>
      </div>
    );
  }

  if (fallbackName && fallbackSlug) {
    return (
      <div
        className={`rounded-xl p-4 ${className}`}
        style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
      >
        <Link to={`/product/${fallbackSlug}`} className="text-base font-semibold hover:underline" style={{ color: colors.textPrimary }}>
          {fallbackName}
        </Link>
      </div>
    );
  }

  return null;
};

export default ProductSummaryCard;
