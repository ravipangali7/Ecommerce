import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Home, ShoppingBag, Zap, Heart, User } from "lucide-react";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { isCustomerSession } from "@/lib/auth";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";
import { useIsCosmeticTheme } from "@/hooks/useStorefrontTheme";

const baseTabs = [
  { to: "/", icon: Home, label: "Home", featureKey: "" },
  { to: "/cart", icon: ShoppingBag, label: "Cart", featureKey: "" },
  { to: "/flash-deals", icon: Zap, label: "Deals", featureKey: "flashdeal" },
  { to: "/account/wishlist", icon: Heart, label: "Wishlist", featureKey: "" },
  { to: "/account", icon: User, label: "Account", featureKey: "" },
];

const MobileBottomNav = () => {
  const isCosmetic = useIsCosmeticTheme();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const { data: cartCountData } = useQuery({
    queryKey: ["cart", "count"],
    queryFn: () => apiGet<{ count: number }>("/cart/count/"),
    staleTime: 30_000,
    retry: false,
  });
  const { data: wishCountData } = useQuery({
    queryKey: ["wishlist", "count"],
    queryFn: () => apiGet<{ count: number }>("/account/wishlist/count/"),
    enabled: isCustomerSession(),
    staleTime: 30_000,
    retry: false,
  });
  const cartCount = cartCountData?.count ?? 0;
  const wishCount = isCustomerSession() ? (wishCountData?.count ?? 0) : 0;
  const { map: featureMap } = useFeatureSettings();
  const tabs = useMemo(
    () =>
      baseTabs
        .filter(tab => !tab.featureKey || featureIsActive(featureMap, tab.featureKey))
        .map(tab => ({
          ...tab,
          label: tab.featureKey ? featureLabel(featureMap, tab.featureKey, tab.label) : tab.label,
        })),
    [featureMap],
  );
  const dealsTabIndex = tabs.findIndex(t => t.to === "/flash-deals");

  if (isAdmin) return null;

  return (
    <nav
      className={`md:hidden fixed bottom-0 left-0 right-0 z-50 pb-safe shadow-premium ${isCosmetic ? "rounded-t-2xl" : ""}`}
      style={{ backgroundColor: colors.mobileBottomBar, borderTop: `1px solid ${colors.border}` }}
    >
      <div className="flex h-16">
        {tabs.map((tab, idx) => {
          const isActive = tab.to === "/" ? location.pathname === "/" : location.pathname.startsWith(tab.to);
          const isCenter = dealsTabIndex >= 0 && idx === dealsTabIndex;
          const showCartBadge = tab.to === "/cart" && cartCount > 0;
          const showWishBadge = tab.to === "/account/wishlist" && wishCount > 0;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className="flex-1 flex flex-col items-center justify-center gap-1 relative min-h-[48px] transition-colors"
              aria-label={tab.label}
            >
              {isCenter ? (
                <div
                  className={`absolute -top-5 w-12 h-12 flex items-center justify-center shadow-premium-lg transition-transform duration-200 hover:scale-110 ${isCosmetic ? "rounded-full" : "rounded-2xl"}`}
                  style={{ backgroundColor: colors.primary }}
                >
                  <tab.icon size={22} color={colors.white} strokeWidth={1.5} />
                </div>
              ) : (
                <div className="relative">
                  <tab.icon size={22} color={isActive ? colors.mobileNavActive : colors.mobileNavInactive} strokeWidth={1.5} />
                  {showCartBadge && (
                    <span
                      className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center"
                      style={{ backgroundColor: colors.primary, color: colors.white }}
                    >
                      {cartCount > 9 ? "9+" : cartCount}
                    </span>
                  )}
                  {showWishBadge && (
                    <span
                      className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center"
                      style={{ backgroundColor: colors.primary, color: colors.white }}
                    >
                      {wishCount > 9 ? "9+" : wishCount}
                    </span>
                  )}
                </div>
              )}
              <span
                className="text-[10px] font-medium"
                style={{ color: isCenter ? colors.primary : isActive ? colors.mobileNavActive : colors.mobileNavInactive }}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
