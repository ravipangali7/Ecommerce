import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import AdminCustomerInline from "@/components/shared/AdminCustomerInline";
import ProductSummaryCard from "@/components/shared/ProductSummaryCard";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch } from "@/lib/api";
import type { AdminPreBookingRow } from "./AdminPreBookingsPage";
import { formatPrice, numPrice } from "@/lib/formatPrice";

const STATUS_OPTIONS = ["pending", "confirmed", "cancelled"] as const;

const AdminPreBookingDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [nextStatus, setNextStatus] = useState("");

  const { data: row, isLoading, error } = useQuery({
    queryKey: ["admin", "prebookings", id],
    queryFn: () => apiGet<AdminPreBookingRow>(`/admin/prebookings/${id}/`),
    enabled: !!id,
  });

  const patch = useMutation({
    mutationFn: (status: string) => apiPatch<AdminPreBookingRow>(`/admin/prebookings/${id}/`, { status }),
    onSuccess: data => {
      qc.setQueryData(["admin", "prebookings", id], data);
      qc.invalidateQueries({ queryKey: ["admin", "prebookings"] });
      toast.success("Status updated");
      setNextStatus(data.status);
    },
    onError: (e: Error) => toast.error(e.message || "Update failed"),
  });

  useEffect(() => {
    if (row) setNextStatus(row.status);
  }, [row?.id, row?.status]);

  return (
    <AdminLayout>
      <button
        type="button"
        onClick={() => navigate("/admin/prebookings")}
        className="inline-flex items-center gap-1.5 text-sm font-medium mb-5 hover:underline"
        style={{ color: colors.primary }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to list
      </button>

      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}

      {row && (
        <div className="max-w-2xl space-y-6">
          <div
            className="rounded-2xl p-6 md:p-8 shadow-sm"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider mb-1" style={{ color: colors.textMuted }}>Pre-booking #{row.id}</p>
                <h1 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>{row.productName}</h1>
                <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
                  Requested {new Date(row.createdAt).toLocaleString()}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>

            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Customer</p>
              <AdminCustomerInline
                customerId={row.customerId}
                accountName={row.accountName}
                accountEmail={row.accountEmail}
                accountPhone={row.accountPhone}
              />
            </div>

            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Product</p>
              <ProductSummaryCard
                product={row.product ?? undefined}
                fallbackName={row.productName}
                fallbackSlug={row.productSlug}
              />
            </div>

            <div className="mb-6 text-sm">
              <p className="text-xs font-medium uppercase mb-1" style={{ color: colors.textMuted }}>Quantity</p>
              <p className="font-semibold tabular-nums" style={{ color: colors.textPrimary }}>{row.quantity}</p>
            </div>

            {row.prebookAdvance ? (
              <div
                className="mb-6 rounded-xl p-4 text-sm space-y-1"
                style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
              >
                <p className="text-xs font-bold uppercase" style={{ color: colors.textPrimary }}>Advance</p>
                <p style={{ color: colors.textSecondary }}>
                  Due <strong style={{ color: colors.textPrimary }}>{formatPrice(numPrice(row.advanceDueTotal ?? "0"))}</strong>
                  {" · "}
                  Verified paid <strong style={{ color: colors.textPrimary }}>{formatPrice(numPrice(row.advancePaidTotal ?? "0"))}</strong>
                </p>
                {row.advancePendingVerification && (
                  <p className="text-xs font-medium" style={{ color: colors.warning }}>Customer submitted proof — verify in Partial payments.</p>
                )}
                <Link to="/admin/partial-payments" className="text-xs font-semibold inline-block mt-1" style={{ color: colors.primary }}>
                  Open partial payments queue →
                </Link>
              </div>
            ) : null}

            {row.partialPayments && row.partialPayments.length > 0 ? (
              <div className="mb-8">
                <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Submitted payments</p>
                <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${colors.border}` }}>
                  <table className="w-full text-sm">
                    <thead>
                      <tr style={{ backgroundColor: colors.gray50 }}>
                        {["Ref", "Amount", "Method", "Status", "Proof"].map(h => (
                          <th key={h} className="text-left text-xs font-semibold px-3 py-2" style={{ color: colors.gray700 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {row.partialPayments.map(pp => (
                        <tr key={pp.id} style={{ borderTop: `1px solid ${colors.border}` }}>
                          <td className="px-3 py-2 font-mono text-xs">{pp.paymentNumber}</td>
                          <td className="px-3 py-2">{formatPrice(numPrice(pp.amount))}</td>
                          <td className="px-3 py-2 capitalize">{pp.paymentMethod.replace(/_/g, " ")}</td>
                          <td className="px-3 py-2"><StatusBadge status={pp.paymentStatus} /></td>
                          <td className="px-3 py-2">
                            {pp.screenshotUrl ? (
                              <a href={pp.screenshotUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold" style={{ color: colors.primary }}>View</a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {row.notes ? (
              <div className="mb-8">
                <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Customer notes</p>
                <p className="text-sm rounded-xl p-3 whitespace-pre-wrap" style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                  {row.notes}
                </p>
              </div>
            ) : null}

            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Update status</p>
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <div className="flex-1">
                <AdminSearchableSelect
                  className="h-11 rounded-xl text-sm"
                  value={nextStatus || row.status}
                  onChange={setNextStatus}
                  options={STATUS_OPTIONS.map(s => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))}
                  placeholder="Select status"
                  searchPlaceholder="Search status..."
                />
              </div>
              <button
                type="button"
                disabled={patch.isPending || (nextStatus || row.status) === row.status}
                onClick={() => patch.mutate(nextStatus || row.status)}
                className="h-11 px-6 rounded-xl text-sm font-semibold shrink-0"
                style={{ backgroundColor: colors.primary, color: colors.white }}
              >
                {patch.isPending ? "Saving…" : "Apply status"}
              </button>
            </div>
          </div>

        </div>
      )}
    </AdminLayout>
  );
};

export default AdminPreBookingDetailPage;
