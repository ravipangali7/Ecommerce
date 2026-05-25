import { useIsCosmeticTheme } from "@/hooks/useStorefrontTheme";
import GeneralProductCard from "@/components/shared/productCard/GeneralProductCard";
import CosmeticProductCard from "@/components/shared/productCard/CosmeticProductCard";

export type { FreeProductSummary, ProductCardProduct } from "@/components/shared/productCard/types";

interface ProductCardProps {
  product: import("@/components/shared/productCard/types").ProductCardProduct;
  onAddToCart?: () => void;
}

const ProductCard = (props: ProductCardProps) => {
  const isCosmetic = useIsCosmeticTheme();
  return isCosmetic ? <CosmeticProductCard {...props} /> : <GeneralProductCard {...props} />;
};

export default ProductCard;
