import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminCustomerInline from "@/components/shared/AdminCustomerInline";
import ProductSummaryCard, { type ProductSummary } from "@/components/shared/ProductSummaryCard";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import type { AdminEmiRow } from "./AdminEmiPage";

type EmiDetail = AdminEmiRow & {
  productId: number;
  productSlug: string;
  product: ProductSummary | null;
  productPrice: string;
  downpayment: string;
  interestRate: string;
  totalAmount: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  nid: string;
  remarks: string;
  idProofUrl: string;
};

const AdminEmiDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [remarksDraft, setRemarksDraft] = useState("");

  const { data: row, isLoading, error } = useQuery({
    queryKey: ["admin", "emi", id],
    queryFn: () => apiGet<EmiDetail>(`/admin/emi/${id}/`),
    enabled: !!id,
  });

  const patch = useMutation({
    mutationFn: (body: { status?: string; remarks?: string }) => apiPatch<EmiDetail>(`/admin/emi/${id}/`, body),
    onSuccess: data => {
      qc.setQueryData(["admin", "emi", id], data);
      qc.invalidateQueries({ queryKey: ["admin", "emi"] });
      toast.success("Application updated");
      setRemarksDraft(data.remarks || "");
    },
    onError: (e: Error) => toast.error(e.message || "Update failed"),
  });

  useEffect(() => {
    if (row) setRemarksDraft(row.remarks || "");
  }, [row?.id]);

  const saveRemarks = () => {
    if (!id) return;
    patch.mutate({ remarks: remarksDraft });
  };

  const setStatus = (status: string) => {
    patch.mutate({ status });
  };

  return (
    <AdminLayout>
      <button
        type="button"
        onClick={() => navigate("/admin/emi")}
        className="inline-flex items-center gap-1.5 text-sm font-medium mb-5 hover:underline"
        style={{ color: colors.primary }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to list
      </button>

      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}

      {row && (
        <div className="space-y-6 max-w-4xl">
          <div
            className="rounded-2xl p-6 md:p-8 shadow-sm"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider mb-1" style={{ color: colors.textMuted }}>Application #{row.id}</p>
                <h1 className="text-xl md:text-2xl font-bold" style={{ color: colors.textPrimary }}>{row.productName}</h1>
                <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
                  Submitted {new Date(row.createdAt).toLocaleString()}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>

            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Product</p>
              <ProductSummaryCard
                product={row.product ?? undefined}
                fallbackName={row.productName}
                fallbackSlug={row.productSlug}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 mb-8">
              {[
                { label: "Product price", value: formatPrice(numPrice(row.productPrice)) },
                { label: "Down payment", value: formatPrice(numPrice(row.downpayment)) },
                { label: "Total financed", value: formatPrice(numPrice(row.totalAmount)) },
                { label: "Interest rate", value: `${row.interestRate}%` },
                { label: "Tenure", value: `${row.tenureMonths} months` },
                { label: "Monthly EMI", value: formatPrice(numPrice(row.emiAmount)), highlight: true },
              ].map(cell => (
                <div
                  key={cell.label}
                  className="rounded-xl px-4 py-3"
                  style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
                >
                  <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: colors.textMuted }}>{cell.label}</p>
                  <p className={`text-sm font-semibold tabular-nums ${cell.highlight ? "text-lg" : ""}`} style={{ color: cell.highlight ? colors.primary : colors.textPrimary }}>
                    {cell.value}
                  </p>
                </div>
              ))}
            </div>

            <h2 className="text-sm font-bold uppercase tracking-wide mb-3" style={{ color: colors.textPrimary }}>Applicant (account)</h2>
            <div className="mb-8">
              <AdminCustomerInline
                customerId={row.customerId}
                accountName={row.accountName}
                accountEmail={row.accountEmail}
                accountPhone={row.accountPhone}
              />
            </div>

            <h2 className="text-sm font-bold uppercase tracking-wide mb-3" style={{ color: colors.textPrimary }}>Application details</h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm mb-6" style={{ color: colors.textSecondary }}>
              <p><span className="font-medium" style={{ color: colors.textPrimary }}>Snapshot name:</span> {row.customerName || "—"}</p>
              <p><span className="font-medium" style={{ color: colors.textPrimary }}>Snapshot email:</span> {row.customerEmail || "—"}</p>
              <p><span className="font-medium" style={{ color: colors.textPrimary }}>Phone:</span> {row.customerPhone || "—"}</p>
              <p><span className="font-medium" style={{ color: colors.textPrimary }}>NID / ID:</span> {row.nid || "—"}</p>
              <p className="sm:col-span-2"><span className="font-medium" style={{ color: colors.textPrimary }}>Address:</span> {row.customerAddress || "—"}</p>
            </div>

            {row.idProofUrl ? (
              <div className="mb-8">
                <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>ID proof</h2>
                <a
                  href={row.idProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold underline"
                  style={{ color: colors.primary }}
                >
                  Open uploaded file
                </a>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3 mb-6">
              <button
                type="button"
                disabled={row.status === "approved" || patch.isPending}
                onClick={() => setStatus("approved")}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: colors.success, color: colors.white }}
              >
                <CheckCircle2 className="w-4 h-4" /> Approve
              </button>
              <button
                type="button"
                disabled={row.status === "rejected" || patch.isPending}
                onClick={() => setStatus("rejected")}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: colors.error, color: colors.white }}
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button
                type="button"
                disabled={row.status === "pending" || patch.isPending}
                onClick={() => setStatus("pending")}
                className="h-11 px-5 rounded-xl text-sm font-semibold border"
                style={{ borderColor: colors.border, color: colors.textPrimary }}
              >
                Mark pending
              </button>
            </div>

            <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Internal remarks</h2>
            <textarea
              className="w-full min-h-[100px] rounded-xl px-3 py-2 text-sm mb-3"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={remarksDraft}
              onChange={e => setRemarksDraft(e.target.value)}
              placeholder="Notes visible to admins only…"
            />
            <button
              type="button"
              disabled={patch.isPending || remarksDraft === (row.remarks || "")}
              onClick={saveRemarks}
              className="h-10 px-5 rounded-xl text-sm font-semibold"
              style={{ backgroundColor: colors.secondary, color: colors.white }}
            >
              Save remarks
            </button>
          </div>

          {row.productSlug ? (
            <Link
              to={`/product/${row.productSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium"
              style={{ color: colors.primary }}
            >
              View product on storefront →
            </Link>
          ) : null}
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminEmiDetailPage;
