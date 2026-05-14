import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type PartialPayRow = {
  id: number;
  paymentNumber: string;
  amount: string;
  paymentMethod: string;
  paymentStatus: string;
  screenshotUrl: string;
};

type RefundOnOrder = {
  id: number;
  orderId: number;
  orderNumber: string;
  refundAmount: string;
  status: string;
  customerReason: string;
  createdAt: string;
};

type OrderDetail = {
  id: number;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  orderType?: "delivery" | "pickup";
  total: string;
  subtotal: string;
  shippingFee: string;
  discount: string;
  placedAt: string;
  paidAmount?: string;
  amountDue?: string;
  partialPayments?: PartialPayRow[];
  refundableAvailable?: string;
  refundsOnOrder?: RefundOnOrder[];
  items: Array<{ name: string; quantity: number; price: string; image: string; variantCombination?: string }>;
  shippingName: string;
  shippingPhone: string;
  shippingCity: string;
  shippingAddress: string;
  pickupLocationName?: string;
  pickupDateTime?: string;
  ncmTrackId?: string;
  ncmLastDeliveryStatus?: string;
  ncmStatusUpdatedAt?: string;
  ncmTrackingUrl?: string;
};

const OrderDetailPage = () => {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: order, isLoading, error } = useQuery({
    queryKey: ["account", "orders", id],
    queryFn: () => apiGet<OrderDetail>(`/account/orders/${id}/`),
    enabled: !!id,
  });

  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const dueNum = order ? numPrice(order.amountDue ?? order.total) : 0;
  const maxRefund = order ? numPrice(order.refundableAvailable ?? "0") : 0;

  useEffect(() => {
    if (!order || maxRefund <= 0) {
      setRefundAmount("");
      return;
    }
    setRefundAmount(String(maxRefund));
  }, [order?.id, order?.refundableAvailable, maxRefund]);

  const submitRefund = useMutation({
    mutationFn: () => {
      if (!order) throw new Error("Missing order.");
      const amt = Number(refundAmount);
      if (!Number.isFinite(amt) || amt <= 0) throw new Error("Enter a valid refund amount.");
      if (amt > maxRefund + 1e-9) throw new Error(`Refund cannot exceed ${formatPrice(maxRefund)}.`);
      return apiPost("/account/refunds/create/", {
        orderId: order.id,
        refundAmount: refundAmount.trim(),
        reason: refundReason.trim(),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["account", "orders", id] });
      qc.invalidateQueries({ queryKey: ["account", "orders"] });
      qc.invalidateQueries({ queryKey: ["account", "refunds"] });
      qc.invalidateQueries({ queryKey: ["account", "summary"] });
      toast.success("Refund request submitted.");
      setRefundReason("");
    },
    onError: (e: Error) => toast.error(e.message || "Refund request failed"),
  });

  const legacyPartials = order?.partialPayments ?? [];
  const paidNum = order ? numPrice(order.paidAmount ?? "0") : 0;
  const showLegacyPaymentProgress =
    !!order && (legacyPartials.length > 0 || (paidNum > 0 && dueNum > 0));
  const hasPendingPartial = legacyPartials.some(p => p.paymentStatus === "pending");
  const showRefundBlock = order && maxRefund > 0;

  return (
    <CustomerPortalLayout>
      <Link to="/account/orders" className="text-sm mb-4 inline-block" style={{ color: colors.primary }}>
        ← Back to orders
      </Link>
      {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p style={{ color: colors.error }}>{(error as Error).message}</p>}
      {order && (
        <div className="rounded-xl p-4 md:p-6 space-y-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-bold" style={{ color: colors.textPrimary }}>
              {order.orderNumber}
            </h1>
            <StatusBadge status={order.orderStatus} />
          </div>
          <p className="text-xs capitalize" style={{ color: colors.textMuted }}>
            {new Date(order.placedAt).toLocaleString()} · Payment: {order.paymentStatus.replace(/_/g, " ")}
          </p>
          <div className="text-sm space-y-1" style={{ color: colors.textSecondary }}>
            <p>{order.shippingName} · {order.shippingPhone}</p>
            {order.orderType === "pickup" ? (
              <p>
                Pickup at {order.pickupLocationName || "Store"}
                {order.pickupDateTime ? ` · ${new Date(order.pickupDateTime).toLocaleString()}` : ""}
              </p>
            ) : (
              <p>
                {order.shippingAddress}, {order.shippingCity}
              </p>
            )}
          </div>
          {(order.ncmLastDeliveryStatus || order.ncmTrackId || order.ncmTrackingUrl) ? (
            <div
              className="rounded-lg p-3 text-sm space-y-2"
              style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
            >
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: colors.textPrimary }}>
                Delivery tracking (Nepal Can Move)
              </p>
              {order.ncmLastDeliveryStatus ? (
                <p style={{ color: colors.textSecondary }}>
                  <span className="font-semibold" style={{ color: colors.textPrimary }}>Status:</span> {order.ncmLastDeliveryStatus}
                </p>
              ) : null}
              {order.ncmStatusUpdatedAt ? (
                <p className="text-xs" style={{ color: colors.textMuted }}>Updated {new Date(order.ncmStatusUpdatedAt).toLocaleString()}</p>
              ) : null}
              {order.ncmTrackId ? (
                <p className="text-xs font-mono break-all" style={{ color: colors.textMuted }}>Track ID: {order.ncmTrackId}</p>
              ) : null}
              {order.ncmTrackingUrl ? (
                <a
                  href={order.ncmTrackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-semibold"
                  style={{ color: colors.primary }}
                >
                  Track shipment <ExternalLink className="w-4 h-4" />
                </a>
              ) : null}
            </div>
          ) : null}
          <div className="border-t pt-4 space-y-2" style={{ borderColor: colors.border }}>
            {order.items.map((it, i) => (
              <div key={i} className="flex gap-3">
                <img src={it.image || "/placeholder.svg"} alt="" className="w-14 h-14 rounded-lg object-cover" loading="lazy" />
                <div>
                  <p className="text-sm font-medium" style={{ color: colors.textPrimary }}>
                    {it.name}
                  </p>
                  <p className="text-xs" style={{ color: colors.textMuted }}>
                    ×{it.quantity} {it.variantCombination ? `· ${it.variantCombination}` : ""}
                  </p>
                  <p className="text-sm">{formatPrice(numPrice(it.price) * it.quantity)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="text-sm space-y-1 pt-2" style={{ borderTop: `1px solid ${colors.border}` }}>
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatPrice(numPrice(order.subtotal))}</span>
            </div>
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>{formatPrice(numPrice(order.shippingFee))}</span>
            </div>
            <div className="flex justify-between">
              <span>Discount</span>
              <span>-{formatPrice(numPrice(order.discount))}</span>
            </div>
            <div className="flex justify-between font-bold pt-2">
              <span>Total</span>
              <span style={{ color: colors.primary }}>{formatPrice(numPrice(order.total))}</span>
            </div>
            {showLegacyPaymentProgress && (
              <div className="pt-3 mt-2 space-y-1 text-xs rounded-xl px-3 py-2" style={{ backgroundColor: colors.primaryLight, border: `1px solid ${colors.border}` }}>
                <p className="font-semibold" style={{ color: colors.textPrimary }}>
                  Payment progress (historical)
                </p>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>Paid toward order</span>
                  <span>{formatPrice(paidNum)}</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span style={{ color: colors.textMuted }}>Amount due</span>
                  <span style={{ color: colors.primary }}>{formatPrice(numPrice(order.amountDue ?? order.total))}</span>
                </div>
                {hasPendingPartial && (
                  <p className="text-xs font-medium pt-1" style={{ color: colors.warning }}>
                    A payment proof is awaiting staff verification.
                  </p>
                )}
                {legacyPartials.length > 0 && (
                  <ul className="mt-2 pt-2 space-y-2" style={{ borderTop: `1px solid ${colors.border}` }}>
                    {legacyPartials.map(pp => (
                      <li key={pp.id} className="flex flex-wrap justify-between gap-2 items-center">
                        <span className="font-mono text-[10px]">{pp.paymentNumber}</span>
                        <span className="capitalize">{pp.paymentMethod.replace(/_/g, " ")}</span>
                        <span>{formatPrice(numPrice(pp.amount))}</span>
                        <span className="uppercase" style={{ color: colors.textMuted }}>{pp.paymentStatus}</span>
                        {pp.screenshotUrl ? (
                          <a href={pp.screenshotUrl} target="_blank" rel="noreferrer" className="font-semibold" style={{ color: colors.primary }}>
                            Proof
                          </a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {showRefundBlock && (
              <div
                className="rounded-xl p-4 md:p-5 mt-4 space-y-3"
                style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
              >
                <h2 className="text-sm font-bold" style={{ color: colors.textPrimary }}>
                  Request a refund
                </h2>
                <p className="text-xs" style={{ color: colors.textSecondary }}>
                  You may request up to <strong>{formatPrice(maxRefund)}</strong> based on verified payments, minus any
                  pending or approved refund requests for this order.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block text-xs font-medium space-y-1" style={{ color: colors.textSecondary }}>
                    <span>Amount (NPR)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="w-full h-10 px-3 rounded-lg text-sm"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                      value={refundAmount}
                      onChange={e => setRefundAmount(e.target.value)}
                    />
                  </label>
                  <label className="block text-xs font-medium space-y-1 sm:col-span-2" style={{ color: colors.textSecondary }}>
                    <span>Reason (optional)</span>
                    <input
                      type="text"
                      className="w-full h-10 px-3 rounded-lg text-sm"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                      value={refundReason}
                      onChange={e => setRefundReason(e.target.value)}
                      placeholder="Brief reason for staff"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="h-10 px-4 rounded-lg text-sm font-medium"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                  disabled={submitRefund.isPending}
                  onClick={() => submitRefund.mutate()}
                >
                  {submitRefund.isPending ? "Submitting…" : "Submit refund request"}
                </button>

                {order.refundsOnOrder && order.refundsOnOrder.length > 0 && (
                  <div className="pt-3 mt-2 space-y-2" style={{ borderTop: `1px solid ${colors.border}` }}>
                    <p className="text-xs font-semibold" style={{ color: colors.textMuted }}>
                      Your refund requests for this order
                    </p>
                    <ul className="space-y-2">
                      {order.refundsOnOrder.map(r => (
                        <li
                          key={r.id}
                          className="rounded-lg px-3 py-2 text-xs flex flex-wrap justify-between gap-2"
                          style={{ backgroundColor: colors.primaryLight }}
                        >
                          <span className="font-medium">{formatPrice(numPrice(r.refundAmount))}</span>
                          <span className="capitalize" style={{ color: colors.textMuted }}>
                            {r.status}
                          </span>
                          <span style={{ color: colors.textMuted }}>{new Date(r.createdAt).toLocaleString()}</span>
                          {r.customerReason ? (
                            <span className="w-full" style={{ color: colors.textSecondary }}>
                              {r.customerReason}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </CustomerPortalLayout>
  );
};

export default OrderDetailPage;
