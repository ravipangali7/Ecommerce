import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowLeft, ExternalLink, Printer } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/layout/AdminLayout";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import AdminCustomerInline from "@/components/shared/AdminCustomerInline";
import StatusBadge from "@/components/shared/StatusBadge";
import colors from "@/constants/colors";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";

type OrderItemRow = {
  id: number;
  productId: number | null;
  name: string;
  quantity: number;
  price: string;
  discount: string;
  variantCombination: string;
  isFree: boolean;
  image: string;
};

type PartialPayAdmin = {
  id: number;
  paymentNumber: string;
  amount: string;
  paymentMethod: string;
  paymentStatus: string;
  screenshotUrl: string;
  createdAt: string;
  notes: string;
  rejectionReason: string;
  transactionId: string;
  paymentDate: string;
  processedAt: string;
};

export type AdminOrderDetail = {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  subtotal: string;
  shippingFee: string;
  discount: string;
  total: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  orderType?: "delivery" | "pickup";
  pickupLocationName?: string;
  pickupDateTime?: string;
  placedAt: string;
  items: OrderItemRow[];
  shippingName: string;
  shippingPhone: string;
  shippingCity: string;
  shippingAddress: string;
  shippingCountry: string;
  shippingState: string;
  shippingPostalCode: string;
  shippingPlaceName: string;
  paidAmount?: string;
  amountDue?: string;
  partialPayments?: PartialPayAdmin[];
  orderNotes: string;
  adminNote: string;
  couponCode: string;
  couponDiscountAmount: string;
  couponDiscountType: string;
  pointsUsed: number;
  billingName: string;
  billingEmail: string;
  billingPhone: string;
  billingStreetAddress: string;
  billingCity: string;
  billingState: string;
  billingCountry: string;
  billingPostalCode: string;
  cancellationReason: string;
  cancelledAt: string;
  ncmVendorOrderId?: number | null;
  ncmTrackId?: string;
  ncmLastDeliveryStatus?: string;
  ncmStatusUpdatedAt?: string;
  ncmTrackingUrl?: string;
  ncmFromBranch?: string;
  ncmToBranch?: string;
  ncmDeliveryType?: string;
};

const cardClass = "rounded-2xl p-5 md:p-6 shadow-sm";
const cardStyle = { backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` } as const;

const sectionLabel = "text-xs font-bold uppercase tracking-wide mb-3";
const labelMuted = "text-xs font-medium uppercase mb-1";
const hasBilling = (o: AdminOrderDetail) =>
  [o.billingName, o.billingEmail, o.billingPhone, o.billingStreetAddress, o.billingCity].some(Boolean);

const ORDER_STATUS_OPTIONS = ["pending", "processing", "delivered", "completed", "cancelled"] as const;
const PAYMENT_STATUS_OPTIONS = ["pending", "paid", "failed", "refunded"] as const;

const selectStyles = {
  border: `1px solid ${colors.border}`,
  backgroundColor: colors.white,
} as const;

type PartialInstallmentEditorProps = { pp: PartialPayAdmin; orderId: string };

const PartialInstallmentEditor = ({ pp, orderId }: PartialInstallmentEditorProps) => {
  const qc = useQueryClient();
  const [nextStatus, setNextStatus] = useState(pp.paymentStatus);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    setNextStatus(pp.paymentStatus);
    setRejectReason("");
  }, [pp.id, pp.paymentStatus]);

  const mut = useMutation({
    mutationFn: () => {
      const body: Record<string, string> = { paymentStatus: nextStatus };
      if (nextStatus === "rejected") body.rejectionReason = rejectReason.trim();
      return apiPatch<PartialPayAdmin>(`/admin/partial-payments/${pp.id}/`, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders", orderId] });
      void qc.invalidateQueries({ queryKey: ["admin", "partial-payments"] });
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      toast.success("Installment updated");
    },
    onError: (e: Error) => toast.error(e.message || "Update failed"),
  });

  const canEdit = pp.paymentStatus === "pending";
  const dirty = canEdit && nextStatus !== pp.paymentStatus;
  const rejectBlocked = dirty && nextStatus === "rejected" && !rejectReason.trim();

  return (
    <li
      className="rounded-xl p-4 text-sm space-y-3"
      style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
    >
      <div className="flex flex-wrap justify-between gap-2 font-mono text-xs" style={{ color: colors.textMuted }}>
        <span>{pp.paymentNumber}</span>
        <StatusBadge status={pp.paymentStatus.replace(/_/g, " ")} />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <span className="capitalize" style={{ color: colors.textSecondary }}>{pp.paymentMethod.replace(/_/g, " ")}</span>
        <span className="font-semibold tabular-nums">{formatPrice(numPrice(pp.amount))}</span>
      </div>
      {pp.createdAt ? (
        <p className="text-xs" style={{ color: colors.textMuted }}>Submitted {new Date(pp.createdAt).toLocaleString()}</p>
      ) : null}
      {pp.transactionId ? (
        <p className="text-xs" style={{ color: colors.textMuted }}>Txn: {pp.transactionId}</p>
      ) : null}
      {pp.notes ? <p className="text-xs pt-1" style={{ color: colors.textSecondary }}>Notes: {pp.notes}</p> : null}
      {pp.rejectionReason ? (
        <p className="text-xs pt-1" style={{ color: colors.error }}>Rejection: {pp.rejectionReason}</p>
      ) : null}
      {pp.screenshotUrl ? (
        <a href={pp.screenshotUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold inline-flex items-center gap-1 pt-1" style={{ color: colors.primary }}>
          View proof <ExternalLink className="w-3 h-3" />
        </a>
      ) : null}

      {canEdit ? (
        <div className="pt-3 space-y-2" style={{ borderTop: `1px solid ${colors.border}` }}>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.textPrimary }}>Set status</span>
            <AdminSearchableSelect
              className="mt-1 h-10 rounded-lg text-sm capitalize"
              value={nextStatus}
              onChange={setNextStatus}
              options={[
                { value: "pending", label: "Pending" },
                { value: "completed", label: "Completed (approve - credits balance)" },
                { value: "rejected", label: "Rejected" },
                { value: "failed", label: "Failed (no balance change)" },
                { value: "refunded", label: "Refunded (no balance change)" },
              ]}
              placeholder="Set status"
              searchPlaceholder="Search status..."
            />
          </label>
          {nextStatus === "rejected" ? (
            <textarea
              className="w-full min-h-[72px] px-3 py-2 rounded-lg text-sm"
              style={selectStyles}
              placeholder="Rejection reason (required)"
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
            />
          ) : null}
          <button
            type="button"
            className="h-10 px-4 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: colors.primary }}
            disabled={!dirty || rejectBlocked || mut.isPending}
            onClick={() => mut.mutate()}
          >
            {mut.isPending ? "Saving…" : "Apply installment change"}
          </button>
        </div>
      ) : (
        <p className="text-xs pt-2" style={{ color: colors.textMuted }}>This installment is locked after completion.</p>
      )}
    </li>
  );
};

const NCM_DELIVERY_TYPES = ["Branch2Door", "Door2Door", "Door2Branch", "Branch2Branch"] as const;

type NcmCommentRow = {
  orderId?: number | null;
  comments: string;
  addedBy: string;
  addedTime: string;
};

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const shippingLabelAddress = (order: AdminOrderDetail): string =>
  [order.shippingAddress, order.shippingCity, order.shippingState, order.shippingPostalCode, order.shippingCountry]
    .filter(Boolean)
    .join(", ");

const shippingLabelItems = (order: AdminOrderDetail): string =>
  order.items
    .map(it => `${it.name || "Item"} x${it.quantity}`)
    .join(", ")
    .slice(0, 500);

const shippingLabelDate = (placedAt: string): string => {
  const parsed = new Date(placedAt);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
};

const AdminOrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [orderStatus, setOrderStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [ncmDeliveryType, setNcmDeliveryType] = useState<string>("Branch2Door");
  const [ncmFbranch, setNcmFbranch] = useState("");
  const [ncmBranch, setNcmBranch] = useState("");
  const [ncmPackage, setNcmPackage] = useState("");
  const [ncmInstruction, setNcmInstruction] = useState("");
  const [ncmWeight, setNcmWeight] = useState("1");
  const [ncmCommentDraft, setNcmCommentDraft] = useState("");

  const { data: order, isLoading, error } = useQuery({
    queryKey: ["admin", "orders", id],
    queryFn: () => apiGet<AdminOrderDetail>(`/admin/orders/${id}/`),
    enabled: !!id,
  });

  useEffect(() => {
    if (order) {
      setOrderStatus(order.orderStatus);
      setPaymentStatus(order.paymentStatus);
    }
  }, [order?.id, order?.orderStatus, order?.paymentStatus]);

  useEffect(() => {
    if (!id || !order) return;
    if (!order.ncmVendorOrderId && !(order.ncmTrackId && order.ncmTrackId.trim())) return;
    let cancelled = false;
    void apiPost<AdminOrderDetail>(`/admin/orders/${id}/ncm/refresh/`, {})
      .then(data => {
        if (!cancelled) qc.setQueryData(["admin", "orders", id], data);
      })
      .catch(() => {
        /* silent — manual "Refresh courier status" still available */
      });
    return () => {
      cancelled = true;
    };
  }, [id, order?.id, order?.ncmVendorOrderId, order?.ncmTrackId, qc]);

  const patchOrder = useMutation({
    mutationFn: (body: { orderStatus: string; paymentStatus: string }) =>
      apiPatch<AdminOrderDetail>(`/admin/orders/${id}/`, body),
    onSuccess: data => {
      qc.setQueryData(["admin", "orders", id], data);
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      setOrderStatus(data.orderStatus);
      setPaymentStatus(data.paymentStatus);
      toast.success("Order status updated");
    },
    onError: (e: Error) => toast.error(e.message || "Update failed"),
  });

  const ncmShipment = useMutation({
    mutationFn: () =>
      apiPost<AdminOrderDetail>(`/admin/orders/${id}/ncm/shipment/`, {
        deliveryType: ncmDeliveryType,
        fbranch: ncmFbranch.trim(),
        branch: ncmBranch.trim(),
        package: ncmPackage.trim() || undefined,
        instruction: ncmInstruction.trim() || undefined,
        weight: ncmWeight.trim() || undefined,
      }),
    onSuccess: data => {
      qc.setQueryData(["admin", "orders", id], data);
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      toast.success("Nepal Can Move shipment created");
    },
    onError: (e: Error) => toast.error(e.message || "NCM request failed"),
  });

  const ncmRefresh = useMutation({
    mutationFn: () => apiPost<AdminOrderDetail>(`/admin/orders/${id}/ncm/refresh/`, {}),
    onSuccess: data => {
      qc.setQueryData(["admin", "orders", id], data);
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      toast.success("Courier status refreshed");
    },
    onError: (e: Error) => toast.error(e.message || "Refresh failed"),
  });

  const ncmCommentsQuery = useQuery({
    queryKey: ["admin", "orders", id, "ncm-comments"],
    queryFn: () => apiGet<{ comments: NcmCommentRow[] }>(`/admin/orders/${id}/ncm/comments/`),
    enabled: Boolean(id && order?.ncmVendorOrderId),
  });

  const ncmCommentPost = useMutation({
    mutationFn: (comment: string) =>
      apiPost<{ comments: NcmCommentRow[] }>(`/admin/orders/${id}/ncm/comments/`, { comment }),
    onSuccess: data => {
      qc.setQueryData(["admin", "orders", id, "ncm-comments"], data);
      setNcmCommentDraft("");
      toast.success("Comment added in NCM");
    },
    onError: (e: Error) => toast.error(e.message || "Could not add comment"),
  });

  const orderDirty = Boolean(
    order &&
      orderStatus &&
      paymentStatus &&
      (orderStatus !== order.orderStatus || paymentStatus !== order.paymentStatus),
  );

  const downloadShippingLabelPdf = async () => {
    if (!order) return;
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "mm", format: [105, 148] });
      const margin = 7;
      const pageWidth = 105;
      const contentWidth = pageWidth - margin * 2;
      const address = shippingLabelAddress(order) || "—";
      const items = shippingLabelItems(order) || "—";
      const orderNo = order.orderNumber || "—";
      const shipDate = shippingLabelDate(order.placedAt);
      const route = `${order.ncmFromBranch || "WAREHOUSE"} -> ${order.ncmToBranch || order.shippingCity || "DESTINATION"}`;
      const service = (order.ncmDeliveryType || "STANDARD").toUpperCase();
      const paymentTag = (order.paymentMethod || "—").replace(/_/g, " ").toUpperCase();
      const codAmount = formatPrice(numPrice(order.total));
      let y = 0;

      doc.setFillColor(25, 36, 64);
      doc.roundedRect(margin, 6, contentWidth, 22, 2, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("Ecommerce LOGISTICS", margin + 3, 12);
      doc.setFontSize(16);
      doc.text("SHIPPING LABEL", margin + 3, 19);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(`DATE ${shipDate}`, margin + 3, 24);
      doc.setFont("helvetica", "bold");
      doc.text(service, pageWidth - margin - 3, 12, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.text(`ORDER ${orderNo}`, pageWidth - margin - 3, 24, { align: "right" });
      y = 32;

      doc.setTextColor(20, 20, 20);
      doc.setDrawColor(218, 225, 237);
      doc.setFillColor(247, 250, 255);
      doc.roundedRect(margin, y, contentWidth, 31, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("SHIP TO", margin + 3, y + 6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(order.shippingName || "—", margin + 3, y + 12);
      doc.setFontSize(9);
      doc.text(order.shippingPhone || "—", margin + 3, y + 17);
      const addressLines = doc.splitTextToSize(address, contentWidth - 6);
      doc.text(addressLines, margin + 3, y + 22);
      y += 35;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("ROUTE", margin + 3, y + 6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(route, margin + 3, y + 12);
      y += 22;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, y, contentWidth, 24, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("PACKAGE DETAILS", margin + 3, y + 6);
      doc.setFont("helvetica", "normal");
      const itemsLines = doc.splitTextToSize(items, contentWidth - 6);
      doc.setFontSize(8.5);
      doc.text(itemsLines.slice(0, 3), margin + 3, y + 12);
      y += 28;

      doc.setFillColor(25, 36, 64);
      doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("PAYMENT", margin + 3, y + 6);
      doc.text("AMOUNT", pageWidth - margin - 3, y + 6, { align: "right" });
      doc.setFontSize(10);
      doc.text(paymentTag, margin + 3, y + 13);
      doc.text(codAmount, pageWidth - margin - 3, y + 13, { align: "right" });
      y += 22;

      doc.setTextColor(40, 40, 40);
      doc.setDrawColor(190, 198, 214);
      doc.setLineDashPattern([1.2, 1.2], 0);
      doc.line(margin, y, pageWidth - margin, y);
      doc.setLineDashPattern([], 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(`*${orderNo}*`, pageWidth / 2, y + 6, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.text("Scan/Reference code for internal sorting", pageWidth / 2, y + 11, { align: "center" });

      doc.save(`shipping-label-${order.orderNumber}.pdf`);
      toast.success("Shipping label PDF downloaded");
    } catch (e) {
      toast.error((e as Error).message || "Could not generate shipping label PDF");
    }
  };

  const printShippingLabel = () => {
    if (!order) return;
    const popup = window.open("", "_blank", "width=800,height=700");
    if (!popup) {
      toast.error("Please allow pop-ups to print shipping label");
      return;
    }
    const orderNo = escapeHtml(order.orderNumber || "—");
    const shipName = escapeHtml(order.shippingName || "—");
    const shipPhone = escapeHtml(order.shippingPhone || "—");
    const shipAddress = escapeHtml(shippingLabelAddress(order) || "—");
    const itemSummary = escapeHtml(shippingLabelItems(order) || "—");
    const payMethod = escapeHtml((order.paymentMethod || "—").replace(/_/g, " "));
    const total = escapeHtml(formatPrice(numPrice(order.total)));
    const shipDate = escapeHtml(shippingLabelDate(order.placedAt));
    const service = escapeHtml((order.ncmDeliveryType || "Standard").toUpperCase());
    const route = escapeHtml(`${order.ncmFromBranch || "Warehouse"} -> ${order.ncmToBranch || order.shippingCity || "Destination"}`);
    popup.document.write(`
      <html>
        <head>
          <title>Shipping Label - ${orderNo}</title>
          <style>
            * { box-sizing: border-box; }
            body { font-family: Inter, Arial, sans-serif; margin: 0; background: #eef2fb; color: #0f172a; padding: 20px; }
            .sheet { width: 420px; margin: 0 auto; background: #fff; border: 1px solid #d8dfed; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12); }
            .head { background: linear-gradient(135deg, #1e2f58, #314a8b); color: #fff; padding: 16px; display: flex; justify-content: space-between; gap: 10px; }
            .brand { font-size: 11px; letter-spacing: .11em; text-transform: uppercase; opacity: .92; }
            .title { font-size: 22px; font-weight: 700; margin-top: 4px; letter-spacing: .03em; }
            .meta { text-align: right; font-size: 11px; line-height: 1.45; }
            .body { padding: 14px; }
            .card { border: 1px solid #d9e1f0; border-radius: 10px; padding: 11px; margin-bottom: 10px; background: #f8fbff; }
            .card.white { background: #fff; }
            .label { font-size: 10px; letter-spacing: .09em; color: #475569; font-weight: 700; text-transform: uppercase; margin-bottom: 5px; }
            .value { font-size: 13px; line-height: 1.45; word-break: break-word; }
            .value.sm { font-size: 12px; }
            .pay { background: #1e2f58; color: #fff; border: 0; display: flex; justify-content: space-between; align-items: end; }
            .pay .label { color: #c9d7ff; margin-bottom: 3px; }
            .pay .value { font-weight: 700; }
            .barcode { margin-top: 12px; border-top: 1px dashed #9aa7bf; text-align: center; padding-top: 10px; }
            .barcode-code { font-size: 17px; letter-spacing: .09em; font-weight: 700; }
            .hint { font-size: 10px; color: #64748b; margin-top: 3px; }
            @media print {
              body { background: #fff; padding: 0; }
              .sheet { border: 1px solid #111; border-radius: 0; box-shadow: none; width: 100%; max-width: 100%; }
            }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="head">
              <div>
                <div class="brand">Ecommerce Logistics</div>
                <div class="title">Shipping Label</div>
              </div>
              <div class="meta">
                <div>${service}</div>
                <div>${shipDate}</div>
                <div>Order ${orderNo}</div>
              </div>
            </div>
            <div class="body">
              <div class="card">
                <div class="label">Ship To</div>
                <div class="value">${shipName}</div>
                <div class="value sm">${shipPhone}</div>
                <div class="value sm">${shipAddress}</div>
              </div>
              <div class="card white">
                <div class="label">Route</div>
                <div class="value sm">${route}</div>
              </div>
              <div class="card white">
                <div class="label">Package Details</div>
                <div class="value sm">${itemSummary}</div>
              </div>
              <div class="card pay">
                <div>
                  <div class="label">Payment</div>
                  <div class="value">${payMethod}</div>
                </div>
                <div style="text-align:right">
                  <div class="label">Amount</div>
                  <div class="value">${total}</div>
                </div>
              </div>
              <div class="barcode">
                <div class="barcode-code">*${orderNo}*</div>
                <div class="hint">Scan/Reference code for internal sorting</div>
              </div>
            </div>
          </div>
          <script>
            window.onload = function () {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    popup.document.close();
  };

  return (
    <AdminLayout>
      <button
        type="button"
        onClick={() => navigate("/admin/orders")}
        className="inline-flex items-center gap-1.5 text-sm font-medium mb-5 hover:underline"
        style={{ color: colors.primary }}
      >
        <ArrowLeft className="w-4 h-4" /> Back to orders
      </button>

      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}

      {order && (
        <div className="max-w-6xl space-y-6">
          <div className={`${cardClass}`} style={cardStyle}>
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider mb-1" style={{ color: colors.textMuted }}>
                  Order #{order.id}
                </p>
                <h1 className="text-xl md:text-2xl font-bold break-all" style={{ color: colors.textPrimary }}>
                  {order.orderNumber}
                </h1>
                <p className="text-sm mt-2" style={{ color: colors.textMuted }}>
                  Placed {new Date(order.placedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <StatusBadge status={order.paymentStatus.replace(/_/g, " ")} />
                <StatusBadge status={order.orderStatus.replace(/_/g, " ")} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-sm mb-6">
              <div className="rounded-xl p-4" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                <p className={labelMuted} style={{ color: colors.textMuted }}>Payment method</p>
                <p className="font-semibold capitalize" style={{ color: colors.textPrimary }}>
                  {(order.paymentMethod || "—").replace(/_/g, " ")}
                </p>
              </div>
              <div className="rounded-xl p-4" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                <p className={labelMuted} style={{ color: colors.textMuted }}>Order type</p>
                <p className="font-semibold capitalize" style={{ color: colors.textPrimary }}>
                  {order.orderType || "delivery"}
                </p>
                {order.orderType === "pickup" ? (
                  <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                    {order.pickupLocationName || "Store pickup"}
                    {order.pickupDateTime ? ` · ${new Date(order.pickupDateTime).toLocaleString()}` : ""}
                  </p>
                ) : null}
              </div>
              <div className="rounded-xl p-4" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                <p className={labelMuted} style={{ color: colors.textMuted }}>Order total</p>
                <p className="font-semibold tabular-nums text-lg" style={{ color: colors.primary }}>
                  {formatPrice(numPrice(order.total))}
                </p>
              </div>
            </div>

            <div className="mb-2">
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>Customer</p>
              {order.customerId ? (
                <AdminCustomerInline
                  customerId={order.customerId}
                  accountName={order.customerName}
                  accountEmail={order.customerEmail || "—"}
                  accountPhone={order.shippingPhone}
                />
              ) : (
                <div className="rounded-xl p-4 text-sm space-y-1" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                  <p style={{ color: colors.textPrimary }}>
                    <span className="font-semibold">Name:</span> {order.customerName || "—"}
                  </p>
                  <p style={{ color: colors.textPrimary }}>
                    <span className="font-semibold">Email:</span> {order.customerEmail || "—"}
                  </p>
                  {order.shippingPhone ? (
                    <p style={{ color: colors.textPrimary }}>
                      <span className="font-semibold">Phone:</span> {order.shippingPhone}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className={`${cardClass}`} style={cardStyle}>
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>Order and payment status</p>
              <p className="text-xs mb-4" style={{ color: colors.textSecondary }}>
                Changing order status to cancelled sets the cancellation timestamp. Setting status to delivered or completed deducts catalog stock once (if not already deducted). Approving an installment as completed credits the store and updates paid totals when linked to this order.
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block text-sm">
                  <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Order status</span>
                  <AdminSearchableSelect
                    className="mt-1 h-10 rounded-lg text-sm capitalize"
                    value={orderStatus}
                    onChange={setOrderStatus}
                    options={ORDER_STATUS_OPTIONS.map(s => ({ value: s, label: s.replace(/_/g, " ") }))}
                    placeholder="Select order status"
                    searchPlaceholder="Search order status..."
                  />
                </label>
                <label className="block text-sm">
                  <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Payment status</span>
                  <AdminSearchableSelect
                    className="mt-1 h-10 rounded-lg text-sm capitalize"
                    value={paymentStatus}
                    onChange={setPaymentStatus}
                    options={PAYMENT_STATUS_OPTIONS.map(s => ({ value: s, label: s.replace(/_/g, " ") }))}
                    placeholder="Select payment status"
                    searchPlaceholder="Search payment status..."
                  />
                </label>
              </div>
              <button
                type="button"
                className="mt-4 h-10 px-5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: colors.primary }}
                disabled={!orderDirty || patchOrder.isPending}
                onClick={() => {
                  if (!id) return;
                  patchOrder.mutate({ orderStatus, paymentStatus });
                }}
              >
                {patchOrder.isPending ? "Saving…" : "Save order and payment status"}
              </button>
          </div>

          {order.orderType !== "pickup" ? (
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className={`${cardClass} lg:col-span-8`} style={cardStyle}>
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>Nepal Can Move</p>
              <p className="text-xs mb-4" style={{ color: colors.textSecondary }}>
                {order.ncmVendorOrderId
                  ? "This order is linked to Nepal Can Move. Refresh courier status from NCM, and use the side panel for order comments visible to NCM staff."
                  : "Create a courier shipment from this order (COD amount uses balance due). Use branch codes from your NCM account. After creation, register the webhook URL in NCM with your server secret."}
              </p>
              <div className="grid sm:grid-cols-2 gap-3 text-sm mb-4">
                <div className="rounded-lg p-3" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                  <p className="text-xs font-semibold uppercase" style={{ color: colors.textMuted }}>NCM order id</p>
                  <p className="font-mono" style={{ color: colors.textPrimary }}>{order.ncmVendorOrderId ?? "—"}</p>
                </div>
                <div className="rounded-lg p-3" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                  <p className="text-xs font-semibold uppercase" style={{ color: colors.textMuted }}>Track id</p>
                  <p className="font-mono break-all" style={{ color: colors.textPrimary }}>{order.ncmTrackId || "—"}</p>
                </div>
                <div className="rounded-lg p-3 sm:col-span-2" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                  <p className="text-xs font-semibold uppercase" style={{ color: colors.textMuted }}>Courier status</p>
                  <p style={{ color: colors.textPrimary }}>{order.ncmLastDeliveryStatus || "—"}</p>
                  {order.ncmStatusUpdatedAt ? (
                    <p className="text-xs mt-1" style={{ color: colors.textMuted }}>Updated {new Date(order.ncmStatusUpdatedAt).toLocaleString()}</p>
                  ) : null}
                </div>
                {order.ncmFromBranch || order.ncmToBranch || order.ncmDeliveryType ? (
                  <div className="rounded-lg p-3 sm:col-span-2 text-xs space-y-1" style={{ color: colors.textSecondary }}>
                    {order.ncmDeliveryType ? <p><span className="font-semibold">Type:</span> {order.ncmDeliveryType}</p> : null}
                    {order.ncmFromBranch ? <p><span className="font-semibold">From branch:</span> {order.ncmFromBranch}</p> : null}
                    {order.ncmToBranch ? <p><span className="font-semibold">To branch:</span> {order.ncmToBranch}</p> : null}
                  </div>
                ) : null}
                {order.ncmTrackingUrl ? (
                  <a
                    href={order.ncmTrackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-semibold sm:col-span-2"
                    style={{ color: colors.primary }}
                  >
                    Open public tracking <ExternalLink className="w-4 h-4" />
                  </a>
                ) : null}
              </div>
              {!order.ncmVendorOrderId ? (
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="block text-sm">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Delivery type</span>
                    <AdminSearchableSelect
                      className="mt-1 h-10 rounded-lg text-sm"
                      value={ncmDeliveryType}
                      onChange={setNcmDeliveryType}
                      options={NCM_DELIVERY_TYPES.map(t => ({ value: t, label: t }))}
                      placeholder="Select delivery type"
                      searchPlaceholder="Search delivery type..."
                    />
                  </label>
                  <label className="block text-sm">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Weight</span>
                    <input
                      className="mt-1 w-full h-10 px-3 rounded-lg text-sm"
                      style={selectStyles}
                      value={ncmWeight}
                      onChange={e => setNcmWeight(e.target.value)}
                      placeholder="1"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>From branch (fbranch)</span>
                    <input
                      className="mt-1 w-full h-10 px-3 rounded-lg text-sm font-mono"
                      style={selectStyles}
                      value={ncmFbranch}
                      onChange={e => setNcmFbranch(e.target.value)}
                      placeholder="TINKUNE"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>To branch</span>
                    <input
                      className="mt-1 w-full h-10 px-3 rounded-lg text-sm font-mono"
                      style={selectStyles}
                      value={ncmBranch}
                      onChange={e => setNcmBranch(e.target.value)}
                      placeholder="BIRATNAGAR"
                    />
                  </label>
                  <label className="block text-sm sm:col-span-2">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Package (optional)</span>
                    <input
                      className="mt-1 w-full h-10 px-3 rounded-lg text-sm"
                      style={selectStyles}
                      value={ncmPackage}
                      onChange={e => setNcmPackage(e.target.value)}
                      placeholder="Defaults to line items summary"
                    />
                  </label>
                  <label className="block text-sm sm:col-span-2">
                    <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Instruction (optional)</span>
                    <textarea
                      className="mt-1 w-full min-h-[72px] px-3 py-2 rounded-lg text-sm"
                      style={selectStyles}
                      value={ncmInstruction}
                      onChange={e => setNcmInstruction(e.target.value)}
                    />
                  </label>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3 mt-4">
                {!order.ncmVendorOrderId ? (
                  <button
                    type="button"
                    className="h-10 px-5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: colors.primary }}
                    disabled={!ncmFbranch.trim() || !ncmBranch.trim() || ncmShipment.isPending}
                    onClick={() => ncmShipment.mutate()}
                  >
                    {ncmShipment.isPending ? "Sending…" : "Create NCM shipment"}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="h-10 px-5 rounded-lg text-sm font-semibold disabled:opacity-50"
                  style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                  disabled={ncmRefresh.isPending || (!order.ncmVendorOrderId && !order.ncmTrackId)}
                  onClick={() => ncmRefresh.mutate()}
                >
                  {ncmRefresh.isPending ? "Refreshing…" : "Refresh courier status"}
                </button>
              </div>
              </div>

              {order.ncmVendorOrderId ? (
                <div className={`${cardClass} lg:col-span-4`} style={cardStyle}>
                <p className={sectionLabel} style={{ color: colors.textPrimary }}>NCM order comments</p>
                <p className="text-xs mb-3" style={{ color: colors.textSecondary }}>
                  Thread from your Nepal Can Move account for this vendor order. Posting adds a new NCM order comment.
                </p>
                {ncmCommentsQuery.isLoading ? (
                  <p className="text-sm" style={{ color: colors.textMuted }}>Loading comments…</p>
                ) : ncmCommentsQuery.isError ? (
                  <div className="space-y-2">
                    <p className="text-sm" style={{ color: colors.error }}>{(ncmCommentsQuery.error as Error)?.message || "Failed to load comments"}</p>
                    <button
                      type="button"
                      className="h-9 px-4 rounded-lg text-sm font-semibold"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                      onClick={() => void ncmCommentsQuery.refetch()}
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-3 max-h-[320px] overflow-y-auto text-sm mb-4 pr-1">
                    {(ncmCommentsQuery.data?.comments ?? []).length === 0 ? (
                      <li className="text-xs" style={{ color: colors.textMuted }}>No comments yet.</li>
                    ) : (
                      (ncmCommentsQuery.data?.comments ?? []).map((row, idx) => (
                        <li
                          key={`${row.addedTime}-${idx}`}
                          className="rounded-lg p-3"
                          style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
                        >
                          <p style={{ color: colors.textPrimary }}>{row.comments || "—"}</p>
                          <p className="text-xs mt-2 space-x-2" style={{ color: colors.textMuted }}>
                            {row.addedBy ? <span>{row.addedBy}</span> : null}
                            {row.addedTime ? <span>{row.addedTime}</span> : null}
                          </p>
                        </li>
                      ))
                    )}
                  </ul>
                )}
                <label className="block text-sm">
                  <span className={`${labelMuted} block`} style={{ color: colors.textMuted }}>Add comment</span>
                  <textarea
                    className="mt-1 w-full min-h-[80px] px-3 py-2 rounded-lg text-sm"
                    style={selectStyles}
                    value={ncmCommentDraft}
                    onChange={e => setNcmCommentDraft(e.target.value)}
                    placeholder="Visible to NCM staff on this vendor order"
                    disabled={ncmCommentPost.isPending || ncmCommentsQuery.isLoading}
                  />
                </label>
                <button
                  type="button"
                  className="mt-3 h-10 w-full rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: colors.primary }}
                  disabled={!ncmCommentDraft.trim() || ncmCommentPost.isPending || ncmCommentsQuery.isLoading || ncmCommentsQuery.isError}
                  onClick={() => ncmCommentPost.mutate(ncmCommentDraft.trim())}
                >
                  {ncmCommentPost.isPending ? "Sending…" : "Post comment to NCM"}
                </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className={`${cardClass}`} style={cardStyle}>
            <p className={sectionLabel} style={{ color: colors.textPrimary }}>Line items</p>
            <div className="hidden md:block rounded-xl overflow-hidden" style={{ border: `1px solid ${colors.border}` }}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ backgroundColor: colors.gray50 }}>
                    {["Product", "Variant", "Qty", "Unit", "Line"].map(h => (
                      <th key={h} className="text-left text-xs uppercase font-semibold px-4 py-3" style={{ color: colors.gray700 }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {order.items.map(it => {
                    const line = it.isFree ? 0 : numPrice(it.price) * it.quantity;
                    return (
                      <tr key={it.id} style={{ borderTop: `1px solid ${colors.border}` }}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img src={it.image || "/placeholder.svg"} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" loading="lazy" />
                            <div>
                              {it.productId ? (
                                <Link
                                  to={`/admin/products/${it.productId}`}
                                  className="font-medium hover:underline"
                                  style={{ color: colors.primary }}
                                >
                                  {it.name || "Product"}
                                </Link>
                              ) : (
                                <span className="font-medium" style={{ color: colors.textPrimary }}>{it.name || "—"}</span>
                              )}
                              {it.isFree ? (
                                <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ backgroundColor: colors.successLight, color: colors.success }}>
                                  Free
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3" style={{ color: colors.textSecondary }}>{it.variantCombination || "—"}</td>
                        <td className="px-4 py-3 tabular-nums">{it.quantity}</td>
                        <td className="px-4 py-3 tabular-nums">{it.isFree ? "—" : formatPrice(numPrice(it.price))}</td>
                        <td className="px-4 py-3 font-medium tabular-nums">{it.isFree ? formatPrice(0) : formatPrice(line)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="md:hidden space-y-3">
              {order.items.map(it => {
                const line = it.isFree ? 0 : numPrice(it.price) * it.quantity;
                return (
                  <div key={it.id} className="flex gap-3 p-3 rounded-xl" style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}>
                    <img src={it.image || "/placeholder.svg"} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" loading="lazy" />
                    <div className="min-w-0 flex-1">
                      {it.productId ? (
                        <Link to={`/admin/products/${it.productId}`} className="text-sm font-semibold hover:underline break-words" style={{ color: colors.primary }}>
                          {it.name || "Product"}
                        </Link>
                      ) : (
                        <p className="text-sm font-semibold break-words" style={{ color: colors.textPrimary }}>{it.name || "—"}</p>
                      )}
                      <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                        ×{it.quantity}
                        {it.variantCombination ? ` · ${it.variantCombination}` : ""}
                      </p>
                      <p className="text-sm font-bold mt-1 tabular-nums">{it.isFree ? formatPrice(0) : formatPrice(line)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className={`${cardClass}`} style={cardStyle}>
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>
                {order.orderType === "pickup" ? "Pickup details" : "Shipping"}
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                {order.orderType !== "pickup" ? (
                  <>
                    <button
                      type="button"
                      className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                      onClick={downloadShippingLabelPdf}
                    >
                      <ArrowDownToLine className="w-4 h-4" /> Download label PDF
                    </button>
                    <button
                      type="button"
                      className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
                      onClick={printShippingLabel}
                    >
                      <Printer className="w-4 h-4" /> Print label
                    </button>
                  </>
                ) : null}
              </div>
              <div className="text-sm space-y-2" style={{ color: colors.textPrimary }}>
                <p className="font-semibold">{order.shippingName || "—"}</p>
                <p>{order.shippingPhone || "—"}</p>
                <p>{order.customerEmail || "—"}</p>
                {order.orderType === "pickup" ? (
                  <p className="text-xs rounded-lg px-2 py-1 inline-block" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>
                    Pickup store: {order.pickupLocationName || "Store"}
                  </p>
                ) : order.shippingPlaceName ? (
                  <p className="text-xs rounded-lg px-2 py-1 inline-block" style={{ backgroundColor: colors.primaryLight, color: colors.primary }}>
                    Ship-to zone: {order.shippingPlaceName}
                  </p>
                ) : null}
                {order.orderType === "pickup" ? (
                  <p className="pt-2 leading-relaxed" style={{ color: colors.textSecondary }}>
                    Pickup date/time:{" "}
                    {order.pickupDateTime ? new Date(order.pickupDateTime).toLocaleString() : "—"}
                  </p>
                ) : (
                  <p className="pt-2 leading-relaxed" style={{ color: colors.textSecondary }}>
                    {[order.shippingAddress, order.shippingCity, order.shippingState, order.shippingPostalCode, order.shippingCountry]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </p>
                )}
              </div>
            </div>

            {hasBilling(order) ? (
              <div className={`${cardClass}`} style={cardStyle}>
                <p className={sectionLabel} style={{ color: colors.textPrimary }}>Billing</p>
                <div className="text-sm space-y-2" style={{ color: colors.textPrimary }}>
                  <p className="font-semibold">{order.billingName || "—"}</p>
                  <p>{order.billingPhone || "—"}</p>
                  <p>{order.billingEmail || "—"}</p>
                  <p className="pt-2 leading-relaxed" style={{ color: colors.textSecondary }}>
                    {[order.billingStreetAddress, order.billingCity, order.billingState, order.billingPostalCode, order.billingCountry]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className={`${cardClass}`} style={cardStyle}>
            <p className={sectionLabel} style={{ color: colors.textPrimary }}>Totals</p>
            <div className="max-w-md ml-auto space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <span style={{ color: colors.textSecondary }}>Subtotal</span>
                <span className="tabular-nums font-medium">{formatPrice(numPrice(order.subtotal))}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span style={{ color: colors.textSecondary }}>Shipping</span>
                <span className="tabular-nums font-medium">{formatPrice(numPrice(order.shippingFee))}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span style={{ color: colors.textSecondary }}>Discount</span>
                <span className="tabular-nums font-medium">-{formatPrice(numPrice(order.discount))}</span>
              </div>
              {order.couponCode ? (
                <div className="flex justify-between gap-4 text-xs pt-1" style={{ color: colors.textMuted }}>
                  <span>Coupon</span>
                  <span className="text-right font-medium" style={{ color: colors.textSecondary }}>
                    {order.couponCode}
                    {order.couponDiscountType ? ` (${order.couponDiscountType})` : ""}
                    {numPrice(order.couponDiscountAmount) > 0 ? ` · ${formatPrice(numPrice(order.couponDiscountAmount))}` : ""}
                  </span>
                </div>
              ) : null}
              {order.pointsUsed > 0 ? (
                <div className="flex justify-between gap-4 text-xs" style={{ color: colors.textMuted }}>
                  <span>Points applied</span>
                  <span>{order.pointsUsed} pts</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 pt-3 text-base font-bold" style={{ borderTop: `1px solid ${colors.border}` }}>
                <span style={{ color: colors.textPrimary }}>Total</span>
                <span className="tabular-nums" style={{ color: colors.primary }}>{formatPrice(numPrice(order.total))}</span>
              </div>
            </div>

            {((order.partialPayments?.length ?? 0) > 0 || numPrice(order.paidAmount ?? "0") > 0) ? (
              <div className="mt-6 pt-6 space-y-2 text-sm" style={{ borderTop: `1px solid ${colors.border}` }}>
                <p className="font-semibold" style={{ color: colors.textPrimary }}>Payment progress (historical)</p>
                <div className="flex justify-between gap-4">
                  <span style={{ color: colors.textMuted }}>Paid toward order</span>
                  <span className="tabular-nums">{formatPrice(numPrice(order.paidAmount ?? "0"))}</span>
                </div>
                <div className="flex justify-between gap-4 font-medium">
                  <span style={{ color: colors.textMuted }}>Amount due</span>
                  <span className="tabular-nums" style={{ color: colors.primary }}>{formatPrice(numPrice(order.amountDue ?? order.total))}</span>
                </div>
              </div>
            ) : null}
          </div>

          {order.partialPayments && order.partialPayments.length > 0 ? (
            <div className={`${cardClass}`} style={cardStyle}>
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>Payment installments</p>
              <ul className="space-y-3">
                {order.partialPayments.map(pp => (
                  <PartialInstallmentEditor key={pp.id} pp={pp} orderId={String(id)} />
                ))}
              </ul>
            </div>
          ) : null}

          {(order.orderNotes || order.adminNote || order.cancellationReason || order.cancelledAt) ? (
            <div className={`${cardClass}`} style={cardStyle}>
              <p className={sectionLabel} style={{ color: colors.textPrimary }}>Notes and status</p>
              <div className="space-y-4 text-sm">
                {order.orderNotes ? (
                  <div>
                    <p className={labelMuted} style={{ color: colors.textMuted }}>Customer notes</p>
                    <p className="whitespace-pre-wrap leading-relaxed" style={{ color: colors.textPrimary }}>{order.orderNotes}</p>
                  </div>
                ) : null}
                {order.adminNote ? (
                  <div>
                    <p className={labelMuted} style={{ color: colors.textMuted }}>Internal admin note</p>
                    <p className="whitespace-pre-wrap leading-relaxed" style={{ color: colors.textPrimary }}>{order.adminNote}</p>
                  </div>
                ) : null}
                {order.cancelledAt || order.cancellationReason ? (
                  <div className="rounded-xl p-4" style={{ backgroundColor: colors.errorLight, border: `1px solid ${colors.border}` }}>
                    <p className="font-semibold text-sm mb-1" style={{ color: colors.error }}>Cancellation</p>
                    {order.cancelledAt ? (
                      <p className="text-xs mb-2" style={{ color: colors.textMuted }}>{new Date(order.cancelledAt).toLocaleString()}</p>
                    ) : null}
                    {order.cancellationReason ? (
                      <p className="whitespace-pre-wrap" style={{ color: colors.textPrimary }}>{order.cancellationReason}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminOrderDetailPage;
