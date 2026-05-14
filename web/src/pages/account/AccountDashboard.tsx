import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag, Heart, Star, Users, CalendarClock, CreditCard, RotateCcw, Eye } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { getRecentlyViewedProducts } from "@/lib/recentlyViewed";
import { registerWebPushToken } from "@/lib/firebaseMessaging";

type Summary = {
  ordersCount: number;
  wishlistCount: number;
  points: number;
  prebookingsCount: number;
  emiCount: number;
  pendingRefunds: number;
  referralsCount: number;
};

type OrderRow = {
  id: number;
  orderNumber: string;
  total: string;
  orderStatus: string;
  placedAt: string;
};

const AccountDashboard = () => {
  useEffect(() => {
    void registerWebPushToken();
  }, []);

  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<{ firstName: string; lastName: string; email: string }>("/auth/me/"),
  });

  const { data: summary } = useQuery({
    queryKey: ["account", "summary"],
    queryFn: () => apiGet<Summary>("/account/summary/"),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["account", "orders"],
    queryFn: () => apiGet<OrderRow[]>("/account/orders/"),
  });

  const name = [me?.firstName, me?.lastName].filter(Boolean).join(" ") || me?.email || "Member";
  const recentlyViewedCount = getRecentlyViewedProducts().length;
  const stats = [
    { icon: ShoppingBag, label: "Total Orders", value: String(summary?.ordersCount ?? 0), color: colors.primary },
    { icon: Heart, label: "Wishlist", value: String(summary?.wishlistCount ?? 0), color: colors.error },
    { icon: Star, label: "Points", value: String(summary?.points ?? 0), color: colors.accent },
    { icon: Users, label: "Referrals", value: String(summary?.referralsCount ?? 0), color: colors.info },
  ];
  const extraStats = [
    { icon: Eye, label: "Recently viewed", value: String(recentlyViewedCount), color: colors.textSecondary, to: "/account/recently-viewed" as const },
    { icon: CalendarClock, label: "Pre-bookings", value: String(summary?.prebookingsCount ?? 0), color: colors.textSecondary, to: "/account/prebookings" as const },
    { icon: CreditCard, label: "EMI applications", value: String(summary?.emiCount ?? 0), color: colors.textSecondary, to: "/account/emi" as const },
    { icon: RotateCcw, label: "Pending refunds", value: String(summary?.pendingRefunds ?? 0), color: colors.textSecondary, to: "/account/refunds" as const },
  ];

  return (
    <CustomerPortalLayout>
      <div className="rounded-xl p-4 md:p-6 mb-6" style={{ background: `linear-gradient(135deg, ${colors.primaryLight}, ${colors.white})` }}>
        <h1 className="text-lg md:text-xl font-bold" style={{ color: colors.textPrimary }}>
          Hello, {name} 👋
        </h1>
        <p className="text-sm" style={{ color: colors.textSecondary }}>
          Your account overview
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        {stats.map(s => (
          <div key={s.label} className="rounded-xl p-4 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <s.icon size={20} className="mx-auto mb-2" style={{ color: s.color }} />
            <p className="text-xl font-bold" style={{ color: colors.textPrimary }}>
              {s.value}
            </p>
            <p className="text-xs" style={{ color: colors.textMuted }}>
              {s.label}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {extraStats.map(s => (
          <Link
            key={s.label}
            to={s.to}
            className="rounded-xl p-4 flex items-center gap-3 transition-opacity hover:opacity-90"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <s.icon size={22} style={{ color: s.color }} />
            <div>
              <p className="text-lg font-bold leading-tight" style={{ color: colors.textPrimary }}>
                {s.value}
              </p>
              <p className="text-xs" style={{ color: colors.textMuted }}>
                {s.label}
              </p>
            </div>
          </Link>
        ))}
      </div>

      <div className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-sm" style={{ color: colors.textPrimary }}>
            Recent Orders
          </h2>
          <Link to="/account/orders" className="text-xs font-medium" style={{ color: colors.primary }}>
            View All
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="text-sm" style={{ color: colors.textMuted }}>
            No orders yet.
          </p>
        ) : (
          <div className="space-y-3">
            {orders.slice(0, 3).map(order => (
              <div key={order.id} className="flex items-center justify-between p-3 rounded-lg" style={{ backgroundColor: colors.gray50 }}>
                <div>
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                    {order.orderNumber}
                  </p>
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    {new Date(order.placedAt).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold" style={{ color: colors.textPrimary }}>
                    {formatPrice(numPrice(order.total))}
                  </p>
                  <StatusBadge status={order.orderStatus} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </CustomerPortalLayout>
  );
};

export default AccountDashboard;
