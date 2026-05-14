import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type OrderItem = { image: string; name: string };
type Order = {
  id: number;
  orderNumber: string;
  orderStatus: string;
  orderType?: "delivery" | "pickup";
  total: string;
  placedAt: string;
  paidAmount?: string;
  pickupLocationName?: string;
  pickupDateTime?: string;
  items: OrderItem[];
  ncmLastDeliveryStatus?: string;
};

const OrdersPage = () => {
  const [filter, setFilter] = useState("All");
  const { data: orders = [], isLoading, error } = useQuery({
    queryKey: ["account", "orders"],
    queryFn: () => apiGet<Order[]>("/account/orders/"),
  });

  const statuses = useMemo(() => ["All", ...new Set(orders.map(o => o.orderStatus))], [orders]);
  const filtered = filter === "All" ? orders : orders.filter(o => o.orderStatus === filter);

  return (
    <CustomerPortalLayout>
      <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
        My Orders
      </h2>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}

      <div className="flex gap-2 overflow-x-auto scrollbar-hidden mb-4">
        {statuses.map(s => (
          <button
            key={s}
            type="button"
            className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium"
            style={{
              backgroundColor: filter === s ? colors.primary : colors.white,
              color: filter === s ? colors.white : colors.textSecondary,
              border: `1px solid ${filter === s ? colors.primary : colors.border}`,
            }}
            onClick={() => setFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map(order => (
          <div key={order.id} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <div className="flex items-center justify-between mb-2 gap-2">
              <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
                {order.orderNumber}
              </p>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <StatusBadge status={order.orderStatus} />
              </div>
            </div>
            <div className="flex gap-2 mb-3 overflow-x-auto">
              {order.items.map((item, i) => (
                <img key={i} src={item.image || "/placeholder.svg"} alt={item.name} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" loading="lazy" />
              ))}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold" style={{ color: colors.textPrimary }}>
                  {formatPrice(numPrice(order.total))}
                </p>
                <p className="text-xs" style={{ color: colors.textMuted }}>
                  {new Date(order.placedAt).toLocaleString()}
                </p>
                {order.orderType === "pickup" ? (
                  <p className="text-xs mt-1" style={{ color: colors.textSecondary }}>
                    Pickup: {order.pickupLocationName || "Store"} {order.pickupDateTime ? `· ${new Date(order.pickupDateTime).toLocaleString()}` : ""}
                  </p>
                ) : null}
                {order.ncmLastDeliveryStatus ? (
                  <p className="text-xs mt-1 line-clamp-2" style={{ color: colors.textSecondary }}>
                    Courier: {order.ncmLastDeliveryStatus}
                  </p>
                ) : null}
              </div>
              <Link
                to={`/account/orders/${order.id}`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium"
                style={{ backgroundColor: colors.primary, color: colors.white }}
              >
                View Details
              </Link>
            </div>
          </div>
        ))}
      </div>
    </CustomerPortalLayout>
  );
};

export default OrdersPage;
