import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import ProductSummaryCard, { type ProductSummary } from "@/components/shared/ProductSummaryCard";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch, apiPostForm } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type PartialPay = {
  id: number;
  paymentNumber: string;
  amount: string;
  paymentMethod: string;
  paymentStatus: string;
  screenshotUrl: string;
  createdAt: string;
};

type PbDetail = {
  id: number;
  productId: number;
  productSlug: string;
  productName: string;
  product: ProductSummary | null;
  quantity: number;
  status: string;
  notes: string;
  createdAt: string;
  prebookAdvance: boolean;
  prebookAdvanceAmount: string;
  advanceDueTotal: string;
  advancePaidTotal: string;
  advancePendingVerification: boolean;
  advanceSatisfied: boolean;
  partialPayments: PartialPay[];
};

type PayQrSettings = {
  esewaQr?: string;
  khaltiQr?: string;
  bankQr?: string;
  qrPaymentImage?: string;
};

const PreBookingDetailPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: row, isLoading, error } = useQuery({
    queryKey: ["account", "prebookings", id],
    queryFn: () => apiGet<PbDetail>(`/account/prebookings/${id}/`),
    enabled: !!id,
  });

  const { data: paySettings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<PayQrSettings>("/settings/public/"),
    staleTime: 120_000,
  });

  const [walletTab, setWalletTab] = useState<"esewa" | "khalti" | "bank">("esewa");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const cancel = useMutation({
    mutationFn: () => apiPatch<PbDetail>(`/account/prebookings/${id}/`, { status: "cancelled" }),
    onSuccess: data => {
      qc.setQueryData(["account", "prebookings", id], data);
      qc.invalidateQueries({ queryKey: ["account", "prebookings"] });
      toast.success("Pre-booking cancelled");
    },
    onError: (e: Error) => toast.error(e.message || "Could not cancel"),
  });

  const submitAdvance = useMutation({
    mutationFn: () => {
      if (!proofFile) throw new Error("Please upload a payment screenshot.");
      const fd = new FormData();
      fd.append("paymentMethod", walletTab);
      fd.append("paymentProof", proofFile);
      return apiPostForm<PbDetail>(`/account/prebookings/${id}/advance-payment/`, fd);
    },
    onSuccess: data => {
      qc.setQueryData(["account", "prebookings", id], data);
      qc.invalidateQueries({ queryKey: ["account", "prebookings"] });
      setProofFile(null);
      toast.success("Payment proof submitted. We will verify shortly.");
    },
    onError: (e: Error) => toast.error(e.message || "Submit failed"),
  });

  const showPay =
    row &&
    row.status === "pending" &&
    row.prebookAdvance &&
    !row.advanceSatisfied &&
    !row.advancePendingVerification;

  return (
    <CustomerPortalLayout>
      <Link to="/account/prebookings" className="text-sm font-medium mb-5 inline-block" style={{ color: colors.primary }}>
        ← Back to pre-bookings
      </Link>

      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}

      {row && (
        <div className="max-w-2xl space-y-6">
          <div
            className="rounded-2xl p-6 md:p-8 shadow-sm"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div className="flex gap-3">
                <div
                  className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: colors.accentLight }}
                >
                  <CalendarClock className="w-6 h-6" style={{ color: colors.accent }} />
                </div>
                <div>
                  <p className="text-xs font-mono uppercase tracking-wider mb-1" style={{ color: colors.textMuted }}>Pre-booking #{row.id}</p>
                  <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>{row.productName}</h1>
                  <p className="text-sm mt-1" style={{ color: colors.textMuted }}>
                    Requested {new Date(row.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
              <StatusBadge status={row.status} />
            </div>

            {row.prebookAdvance && (
              <div
                className="rounded-xl p-4 mb-6 text-sm space-y-2"
                style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}
              >
                <p className="font-semibold" style={{ color: colors.textPrimary }}>Advance payment</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ color: colors.textSecondary }}>
                  <span>Due: <strong style={{ color: colors.textPrimary }}>{formatPrice(numPrice(row.advanceDueTotal))}</strong></span>
                  <span>Paid (verified): <strong style={{ color: colors.textPrimary }}>{formatPrice(numPrice(row.advancePaidTotal))}</strong></span>
                </div>
                {row.advancePendingVerification && (
                  <p className="text-xs font-medium" style={{ color: colors.warning }}>
                    A payment proof is awaiting staff verification.
                  </p>
                )}
                {row.advanceSatisfied && (
                  <p className="text-xs font-medium" style={{ color: colors.success }}>
                    Advance requirement is satisfied.
                  </p>
                )}
              </div>
            )}

            <div className="mb-6">
              <p className="text-xs font-medium uppercase mb-2" style={{ color: colors.textMuted }}>Product</p>
              <ProductSummaryCard
                product={row.product ?? undefined}
                fallbackName={row.productName}
                fallbackSlug={row.productSlug}
              />
            </div>

            <div className="rounded-xl p-4 mb-6 max-w-xs" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
              <p className="text-xs font-medium uppercase mb-1" style={{ color: colors.textMuted }}>Quantity</p>
              <p className="text-lg font-bold tabular-nums" style={{ color: colors.textPrimary }}>{row.quantity}</p>
            </div>

            {row.notes ? (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Your notes</h2>
                <p className="text-sm rounded-xl p-3 whitespace-pre-wrap" style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                  {row.notes}
                </p>
              </div>
            ) : null}

            {row.partialPayments?.length ? (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: colors.textPrimary }}>Your payments</h2>
                <ul className="space-y-2 text-sm">
                  {row.partialPayments.map(p => (
                    <li
                      key={p.id}
                      className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                      style={{ border: `1px solid ${colors.border}` }}
                    >
                      <div>
                        <span className="font-mono text-xs">{p.paymentNumber}</span>
                        <span className="mx-2" style={{ color: colors.textMuted }}>·</span>
                        <span>{formatPrice(numPrice(p.amount))}</span>
                        <span className="mx-2 capitalize text-xs" style={{ color: colors.textMuted }}>{p.paymentMethod.replace(/_/g, " ")}</span>
                        <StatusBadge status={p.paymentStatus} />
                      </div>
                      {p.screenshotUrl ? (
                        <a href={p.screenshotUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold" style={{ color: colors.primary }}>
                          View proof
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {showPay && (
              <div
                className="rounded-xl p-4 md:p-5 mb-6 space-y-4"
                style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
              >
                <h2 className="text-sm font-bold" style={{ color: colors.textPrimary }}>Pay advance</h2>
                <p className="text-xs" style={{ color: colors.textSecondary }}>
                  Select how you paid, scan the QR, transfer <strong>{formatPrice(numPrice(row.advanceDueTotal))}</strong>, then upload a clear screenshot.
                </p>
                <div className="flex gap-2 flex-wrap">
                  {(
                    [
                      { id: "esewa" as const, label: "eSewa" },
                      { id: "khalti" as const, label: "Khalti" },
                      { id: "bank" as const, label: "Bank" },
                    ] as const
                  ).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className="h-9 px-3 rounded-lg text-xs font-semibold"
                      style={{
                        border: `1px solid ${walletTab === tab.id ? colors.primary : colors.border}`,
                        backgroundColor: walletTab === tab.id ? colors.primaryLight : colors.white,
                        color: walletTab === tab.id ? colors.primary : colors.textSecondary,
                      }}
                      onClick={() => setWalletTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div
                  className="rounded-xl p-3 flex items-center justify-center min-h-[140px]"
                  style={{ backgroundColor: colors.white, border: `1px solid ${colors.border}` }}
                >
                  {(walletTab === "esewa" && (paySettings?.esewaQr || paySettings?.qrPaymentImage)) ||
                  (walletTab === "khalti" && paySettings?.khaltiQr) ||
                  (walletTab === "bank" && paySettings?.bankQr) ? (
                    <img
                      src={
                        (walletTab === "esewa" && (paySettings?.esewaQr || paySettings?.qrPaymentImage)) ||
                        (walletTab === "khalti" && paySettings?.khaltiQr) ||
                        (walletTab === "bank" && paySettings?.bankQr) ||
                        ""
                      }
                      alt="QR"
                      className="max-h-48 object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <p className="text-xs text-center px-2" style={{ color: colors.textMuted }}>
                      No QR configured for this method. Contact the store or try another tab.
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1" style={{ color: colors.textPrimary }}>
                    Payment screenshot
                  </label>
                  <input type="file" accept="image/*" className="text-xs w-full" onChange={e => setProofFile(e.target.files?.[0] ?? null)} />
                </div>
                <button
                  type="button"
                  className="h-11 px-6 rounded-xl text-sm font-semibold text-white"
                  style={{ backgroundColor: colors.primary }}
                  disabled={submitAdvance.isPending || !proofFile}
                  onClick={() => submitAdvance.mutate()}
                >
                  {submitAdvance.isPending ? "Submitting…" : "Submit payment proof"}
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-3 items-center">
              {row.status === "pending" && (
                <button
                  type="button"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate()}
                  className="h-11 px-5 rounded-xl text-sm font-semibold"
                  style={{ backgroundColor: colors.error, color: colors.white }}
                >
                  {cancel.isPending ? "Cancelling…" : "Cancel request"}
                </button>
              )}
              {row.productSlug ? (
                <Link
                  to={`/product/${row.productSlug}`}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-semibold border"
                  style={{ borderColor: colors.border, color: colors.textPrimary }}
                >
                  View product <ExternalLink className="w-4 h-4" />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default PreBookingDetailPage;
