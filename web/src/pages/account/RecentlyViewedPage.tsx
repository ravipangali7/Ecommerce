import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import ProductCard from "@/components/shared/ProductCard";
import colors from "@/constants/colors";
import { getRecentlyViewedProducts } from "@/lib/recentlyViewed";

const RecentlyViewedPage = () => {
  const items = useMemo(() => getRecentlyViewedProducts(), []);

  return (
    <CustomerPortalLayout>
      <div className="rounded-xl p-4 md:p-6 mb-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <div className="flex items-center gap-2 mb-1">
          <Eye size={18} style={{ color: colors.primary }} />
          <h1 className="text-lg md:text-xl font-bold" style={{ color: colors.textPrimary }}>
            Recently Viewed
          </h1>
        </div>
        <p className="text-sm" style={{ color: colors.textSecondary }}>
          Products you visited recently.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl p-6 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm mb-3" style={{ color: colors.textMuted }}>
            No recently viewed products yet.
          </p>
          <Link to="/" className="text-sm font-semibold" style={{ color: colors.primary }}>
            Start browsing products
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5">
          {items.map(product => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default RecentlyViewedPage;
