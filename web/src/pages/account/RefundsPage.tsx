import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type RefundRow = {
  id: number;
  orderId: number;
  orderNumber: string;
  refundAmount: string;
  status: string;
  customerReason: string;
  createdAt: string;
};

const RefundsPage = () => {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["account", "refunds"],
    queryFn: () => apiGet<RefundRow[]>("/account/refunds/"),
  });

  return (
    <CustomerPortalLayout>
      <h2 className="font-semibold mb-2" style={{ color: colors.textPrimary }}>
        Refund requests
      </h2>
      <p className="text-sm mb-4 max-w-xl" style={{ color: colors.textSecondary }}>
        Track requests you submitted from an order’s detail page. Open the order to see full history or submit another request when funds are still available.
      </p>

      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
      {!isLoading && !error && rows.length === 0 ? (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm mb-3" style={{ color: colors.textMuted }}>You have not submitted any refund requests yet.</p>
          <Link
            to="/account/orders"
            className="text-sm font-semibold inline-flex items-center gap-1"
            style={{ color: colors.primary }}
          >
            Go to orders
            <ChevronRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
      ) : null}
      <div className="space-y-2">
        {rows.map(r => (
          <div key={r.id} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
              {r.orderNumber} — {formatPrice(numPrice(r.refundAmount))}
            </p>
            <p className="text-xs capitalize" style={{ color: colors.textMuted }}>
              {r.status} · {new Date(r.createdAt).toLocaleString()}
            </p>
            {r.customerReason ? <p className="text-xs mt-1" style={{ color: colors.textSecondary }}>{r.customerReason}</p> : null}
            <div className="mt-3">
              <Link
                to={`/account/orders/${r.orderId}`}
                className="text-xs font-semibold inline-flex items-center gap-1"
                style={{ color: colors.primary }}
              >
                View order
                <ChevronRight className="w-3.5 h-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </CustomerPortalLayout>
  );
};

export default RefundsPage;
