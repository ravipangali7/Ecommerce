import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Phone, Mail, Send } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { resolveContactMapDisplay } from "@/lib/contactMap";
import {
  FALLBACK_CONTACT_ADDRESS,
  FALLBACK_CONTACT_EMAIL,
  FALLBACK_CONTACT_PHONE,
  type StorefrontPublicSettings,
} from "@/lib/storefrontSettings";

const ContactPage = () => {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const phone = (settings?.whatsappShareNumber || "").trim() || FALLBACK_CONTACT_PHONE;
  const email = (settings?.contactEmail || "").trim() || FALLBACK_CONTACT_EMAIL;
  const address = (settings?.contactAddress || "").trim() || FALLBACK_CONTACT_ADDRESS;
  const mapDisplay = resolveContactMapDisplay(settings?.mapUrl);

  const submit = async () => {
    setErr("");
    try {
      await apiPost("/contact-messages/", {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setSent(true);
    } catch (e) {
      setErr((e as Error).message || "Failed to send");
    }
  };

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold mb-6" style={{ color: colors.textPrimary }}>
          Contact Us
        </h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="rounded-xl p-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <h2 className="text-lg font-semibold mb-4" style={{ color: colors.textPrimary }}>
              Send us a message
            </h2>
            {sent ? (
              <div className="text-center py-8">
                <p className="text-lg font-medium mb-2" style={{ color: colors.success }}>
                  Message sent!
                </p>
                <p className="text-sm" style={{ color: colors.textSecondary }}>
                  We will get back to you soon.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {err && <p className="text-sm" style={{ color: colors.error }}>{err}</p>}
                {(
                  [
                    { key: "name", label: "Name", type: "text" },
                    { key: "email", label: "Email", type: "email" },
                    { key: "phone", label: "Phone", type: "tel" },
                    { key: "subject", label: "Subject", type: "text" },
                  ] as const
                ).map(f => (
                  <div key={f.key}>
                    <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                      {f.label}
                    </label>
                    <input
                      type={f.type}
                      className="w-full h-10 px-3 rounded-lg text-sm"
                      style={{ border: `1px solid ${colors.border}` }}
                      value={form[f.key]}
                      onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                    />
                  </div>
                ))}
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                    Message
                  </label>
                  <textarea
                    className="w-full min-h-[120px] px-3 py-2 rounded-lg text-sm resize-y"
                    style={{ border: `1px solid ${colors.border}` }}
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    required
                  />
                </div>
                <button
                  type="button"
                  className="h-11 px-6 rounded-lg text-sm font-medium flex items-center gap-2"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                  onClick={submit}
                >
                  <Send size={16} /> Send Message
                </button>
              </div>
            )}
          </div>
          <div>
            <div className="rounded-xl p-6 mb-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <h3 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
                Get in Touch
              </h3>
              <div className="space-y-4 text-sm" style={{ color: colors.textSecondary }}>
                <p className="flex items-start gap-3">
                  <MapPin size={18} className="flex-shrink-0 mt-0.5" style={{ color: colors.primary }} /> {address}
                </p>
                <p className="flex items-center gap-3">
                  <Phone size={18} style={{ color: colors.primary }} /> {phone}
                </p>
                <p className="flex items-center gap-3">
                  <Mail size={18} style={{ color: colors.primary }} /> {email}
                </p>
              </div>
            </div>
            <div
              className="rounded-xl overflow-hidden min-h-[280px] h-[min(40vw,360px)] border"
              style={{ backgroundColor: colors.gray200, borderColor: colors.border }}
            >
              {mapDisplay.kind === "iframe" ? (
                <iframe
                  title="Store location map"
                  src={mapDisplay.src}
                  className="w-full h-full min-h-[280px] border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              ) : mapDisplay.kind === "link" ? (
                <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-sm" style={{ color: colors.textSecondary }}>
                    View our location on the map.
                  </p>
                  <a
                    href={mapDisplay.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center px-5 rounded-lg text-sm font-medium"
                    style={{ backgroundColor: colors.primary, color: colors.white }}
                  >
                    Open map
                  </a>
                </div>
              ) : (
                <div className="w-full h-full min-h-[280px] flex items-center justify-center text-sm px-4 text-center" style={{ color: colors.textMuted }}>
                  Add a map in Admin → Settings → Map (contact page).
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </WebsiteLayout>
  );
};

export default ContactPage;
