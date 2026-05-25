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
  categoryId?: number | null;
  brand?: BrandRow | null;
  hasVariations?: boolean;
  freeProduct?: FreeProductSummary | null;
}
