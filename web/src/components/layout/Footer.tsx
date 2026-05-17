import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Phone, Mail, MapPin, Shield, Truck, CreditCard, HeadphonesIcon } from "lucide-react";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import { formatPrice, numPrice } from "@/lib/formatPrice";
import { StoreSocialLinks } from "@/components/shared/StoreSocialLinks";
import {
  FALLBACK_CONTACT_ADDRESS,
  FALLBACK_CONTACT_EMAIL,
  FALLBACK_CONTACT_PHONE,
  FALLBACK_LOGO_PATH,
  FALLBACK_SITE_NAME,
  type StorefrontPublicSettings,
} from "@/lib/storefrontSettings";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";

type PageRow = { id: number; title: string; slug: string; inFooter?: boolean };
type CategoryRow = { id: number; name: string; slug: string; featured?: boolean };

const Footer = () => {
  const { data: settings } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 120_000,
    retry: false,
  });

  const { data: footerPages = [] } = useQuery({
    queryKey: ["pages", "footer"],
    queryFn: () => apiGet<PageRow[]>("/pages/?footer=1"),
    staleTime: 120_000,
    retry: false,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<CategoryRow[]>("/categories/"),
    staleTime: 120_000,
    retry: false,
  });

  const site = settings?.siteName?.trim() || FALLBACK_SITE_NAME;
  const phone = (settings?.whatsappShareNumber || "").trim() || FALLBACK_CONTACT_PHONE;
  const email = (settings?.contactEmail || "").trim() || FALLBACK_CONTACT_EMAIL;
  const address = (settings?.contactAddress || "").trim() || FALLBACK_CONTACT_ADDRESS;
  const logoSrc = (settings?.siteLogo || "").trim() || FALLBACK_LOGO_PATH;
  const footerLogoInvert = logoSrc === FALLBACK_LOGO_PATH;
  const freeShippingAbove = (() => {
    const raw = settings?.freeShippingAbove;
    if (raw == null || String(raw).trim() === "") return 20000;
    const n = numPrice(String(raw));
    return Number.isFinite(n) ? n : 20000;
  })();
  const freeShippingAboveLabel = formatPrice(freeShippingAbove);

  const { map: featureMap } = useFeatureSettings();
  const quickLinks = useMemo(() => {
    const optional: { to: string; label: string; featureKey?: string }[] = [
      { to: "/emi-calculator", label: "EMI Calculator", featureKey: "emicalculator" },
      { to: "/blog", label: "Blog", featureKey: "blogpost" },
      { to: "/account/recently-viewed", label: "Recently Viewed" },
      ...footerPages.map(p => ({ to: `/page/${p.slug}`, label: p.title })),
    ];
    if (!footerPages.length) {
      optional.push(
        { to: "/contact", label: "Contact", featureKey: "contact" },
        { to: "/page/privacy", label: "Privacy Policy" },
        { to: "/page/terms", label: "Terms & Conditions" },
      );
    }
    return optional
      .filter(link => !link.featureKey || featureIsActive(featureMap, link.featureKey))
      .map(link => ({
        to: link.to,
        label: link.featureKey ? featureLabel(featureMap, link.featureKey, link.label) : link.label,
      }));
  }, [featureMap, footerPages]);

  const footerCats = categories.filter(c => c.featured === true);

  return (
    <footer style={{ backgroundColor: colors.secondary }}>
      <div className="border-b" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
        <div className="max-w-[1280px] mx-auto px-4 py-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: Truck, title: "Free Shipping", desc: `On orders above ${freeShippingAboveLabel}` },
              { icon: Shield, title: "Secure Payment", desc: "100% secure checkout" },
              { icon: CreditCard, title: "Easy EMI", desc: "Flexible payment plans" },
              { icon: HeadphonesIcon, title: "24/7 Support", desc: "Dedicated help center" },
            ].map(badge => (
              <div key={badge.title} className="flex items-center gap-3 p-3 rounded-xl" style={{ backgroundColor: "rgba(255,255,255,0.05)" }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: "rgba(14,165,233,0.15)" }}>
                  <badge.icon size={18} style={{ color: colors.primary }} />
                </div>
                <div>
                  <p className="text-sm font-semibold" style={{ color: colors.white }}>
                    {badge.title}
                  </p>
                  <p className="text-xs" style={{ color: colors.gray400 }}>
                    {badge.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-[1280px] mx-auto px-4 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <img
              src={logoSrc}
              alt={site}
              className={`h-10 mb-4 object-contain object-left ${footerLogoInvert ? "brightness-0 invert" : ""}`}
              loading="lazy"
            />
            <p className="text-sm mb-5 leading-relaxed" style={{ color: colors.gray400 }}>
              Now shop the smart way! Your one-stop shop for all mobile devices and accessories.
            </p>
            <StoreSocialLinks settings={settings ?? {}} size="md" variant="onDarkFooter" />
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: colors.white }}>
              Quick Links
            </h4>
            {quickLinks.map(link => (
              <Link
                key={link.to}
                to={link.to}
                className="block py-1.5 text-sm transition-colors hover:text-pink-400"
                style={{ color: colors.gray400 }}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: colors.white }}>
              Categories
            </h4>
            {footerCats.length ? (
              footerCats.map(cat => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="block py-1.5 text-sm transition-colors hover:text-pink-400"
                  style={{ color: colors.gray400 }}
                >
                  {cat.name}
                </Link>
              ))
            ) : (
              <p className="text-sm" style={{ color: colors.gray500 }}>
                No categories yet.
              </p>
            )}
          </div>

          <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: colors.white }}>
              Contact Us
            </h4>
            <div className="space-y-3 text-sm" style={{ color: colors.gray400 }}>
              <p className="flex items-start gap-2">
                <MapPin size={16} className="mt-0.5 flex-shrink-0" style={{ color: colors.primary }} /> {address}
              </p>
              <p className="flex items-center gap-2">
                <Phone size={16} style={{ color: colors.primary }} /> {phone}
              </p>
              <p className="flex items-center gap-2">
                <Mail size={16} style={{ color: colors.primary }} /> {email}
              </p>
            </div>
          </div>
        </div>

        <div
          className="mt-10 pt-6 flex flex-col md:flex-row items-center justify-between text-xs gap-3"
          style={{ borderTop: `1px solid rgba(255,255,255,0.08)`, color: colors.gray500 }}
        >
          <p>© 2026 {site}. All rights reserved.</p>
          <div className="flex gap-4">
            {["eSewa", "Khalti", "Bank Transfer", "COD"].map(p => (
              <span key={p} className="px-3 py-1 rounded-lg text-xs" style={{ backgroundColor: "rgba(255,255,255,0.05)", color: colors.gray400 }}>
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
