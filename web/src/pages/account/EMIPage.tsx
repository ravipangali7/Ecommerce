import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, CreditCard } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type EmiRow = {
  id: number;
  productName: string;
  productSlug: string;
  tenureMonths: number;
  emiAmount: string;
  status: string;
  createdAt: string;
};

const EMIPage = () => {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ["account", "emi"],
    queryFn: () => apiGet<EmiRow[]>("/account/emi/"),
  });

  return (
    <CustomerPortalLayout>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.textPrimary }}>EMI applications</h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: colors.textMuted }}>
            Track financing requests. For accurate pricing and variants, apply from the product page when possible.
          </p>
        </div>
        <div
          className="hidden sm:flex h-14 w-14 rounded-2xl items-center justify-center shrink-0"
          style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
        >
          <CreditCard className="w-7 h-7" style={{ color: colors.primary }} />
        </div>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-3 mb-4 text-sm" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
          {(error as Error).message}
        </div>
      )}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      {!isLoading && !rows.length && (
        <div className="rounded-2xl p-10 text-center" style={{ backgroundColor: colors.gray50, border: `1px dashed ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>You have no EMI applications yet.</p>
        </div>
      )}

      <div className="space-y-3">
        {rows.map(r => (
          <Link
            key={r.id}
            to={`/account/emi/${r.id}`}
            className="flex items-center justify-between gap-4 rounded-2xl p-4 md:p-5 transition-shadow hover:shadow-md group"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <p className="text-sm font-mono" style={{ color: colors.textMuted }}>#{r.id}</p>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-base font-semibold truncate" style={{ color: colors.textPrimary }}>{r.productName}</p>
              <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                {r.tenureMonths} mo · {formatPrice(numPrice(r.emiAmount))}/mo · {new Date(r.createdAt).toLocaleDateString()}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" style={{ color: colors.primary }} />
          </Link>
        ))}
      </div>
    </CustomerPortalLayout>
  );
};

export default EMIPage;
