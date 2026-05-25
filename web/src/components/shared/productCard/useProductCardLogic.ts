import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { isAuthenticated, isCustomerSession } from "@/lib/auth";
import { formatPrice, getFinalPrice, numPrice } from "@/lib/formatPrice";
import type { ProductCardProduct } from "@/components/shared/productCard/types";

type BrandRow = { id: number; name: string; slug: string; image?: string | null };

export function useProductCardLogic(product: ProductCardProduct, onAddToCart?: () => void) {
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
  const hasDiscount = flashOn || discount > 0 || (finalPrice !== price && price > 0);
  const outOfStock = product.stock === 0;
  const brand =
    product.brand ?? (product.brandId != null ? brands.find(b => b.id === product.brandId) : undefined);

  const toggleWishlist = (e: React.MouseEvent) => {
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
  };

  const handleAddToCart = () => {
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
  };

  const cartLabel = outOfStock
    ? "Out of Stock"
    : product.hasVariations
      ? "Choose options"
      : addCart.isPending
        ? "Adding…"
        : "Add to Cart";

  return {
    brand,
    price,
    finalPrice,
    hasDiscount,
    outOfStock,
    inWishlist,
    formatPrice,
    toggleWishlist,
    handleAddToCart,
    cartLabel,
    addCartPending: addCart.isPending,
    wishlistPending: addWishlist.isPending || removeWishlist.isPending,
  };
}
