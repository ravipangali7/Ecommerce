import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, TrendingDown, ShoppingBag, Users, Package, DollarSign, AlertTriangle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import AdminLayout from "@/components/layout/AdminLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type Dash = {
  stats: {
    totalRevenue: number;
    ordersToday: number;
    newCustomers: number;
    activeProducts: number;
    lowStockProducts: number;
    revenueTrend: number;
    ordersTrend: number;
    customersTrend: number;
  };
  revenueChart: { month: string; revenue: number }[];
  orderStatusChart: { name: string; value: number }[];
};

type OrderRow = {
  id: number;
  orderNumber: string;
  customerName: string;
  total: string;
  orderStatus: string;
};

type ProductRow = {
  id: number;
  name: string;
  image: string;
  views?: number;
  price: string;
  finalPrice?: string;
};

const CHART_COLORS = [colors.primary, colors.accent, colors.success, colors.warning, colors.info, colors.error];

const AdminDashboard = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => apiGet<Dash>("/admin/dashboard/summary/"),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["admin", "orders", "dash"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<OrderRow>>("/admin/orders/", { query: { limit: 50, page: 1 } });
      return unwrapAdminList(raw);
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ["admin", "products", "dash"],
    queryFn: async () => {
      const raw = await apiGet<AdminListResponse<ProductRow>>("/admin/products/", {
        query: { limit: 200, page: 1, sortBy: "views", sortDir: "desc" },
      });
      return unwrapAdminList(raw);
    },
  });

  const stats = data?.stats;
  const revenueChart = data?.revenueChart ?? [];
  const orderStatusChart = useMemo(
    () => (data?.orderStatusChart ?? []).map((e, i) => ({ ...e, color: CHART_COLORS[i % CHART_COLORS.length] })),
    [data?.orderStatusChart],
  );

  const kpis = stats
    ? [
        {
          label: "Total Revenue",
          value: formatPrice(numPrice(stats.totalRevenue)),
          trend: stats.revenueTrend,
          icon: DollarSign,
          color: colors.primary,
          bg: colors.primaryLight,
        },
        {
          label: "Orders Today",
          value: String(stats.ordersToday),
          trend: stats.ordersTrend,
          icon: ShoppingBag,
          color: colors.info,
          bg: colors.infoLight,
        },
        {
          label: "New Customers",
          value: String(stats.newCustomers),
          trend: stats.customersTrend,
          icon: Users,
          color: colors.success,
          bg: colors.successLight,
        },
        {
          label: "Products",
          value: `${stats.activeProducts} active`,
          trend: 0,
          icon: Package,
          color: colors.accent,
          bg: colors.accentLight,
          extra: `${stats.lowStockProducts} low stock`,
        },
      ]
    : [];

  const topProducts = [...products].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 5);

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-6" style={{ color: colors.textPrimary }}>
        Dashboard
      </h1>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      {stats && stats.lowStockProducts > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg mb-4" style={{ backgroundColor: colors.warningLight, border: `1px solid ${colors.warning}` }}>
          <AlertTriangle size={16} style={{ color: colors.warning }} />
          <p className="text-sm" style={{ color: colors.warning }}>
            {stats.lowStockProducts} products are running low on stock
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {kpis.map(k => (
          <div key={k.label} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: k.bg }}>
                <k.icon size={18} style={{ color: k.color }} />
              </div>
              {k.trend !== 0 && (
                <span className="flex items-center gap-0.5 text-xs font-medium" style={{ color: k.trend > 0 ? colors.success : colors.error }}>
                  {k.trend > 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {Math.abs(k.trend)}%
                </span>
              )}
            </div>
            <p className="text-xl font-bold" style={{ color: colors.textPrimary }}>
              {k.value}
            </p>
            <p className="text-xs" style={{ color: colors.textMuted }}>
              {k.label}
            </p>
            {k.extra && (
              <p className="text-[10px] mt-1" style={{ color: colors.warning }}>
                {k.extra}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-2 rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <h3 className="font-semibold text-sm mb-4" style={{ color: colors.textPrimary }}>
            Revenue Trend
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={revenueChart}>
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: colors.textMuted }} />
              <YAxis tick={{ fontSize: 11, fill: colors.textMuted }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => formatPrice(v)} />
              <Line type="monotone" dataKey="revenue" stroke={colors.primary} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <h3 className="font-semibold text-sm mb-4" style={{ color: colors.textPrimary }}>
            Order Status
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={orderStatusChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80}>
                {orderStatusChart.map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
            {orderStatusChart.map(s => (
              <span key={s.name} className="flex items-center gap-1 text-[10px]">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <h3 className="font-semibold text-sm mb-3" style={{ color: colors.textPrimary }}>
            Recent Orders
          </h3>
          <div className="space-y-2">
            {orders.slice(0, 5).map(o => (
              <div key={o.id} className="flex items-center justify-between py-2" style={{ borderBottom: `1px solid ${colors.border}` }}>
                <div>
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                    {o.orderNumber}
                  </p>
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    {o.customerName}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                    {formatPrice(numPrice(o.total))}
                  </p>
                  <StatusBadge status={o.orderStatus} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <h3 className="font-semibold text-sm mb-3" style={{ color: colors.textPrimary }}>
            Top Products (views)
          </h3>
          <div className="space-y-2">
            {topProducts.map((p, i) => (
              <div key={p.id} className="flex items-center gap-3 py-2" style={{ borderBottom: `1px solid ${colors.border}` }}>
                <span className="text-xs font-bold w-5" style={{ color: colors.textMuted }}>
                  #{i + 1}
                </span>
                <img src={p.image || "/placeholder.svg"} alt={p.name} className="w-10 h-10 rounded-lg object-cover" loading="lazy" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: colors.textPrimary }}>
                    {p.name}
                  </p>
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    {p.views ?? 0} views
                  </p>
                </div>
                <p className="text-sm font-medium" style={{ color: colors.primary }}>
                  {formatPrice(numPrice(p.finalPrice ?? p.price))}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminDashboard;
