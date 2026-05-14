import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import ProductCard, { type ProductCardProduct } from "@/components/shared/ProductCard";
import colors from "@/constants/colors";
import { apiDelete, apiGet } from "@/lib/api";
import { isCustomerSession } from "@/lib/auth";

const WishlistPage = () => {
  const qc = useQueryClient();
  const customer = isCustomerSession();
  const { data: items = [], isLoading, error } = useQuery({
    queryKey: ["account", "wishlist"],
    queryFn: () => apiGet<ProductCardProduct[]>("/account/wishlist/"),
    enabled: customer,
  });

  const remove = useMutation({
    mutationFn: (productId: number) => apiDelete(`/account/wishlist/${productId}/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["account", "wishlist"] });
      qc.invalidateQueries({ queryKey: ["wishlist", "count"] });
    },
  });

  return (
    <CustomerPortalLayout>
      <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
        My Wishlist
      </h2>
      {!customer && (
        <p className="text-sm mb-4 rounded-lg px-4 py-3" style={{ backgroundColor: colors.primaryLight, color: colors.textSecondary }}>
          Wishlist is available for customer accounts. Use a customer login to save favorites.
        </p>
      )}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {customer && (
        <>
          {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
          {!isLoading && items.length === 0 && (
            <div className="text-center py-12 rounded-xl" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <Heart size={48} className="mx-auto mb-3" style={{ color: colors.gray300 }} />
              <p className="text-base font-medium mb-1" style={{ color: colors.textPrimary }}>
                Save items you love
              </p>
              <p className="text-sm mb-4" style={{ color: colors.textSecondary }}>
                Start adding items to your wishlist
              </p>
              <Link to="/" className="inline-flex px-6 py-2.5 rounded-lg text-sm font-medium" style={{ backgroundColor: colors.primary, color: colors.white }}>
                Shop Now
              </Link>
            </div>
          )}
          {!isLoading && items.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {items.map(p => (
                <div key={p.id} className="relative">
                  <ProductCard product={p} />
                  <button
                    type="button"
                    className="absolute top-2 right-12 z-10 text-xs px-2 py-1 rounded-lg font-medium"
                    style={{ backgroundColor: colors.error, color: colors.white }}
                    onClick={() => remove.mutate(p.id)}
                    disabled={remove.isPending}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </CustomerPortalLayout>
  );
};

export default WishlistPage;
