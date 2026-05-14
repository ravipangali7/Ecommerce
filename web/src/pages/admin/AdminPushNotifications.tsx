import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import AdminLayout from "@/components/layout/AdminLayout";
import colors from "@/constants/colors";
import { apiGet, apiPostForm } from "@/lib/api";
import { type AdminListResponse, unwrapAdminList } from "@/lib/adminList";

type NotificationType = "new_product" | "flash_deal" | "coupon" | "general";

type OptionRow = { id: number; name?: string; title?: string; code?: string };
type SendResponse = { sentCount: number; failedCount: number; totalTokens: number };

const AdminPushNotifications = () => {
  const [type, setType] = useState<NotificationType>("general");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [redirectUrl, setRedirectUrl] = useState("");
  const [productId, setProductId] = useState("");
  const [flashDealId, setFlashDealId] = useState("");
  const [couponId, setCouponId] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [flashDealQuery, setFlashDealQuery] = useState("");
  const [couponQuery, setCouponQuery] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const { data: products = [] } = useQuery({
    queryKey: ["admin", "push", "products"],
    queryFn: async () => {
      const res = await apiGet<AdminListResponse<OptionRow>>("/admin/products/", { query: { page: 1, limit: 100 } });
      return unwrapAdminList(res);
    },
  });
  const { data: flashDeals = [] } = useQuery({
    queryKey: ["admin", "push", "flash-deals"],
    queryFn: async () => {
      const res = await apiGet<AdminListResponse<OptionRow>>("/admin/flash-deals/", { query: { page: 1, limit: 100 } });
      return unwrapAdminList(res);
    },
  });
  const { data: coupons = [] } = useQuery({
    queryKey: ["admin", "push", "coupons"],
    queryFn: async () => {
      const res = await apiGet<AdminListResponse<OptionRow>>("/admin/coupons/", { query: { page: 1, limit: 100 } });
      return unwrapAdminList(res);
    },
  });

  const sendMutation = useMutation({
    mutationFn: (form: FormData) => apiPostForm<SendResponse>("/admin/push-notifications/send/", form),
    onSuccess: data => {
      setFeedback({
        type: "ok",
        text: `Notification sent: ${data.sentCount}/${data.totalTokens} success, ${data.failedCount} failed.`,
      });
    },
    onError: (e: Error) => setFeedback({ type: "err", text: e.message || "Send failed." }),
  });

  const requiredAssignLabel = useMemo(() => {
    if (type === "new_product") return "Assigned product";
    if (type === "flash_deal") return "Assigned flash deal";
    if (type === "coupon") return "Assigned coupon";
    return "";
  }, [type]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(row => `${row.name || ""} ${row.id}`.toLowerCase().includes(q));
  }, [products, productQuery]);

  const filteredFlashDeals = useMemo(() => {
    const q = flashDealQuery.trim().toLowerCase();
    if (!q) return flashDeals;
    return flashDeals.filter(row => `${row.title || ""} ${row.id}`.toLowerCase().includes(q));
  }, [flashDeals, flashDealQuery]);

  const filteredCoupons = useMemo(() => {
    const q = couponQuery.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter(row => `${row.code || ""} ${row.id}`.toLowerCase().includes(q));
  }, [coupons, couponQuery]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !body.trim()) {
      setFeedback({ type: "err", text: "Title and body are required." });
      return;
    }
    if (type === "new_product" && !productId) {
      setFeedback({ type: "err", text: "Please select a product." });
      return;
    }
    if (type === "flash_deal" && !flashDealId) {
      setFeedback({ type: "err", text: "Please select a flash deal." });
      return;
    }
    if (type === "coupon" && !couponId) {
      setFeedback({ type: "err", text: "Please select a coupon." });
      return;
    }
    const form = new FormData();
    form.set("type", type);
    form.set("title", title.trim());
    form.set("body", body.trim());
    form.set("redirectUrl", redirectUrl.trim());
    if (imageFile) form.set("image", imageFile);
    if (productId) form.set("productId", productId);
    if (flashDealId) form.set("flashDealId", flashDealId);
    if (couponId) form.set("couponId", couponId);
    sendMutation.mutate(form);
  };

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Push Notifications
      </h1>
      <div className="rounded-xl p-6 max-w-4xl" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
              Type
            </label>
            <select
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={type}
              onChange={e => setType(e.target.value as NotificationType)}
            >
              <option value="new_product">New Product</option>
              <option value="flash_deal">Flash Deal</option>
              <option value="coupon">Coupon</option>
              <option value="general">General Notification</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
              Title
            </label>
            <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
              Body
            </label>
            <textarea className="w-full min-h-[120px] px-3 py-2 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={body} onChange={e => setBody(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                Image
              </label>
              <input
                type="file"
                accept="image/*"
                className="w-full h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                onChange={e => setImageFile(e.target.files?.[0] || null)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                Redirect URL
              </label>
              <input className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={redirectUrl} onChange={e => setRedirectUrl(e.target.value)} />
            </div>
          </div>

          {type === "new_product" && (
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                {requiredAssignLabel}
              </label>
              <input
                type="search"
                placeholder="Search product..."
                className="w-full h-10 px-3 rounded-lg text-sm mb-2"
                style={{ border: `1px solid ${colors.border}` }}
                value={productQuery}
                onChange={e => setProductQuery(e.target.value)}
              />
              <select className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={productId} onChange={e => setProductId(e.target.value)}>
                <option value="">Select product</option>
                {filteredProducts.map(row => (
                  <option key={row.id} value={row.id}>
                    {row.name || `#${row.id}`}
                  </option>
                ))}
              </select>
            </div>
          )}
          {type === "flash_deal" && (
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                {requiredAssignLabel}
              </label>
              <input
                type="search"
                placeholder="Search flash deal..."
                className="w-full h-10 px-3 rounded-lg text-sm mb-2"
                style={{ border: `1px solid ${colors.border}` }}
                value={flashDealQuery}
                onChange={e => setFlashDealQuery(e.target.value)}
              />
              <select className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={flashDealId} onChange={e => setFlashDealId(e.target.value)}>
                <option value="">Select flash deal</option>
                {filteredFlashDeals.map(row => (
                  <option key={row.id} value={row.id}>
                    {row.title || `#${row.id}`}
                  </option>
                ))}
              </select>
            </div>
          )}
          {type === "coupon" && (
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                {requiredAssignLabel}
              </label>
              <input
                type="search"
                placeholder="Search coupon..."
                className="w-full h-10 px-3 rounded-lg text-sm mb-2"
                style={{ border: `1px solid ${colors.border}` }}
                value={couponQuery}
                onChange={e => setCouponQuery(e.target.value)}
              />
              <select className="w-full h-10 px-3 rounded-lg text-sm" style={{ border: `1px solid ${colors.border}` }} value={couponId} onChange={e => setCouponId(e.target.value)}>
                <option value="">Select coupon</option>
                {filteredCoupons.map(row => (
                  <option key={row.id} value={row.id}>
                    {row.code || `#${row.id}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {feedback && <p className="text-sm" style={{ color: feedback.type === "ok" ? colors.success : colors.error }}>{feedback.text}</p>}

          <button
            type="submit"
            disabled={sendMutation.isPending}
            className="h-10 px-5 rounded-lg text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: colors.primary, color: colors.white }}
          >
            {sendMutation.isPending ? "Sending..." : "Send push notification"}
          </button>
        </form>
      </div>
    </AdminLayout>
  );
};

export default AdminPushNotifications;
