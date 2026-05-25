import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminFormToggle } from "@/components/admin/AdminFormToggle";
import { AdminNavEditor } from "@/components/admin/AdminNavEditor";
import AdminLayout from "@/components/layout/AdminLayout";
import colors from "@/constants/colors";
import { apiGet, apiPut, apiPutForm, apiUrl } from "@/lib/api";
import type { NavItem } from "@/lib/navConfig";

type Settings = {
  storefrontTheme?: "general" | "cosmetic";
  siteName: string;
  siteMetaDescription: string;
  scrollingText: string;
  scrollingTextBgColor: string;
  whatsappShareNumber: string;
  contactEmail: string;
  contactAddress: string;
  mapUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
  googleAnalyticsScript: string;
  microsoftClarityScript: string;
  facebookPixelScript: string;
  chatbotScript: string;
  siteLogo?: string;
  siteFavicon?: string;
  esewaQr?: string;
  khaltiQr?: string;
  bankQr?: string;
  emiEnable: boolean;
  emiMinimumAmount: string;
  emiInterestRate: string;
  emiProcessingFee: string;
  emiTenureOptions: number[];
  perReferPoint: number;
  perOrderPoint: number;
  perOrderCommission: string;
  freeShippingAbove: string;
  applyShareLink: string;
  emailUsername: string;
  emailPassword: string;
  emailFromEmail: string;
  emailFromName: string;
  balance?: string;
  navJson?: NavItem[];
};

const defaults: Settings = {
  storefrontTheme: "general",
  siteName: "",
  siteMetaDescription: "",
  scrollingText: "",
  scrollingTextBgColor: "#0f172a",
  whatsappShareNumber: "",
  contactEmail: "",
  contactAddress: "",
  mapUrl: "",
  facebookUrl: "",
  instagramUrl: "",
  youtubeUrl: "",
  tiktokUrl: "",
  googleAnalyticsScript: "",
  microsoftClarityScript: "",
  facebookPixelScript: "",
  chatbotScript: "",
  emiEnable: false,
  emiMinimumAmount: "0",
  emiInterestRate: "0",
  emiProcessingFee: "0",
  emiTenureOptions: [],
  perReferPoint: 0,
  perOrderPoint: 0,
  perOrderCommission: "0",
  freeShippingAbove: "20000",
  applyShareLink: "",
  emailUsername: "",
  emailPassword: "",
  emailFromEmail: "",
  emailFromName: "",
  navJson: [],
};

const isHexColor = (value: string) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());

function appendSettingsToFormData(fd: FormData, f: Settings) {
  const p = toSnakePayload(f);
  for (const [k, v] of Object.entries(p)) {
    if (v === null || v === undefined) continue;
    if (typeof v === "boolean") fd.append(k, v ? "true" : "false");
    else if (Array.isArray(v)) fd.append(k, JSON.stringify(v));
    else fd.append(k, String(v));
  }
}

function toSnakePayload(f: Settings): Record<string, unknown> {
  return {
    storefront_theme: f.storefrontTheme || "general",
    site_name: f.siteName,
    site_meta_description: f.siteMetaDescription,
    scrolling_text: f.scrollingText,
    scrolling_text_bg_color: f.scrollingTextBgColor,
    whatsapp_share_number: f.whatsappShareNumber,
    contact_email: f.contactEmail,
    contact_address: f.contactAddress,
    map_url: f.mapUrl,
    facebook_url: f.facebookUrl,
    instagram_url: f.instagramUrl,
    youtube_url: f.youtubeUrl,
    tiktok_url: f.tiktokUrl,
    google_analytics_script: f.googleAnalyticsScript,
    microsoft_clarity_script: f.microsoftClarityScript,
    facebook_pixel_script: f.facebookPixelScript,
    chatbot_script: f.chatbotScript,
    emi_enable: f.emiEnable,
    emi_minimum_amount: f.emiMinimumAmount,
    emi_interest_rate: f.emiInterestRate,
    emi_processing_fee: f.emiProcessingFee,
    emi_tenure_options: f.emiTenureOptions.filter(n => Number.isFinite(n) && n > 0),
    per_refer_point: f.perReferPoint,
    per_order_point: f.perOrderPoint,
    per_order_commission: f.perOrderCommission,
    free_shipping_above: f.freeShippingAbove,
    apply_share_link: f.applyShareLink,
    email_username: f.emailUsername,
    email_password: f.emailPassword,
    email_from_email: f.emailFromEmail,
    email_from_name: f.emailFromName,
    nav_json: f.navJson || [],
  };
}

const AdminSettings = () => {
  const qc = useQueryClient();
  const [form, setForm] = useState<Settings>(defaults);
  const [activeTab, setActiveTab] = useState("General");
  const [esewaQrFile, setEsewaQrFile] = useState<File | null>(null);
  const [khaltiQrFile, setKhaltiQrFile] = useState<File | null>(null);
  const [bankQrFile, setBankQrFile] = useState<File | null>(null);
  const [siteLogoFile, setSiteLogoFile] = useState<File | null>(null);
  const [siteFaviconFile, setSiteFaviconFile] = useState<File | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => apiGet<Settings>("/admin/settings/"),
  });

  useEffect(() => {
    if (data)
      setForm({
        ...defaults,
        ...data,
        emiTenureOptions: data.emiTenureOptions || [],
        navJson: data.navJson || [],
      });
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      const hasFileUpload = Boolean(esewaQrFile || khaltiQrFile || bankQrFile || siteLogoFile || siteFaviconFile);
      if (hasFileUpload) {
        const fd = new FormData();
        appendSettingsToFormData(fd, form);
        if (esewaQrFile) fd.append("esewa_qr", esewaQrFile);
        if (khaltiQrFile) fd.append("khalti_qr", khaltiQrFile);
        if (bankQrFile) fd.append("bank_qr", bankQrFile);
        if (siteLogoFile) fd.append("site_logo", siteLogoFile);
        if (siteFaviconFile) fd.append("site_favicon", siteFaviconFile);
        return apiPutForm<Settings>("/admin/settings/", fd);
      }
      const payload = toSnakePayload(form);
      return apiPut<Settings>("/admin/settings/", payload);
    },
    onSuccess: () => {
      setEsewaQrFile(null);
      setKhaltiQrFile(null);
      setBankQrFile(null);
      setSiteLogoFile(null);
      setSiteFaviconFile(null);
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      qc.invalidateQueries({ queryKey: ["settings", "public"] });
    },
  });

  const tabs = ["General", "Navigation", "Tracking", "Payment QR", "EMI", "Referral"];
  const metaCatalogExportCsvUrl = apiUrl("/meta/catalog-export.csv");
  const metaCatalogExportXmlUrl = apiUrl("/meta/catalog-export.xml");

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Settings
      </h1>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm mb-4" style={{ color: colors.textMuted }}>Loading…</p>}

      <div className="flex gap-2 overflow-x-auto scrollbar-hidden mb-4">
        {tabs.map(t => (
          <button
            key={t}
            type="button"
            className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap"
            style={{
              backgroundColor: activeTab === t ? colors.primary : colors.white,
              color: activeTab === t ? colors.white : colors.textSecondary,
              border: `1px solid ${activeTab === t ? colors.primary : colors.border}`,
            }}
            onClick={() => setActiveTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-xl p-4 md:p-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        {activeTab === "General" && (
          <div className="space-y-4 max-w-lg">
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Storefront theme
              </label>
              <select
                className="w-full h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.storefrontTheme || "general"}
                onChange={e => setForm({ ...form, storefrontTheme: e.target.value as "general" | "cosmetic" })}
              >
                <option value="general">General (blue layout)</option>
                <option value="cosmetic">Cosmetic (pink beauty layout)</option>
              </select>
              <p className="text-[11px] mt-1" style={{ color: colors.textMuted }}>
                Controls home page layout and default storefront colors. Color overrides on the Colors page still apply.
              </p>
            </div>
            {(
              [
                ["siteName", "Site name"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type="text"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k]}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Default meta description (home page and SEO fallback)
              </label>
              <textarea
                className="w-full min-h-[88px] px-3 py-2 rounded-lg text-sm resize-y"
                style={{ border: `1px solid ${colors.border}` }}
                placeholder="Shown in search results and social previews when a page has no specific description."
                value={form.siteMetaDescription}
                onChange={e => setForm({ ...form, siteMetaDescription: e.target.value })}
              />
            </div>
            {(
              [
                ["scrollingText", "Scrolling text"],
                ["whatsappShareNumber", "WhatsApp / contact number"],
                ["contactEmail", "Contact email (shown in header, footer, contact page)"],
                ["emailUsername", "SMTP username"],
                ["emailPassword", "SMTP password"],
                ["emailFromEmail", "From email"],
                ["emailFromName", "From name"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type={k.toLowerCase().includes("password") ? "password" : "text"}
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k]}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Scrolling text background color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  className="h-10 w-14 p-1 rounded-lg"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={isHexColor(form.scrollingTextBgColor) ? form.scrollingTextBgColor : "#0f172a"}
                  onChange={e => setForm({ ...form, scrollingTextBgColor: e.target.value })}
                />
                <input
                  type="text"
                  className="flex-1 h-10 px-3 rounded-lg text-sm font-mono"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form.scrollingTextBgColor}
                  onChange={e => setForm({ ...form, scrollingTextBgColor: e.target.value })}
                  placeholder="#0f172a"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Contact address (shown in footer and contact page)
              </label>
              <textarea
                className="w-full min-h-[72px] px-3 py-2 rounded-lg text-sm resize-y"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.contactAddress}
                onChange={e => setForm({ ...form, contactAddress: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Map (contact page)
              </label>
              <textarea
                className="w-full min-h-[80px] px-3 py-2 rounded-lg text-sm resize-y font-mono"
                style={{ border: `1px solid ${colors.border}` }}
                placeholder="Google Maps link, embed URL, or iframe HTML"
                value={form.mapUrl}
                onChange={e => setForm({ ...form, mapUrl: e.target.value })}
              />
              <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                Paste a normal Google Maps link (place, directions, or coordinates), an embed URL, or iframe code — the contact page shows a map when Google allows embedding. Short links (maps.app.goo.gl) open in a new tab.
              </p>
            </div>
            {(
              [
                ["facebookUrl", "Facebook URL"],
                ["instagramUrl", "Instagram URL"],
                ["youtubeUrl", "YouTube URL"],
                ["tiktokUrl", "TikTok URL"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type="url"
                  placeholder="https://"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k]}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Free shipping when cart subtotal is at or above (same currency as prices; use 0 to disable)
              </label>
              <input
                type="text"
                inputMode="decimal"
                className="w-full h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.freeShippingAbove}
                onChange={e => setForm({ ...form, freeShippingAbove: e.target.value })}
              />
            </div>
            <div>
              <p className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Site logo (header and footer; optional — falls back to bundled logo)
              </p>
              {form.siteLogo || siteLogoFile ? (
                <img
                  src={siteLogoFile ? URL.createObjectURL(siteLogoFile) : form.siteLogo}
                  alt=""
                  className="max-h-20 rounded-lg mb-3 object-contain bg-white p-2"
                  style={{ border: `1px solid ${colors.border}` }}
                  loading="lazy"
                />
              ) : (
                <p className="text-xs mb-2" style={{ color: colors.textMuted }}>
                  No custom logo yet
                </p>
              )}
              <input type="file" accept="image/*" className="text-xs w-full" onChange={e => setSiteLogoFile(e.target.files?.[0] ?? null)} />
            </div>
            <div>
              <p className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Site favicon (browser tab icon)
              </p>
              {form.siteFavicon || siteFaviconFile ? (
                <img
                  src={siteFaviconFile ? URL.createObjectURL(siteFaviconFile) : form.siteFavicon}
                  alt=""
                  className="max-h-16 w-16 rounded-lg mb-3 object-contain bg-white p-2"
                  style={{ border: `1px solid ${colors.border}` }}
                  loading="lazy"
                />
              ) : (
                <p className="text-xs mb-2" style={{ color: colors.textMuted }}>
                  No custom favicon — browsers use the default
                </p>
              )}
              <input type="file" accept="image/*,.ico" className="text-xs w-full" onChange={e => setSiteFaviconFile(e.target.files?.[0] ?? null)} />
            </div>
            {form.balance != null && (
              <p className="text-xs" style={{ color: colors.textMuted }}>
                Balance (read-only snapshot): {form.balance}
              </p>
            )}
          </div>
        )}

        {activeTab === "Payment QR" && (
          <div className="space-y-6 max-w-2xl">
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Upload QR images shown to customers when they pay by eSewa, Khalti, or bank transfer. Choose files below, then click <strong>Save settings</strong>.
            </p>
            {(
              [
                { key: "esewa" as const, label: "eSewa QR", url: form.esewaQr, file: esewaQrFile, setFile: setEsewaQrFile },
                { key: "khalti" as const, label: "Khalti QR", url: form.khaltiQr, file: khaltiQrFile, setFile: setKhaltiQrFile },
                { key: "bank" as const, label: "Bank QR", url: form.bankQr, file: bankQrFile, setFile: setBankQrFile },
              ] as const
            ).map(row => (
              <div key={row.key} className="rounded-xl p-4" style={{ border: `1px solid ${colors.border}` }}>
                <p className="text-sm font-semibold mb-2" style={{ color: colors.textPrimary }}>
                  {row.label}
                </p>
                {row.url || row.file ? (
                  <img
                    src={row.file ? URL.createObjectURL(row.file) : row.url}
                    alt=""
                    className="max-h-48 rounded-lg mb-3 object-contain bg-white p-2"
                    style={{ border: `1px solid ${colors.border}` }}
                    loading="lazy"
                  />
                ) : (
                  <p className="text-xs mb-2" style={{ color: colors.textMuted }}>
                    No image yet
                  </p>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="text-xs w-full"
                  onChange={e => row.setFile(e.target.files?.[0] ?? null)}
                />
              </div>
            ))}
          </div>
        )}

        {activeTab === "Tracking" && (
          <div className="space-y-4 max-w-3xl">
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Paste the full script tag(s) provided by each platform. These scripts are injected across all storefront pages.
            </p>
            <div className="space-y-3">
              <p className="text-xs font-medium" style={{ color: colors.textPrimary }}>
                Meta catalog feeds (Commerce Manager)
              </p>
              {(
                [
                  ["CSV", metaCatalogExportCsvUrl],
                  ["XML (RSS)", metaCatalogExportXmlUrl],
                ] as const
              ).map(([label, url]) => (
                <div key={label}>
                  <label className="text-xs font-medium mb-1 block" style={{ color: colors.textSecondary }}>
                    {label}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      readOnly
                      className="flex-1 min-w-[240px] h-10 px-3 rounded-lg text-sm font-mono"
                      style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.gray50 }}
                      value={url}
                    />
                    <button
                      type="button"
                      className="h-10 px-3 rounded-lg text-sm font-medium"
                      style={{ border: `1px solid ${colors.border}` }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(url);
                      }}
                    >
                      Copy
                    </button>
                  </div>
                </div>
              ))}
              <p className="text-xs" style={{ color: colors.textMuted }}>
                Use the format your catalog setup expects; both list the same active products.
              </p>
            </div>
            {(
              [
                ["googleAnalyticsScript", "Google Analytics script"],
                ["microsoftClarityScript", "Microsoft Clarity script"],
                ["facebookPixelScript", "Facebook Pixel script"],
                ["chatbotScript", "Chatbot script (all website + client dashboard pages)"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <textarea
                  className="w-full min-h-[140px] px-3 py-2 rounded-lg text-sm resize-y font-mono"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k]}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                  placeholder="<script>...</script>"
                />
              </div>
            ))}
          </div>
        )}

        {activeTab === "EMI" && (
          <div className="space-y-4 max-w-lg">
            <AdminFormToggle
              id="settings-emi-enable"
              alignEnd
              checked={form.emiEnable}
              onCheckedChange={emiEnable => setForm({ ...form, emiEnable })}
              label="Enable EMI"
            />
            {(
              [
                ["emiMinimumAmount", "Minimum amount"],
                ["emiInterestRate", "Interest rate"],
                ["emiProcessingFee", "Processing fee"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type="text"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k]}
                  onChange={e => setForm({ ...form, [k]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Tenure options (months)
              </label>
              <p className="text-xs mb-2" style={{ color: colors.textMuted }}>
                Add each duration customers can choose. Empty rows are ignored when you save.
              </p>
              <div className="space-y-2">
                {form.emiTenureOptions.map((months, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg text-sm"
                      style={{ border: `1px solid ${colors.border}` }}
                      placeholder="e.g. 6"
                      value={months > 0 ? months : ""}
                      onChange={e => {
                        const raw = e.target.value;
                        const next = [...form.emiTenureOptions];
                        if (raw === "") next[idx] = 0;
                        else {
                          const n = parseInt(raw, 10);
                          next[idx] = Number.isNaN(n) ? 0 : Math.max(0, n);
                        }
                        setForm({ ...form, emiTenureOptions: next });
                      }}
                    />
                    <button
                      type="button"
                      className="h-10 px-3 rounded-lg text-xs font-medium flex-shrink-0 transition-colors hover:bg-slate-100"
                      style={{ border: `1px solid ${colors.border}`, color: colors.textSecondary }}
                      onClick={() =>
                        setForm({
                          ...form,
                          emiTenureOptions: form.emiTenureOptions.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="mt-2 h-9 px-4 rounded-lg text-xs font-medium transition-colors hover:bg-slate-50"
                style={{ border: `1px solid ${colors.border}`, color: colors.primary }}
                onClick={() =>
                  setForm({
                    ...form,
                    emiTenureOptions: [...form.emiTenureOptions, 6],
                  })
                }
              >
                Add tenure
              </button>
            </div>
          </div>
        )}

        {activeTab === "Navigation" && (
          <AdminNavEditor value={form.navJson || []} onChange={navJson => setForm({ ...form, navJson })} />
        )}

        {activeTab === "Referral" && (
          <div className="space-y-4 max-w-lg">
            {(
              [
                ["perReferPoint", "Points per referral"],
                ["perOrderPoint", "Points per order"],
                ["perOrderCommission", "Per order commission"],
                ["applyShareLink", "Apply share link"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type={k === "perReferPoint" || k === "perOrderPoint" ? "number" : "text"}
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={form[k] as string | number}
                  onChange={e =>
                    setForm({
                      ...form,
                      [k]:
                        k === "perReferPoint" || k === "perOrderPoint"
                          ? parseInt(e.target.value, 10) || 0
                          : e.target.value,
                    })
                  }
                />
              </div>
            ))}
          </div>
        )}

        {save.isError && <p className="text-sm mt-4" style={{ color: colors.error }}>{(save.error as Error).message}</p>}
        {save.isSuccess && <p className="text-sm mt-4" style={{ color: colors.success }}>Saved.</p>}

        <button
          type="button"
          className="mt-6 h-11 px-8 rounded-lg text-sm font-medium disabled:opacity-50"
          style={{ backgroundColor: colors.primary, color: colors.white }}
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </AdminLayout>
  );
};

export default AdminSettings;
