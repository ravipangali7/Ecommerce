import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, ExternalLink } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import ProductSummaryCard, { type ProductSummary } from "@/components/shared/ProductSummaryCard";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type EmiDetail = {
  id: number;
  productId: number;
  productSlug: string;
  productName: string;
  product: ProductSummary | null;
  productPrice: string;
  downpayment: string;
  emiAmount: string;
  tenureMonths: number;
  interestRate: string;
  totalAmount: string;
  status: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  nid: string;
  remarks: string;
  idProofUrl: string;
};

const EMIDetailPage = () => {
  const { id } = useParams();
  const { data: row, isLoading, error } = useQuery({
    queryKey: ["account", "emi", id],
    queryFn: () => apiGet<EmiDetail>(`/account/emi/${id}/`),
    enabled: !!id,
  });

  return (
    <CustomerPortalLayout>
      <Link to="/account/emi" className="text-sm font-medium mb-5 inline-flex items-center gap-1" style={{ color: colors.primary }}>
        ← Back to EMI applications
      </Link>

      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}

      {row && (
        <div className="space-y-6 max-w-3xl">
          <div
            className="rounded-2xl p-6 md:p-8 shadow-sm overflow-hidden relative"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div
              className="absolute top-0 right-0 w-32 h-32 rounded-full -translate-y-1/2 translate-x-1/2 opacity-40 pointer-events-none"
              style={{ background: `radial-gradient(circle, ${colors.primaryLight}, transparent)` }}
            />
            <div className="relative flex flex-wrap items-start justify-between gap-4 mb-6">
              <div className="flex gap-3">
                <div
                  className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: colors.primaryLight }}
                >
                  <CreditCard className="w-6 h-6" style={{ color: colors.primary }} />
                </div>
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider mb-1" style={{ color: colors.textMuted }}>Application #{row.id}</p>
                  <h1 className="text-xl font-bold leading-tight" style={{ color: colors.textPrimary }}>{row.productName}</h1>
                  <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
                    Submitted {new Date(row.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
              <StatusBadge status={row.status} />
            </div>

            <div className="relative mb-8">
              <ProductSummaryCard
                product={row.product ?? undefined}
                fallbackName={row.productName}
                fallbackSlug={row.productSlug}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 mb-8">
              {[
                { label: "Product price", value: formatPrice(numPrice(row.productPrice)) },
                { label: "Down payment", value: formatPrice(numPrice(row.downpayment)) },
                { label: "Total to repay", value: formatPrice(numPrice(row.totalAmount)) },
                { label: "Rate on file", value: `${row.interestRate}%` },
                { label: "Tenure", value: `${row.tenureMonths} months` },
                { label: "Monthly EMI", value: formatPrice(numPrice(row.emiAmount)), accent: true },
              ].map(cell => (
                <div
                  key={cell.label}
                  className="rounded-xl px-4 py-3"
                  style={{
                    backgroundColor: cell.accent ? colors.primaryLight : colors.gray50,
                    border: `1px solid ${colors.border}`,
                  }}
                >
                  <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: colors.textMuted }}>{cell.label}</p>
                  <p className={`text-sm font-bold tabular-nums ${cell.accent ? "text-lg" : ""}`} style={{ color: cell.accent ? colors.primary : colors.textPrimary }}>
                    {cell.value}
                  </p>
                </div>
              ))}
            </div>

            <h2 className="text-sm font-bold uppercase tracking-wide mb-3" style={{ color: colors.textPrimary }}>Your submitted details</h2>
            <div className="rounded-xl p-4 space-y-2 text-sm mb-6" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
              <p style={{ color: colors.textSecondary }}><span className="font-semibold" style={{ color: colors.textPrimary }}>Name:</span> {row.customerName || "—"}</p>
              <p style={{ color: colors.textSecondary }}><span className="font-semibold" style={{ color: colors.textPrimary }}>Email:</span> {row.customerEmail || "—"}</p>
              <p style={{ color: colors.textSecondary }}><span className="font-semibold" style={{ color: colors.textPrimary }}>Phone:</span> {row.customerPhone || "—"}</p>
              <p style={{ color: colors.textSecondary }}><span className="font-semibold" style={{ color: colors.textPrimary }}>NID / ID:</span> {row.nid || "—"}</p>
              <p style={{ color: colors.textSecondary }}><span className="font-semibold" style={{ color: colors.textPrimary }}>Address:</span> {row.customerAddress || "—"}</p>
            </div>

            {row.remarks ? (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Message from our team</h2>
                <p className="text-sm rounded-xl p-3 whitespace-pre-wrap" style={{ backgroundColor: colors.accentLight, border: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                  {row.remarks}
                </p>
              </div>
            ) : null}

            {row.idProofUrl ? (
              <a
                href={row.idProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold mb-4"
                style={{ color: colors.primary }}
              >
                View uploaded ID proof <ExternalLink className="w-4 h-4" />
              </a>
            ) : null}

            {row.productSlug ? (
              <Link
                to={`/product/${row.productSlug}`}
                className="inline-flex items-center gap-2 text-sm font-semibold"
                style={{ color: colors.primary }}
              >
                View product <ExternalLink className="w-4 h-4" />
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default EMIDetailPage;
