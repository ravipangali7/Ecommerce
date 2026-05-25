import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ArrowRight, Shield, Truck, CreditCard, HeadphonesIcon } from "lucide-react";
import colors from "@/constants/colors";
import type { ProductCardProduct } from "@/components/shared/ProductCard";

export type BannerSlide = { id: number; title: string; image: string; linkUrl: string; subtitle?: string; cta?: string };

export type BlogPost = {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  featuredImage?: string | null;
  featuredImageAlt?: string;
  categoryName?: string;
  publishedAt?: string | null;
  readingTime: number;
};

export type CategoryHome = { id: number; name: string; slug: string; image: string };

export type FlashApi = { id: number; title: string; startTime: string; endTime: string; products: ProductCardProduct[] };

export type FaqPublic = { id: number; question: string; answer: string };

const isExternalUrl = (url: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url.trim());

export const BannerCta = ({
  linkUrl,
  className,
  style,
  children,
}: {
  linkUrl: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) => {
  const target = (linkUrl || "").trim();
  if (!target) return null;
  if (isExternalUrl(target)) {
    return (
      <a href={target} target="_blank" rel="noopener noreferrer" className={className} style={style}>
        {children}
      </a>
    );
  }
  return (
    <Link to={target.startsWith("/") ? target : `/${target}`} className={className} style={style}>
      {children}
    </Link>
  );
};

export const HeroSlider = ({ banners, overlayStyle }: { banners: BannerSlide[]; overlayStyle?: string }) => {
  const [current, setCurrent] = useState(0);
  const len = Math.max(banners.length, 1);
  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => setCurrent(p => (p + 1) % len), 5000);
    return () => clearInterval(timer);
  }, [len, banners.length]);

  const gradient =
    overlayStyle ??
    "linear-gradient(135deg, rgba(15,23,42,0.75) 0%, rgba(15,23,42,0.3) 50%, transparent)";

  if (!banners.length) {
    return (
      <div className="relative w-full h-[200px] md:h-[280px] flex items-center justify-center shadow-banner" style={{ backgroundColor: colors.gray100 }}>
        <p className="text-sm" style={{ color: colors.textMuted }}>
          No banners configured
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[340px] md:h-[520px] overflow-hidden shadow-banner">
      {banners.map((b, i) => {
        const active = i === current;
        return (
          <div
            key={b.id}
            aria-hidden={!active}
            className={`absolute inset-0 transition-opacity duration-700 ${active ? "opacity-100 z-10 pointer-events-auto" : "opacity-0 z-0 pointer-events-none"}`}
          >
            <img src={b.image || "/placeholder.svg"} alt={b.title} className="w-full h-full object-cover" loading="lazy" />
            <div className="absolute inset-0" style={{ background: gradient }} />
            <div className="absolute inset-0 flex items-center">
              <div className="px-6 md:px-16 max-w-lg">
                <h2 className="text-3xl md:text-5xl font-bold mb-3 leading-tight animate-fade-in-up" style={{ color: colors.white }}>
                  {b.title}
                </h2>
                <p className="text-sm md:text-lg mb-6 animate-fade-in-up" style={{ color: colors.gray200, animationDelay: "0.1s" }}>
                  {b.subtitle ?? ""}
                </p>
                <BannerCta
                  linkUrl={b.linkUrl}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-xl text-sm font-semibold shadow-premium-lg transition-all duration-300 hover:scale-105 hover:shadow-lg animate-fade-in-up"
                  style={{ backgroundColor: colors.primary, color: colors.white, animationDelay: "0.2s" }}
                >
                  {b.cta ?? "Shop"} <ArrowRight size={16} />
                </BannerCta>
              </div>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl items-center justify-center transition-all duration-200 hover:scale-110 z-20"
        style={{ backgroundColor: "rgba(255,255,255,0.9)", backdropFilter: "blur(8px)" }}
        onClick={() => setCurrent(p => (p - 1 + len) % len)}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl items-center justify-center transition-all duration-200 hover:scale-110 z-20"
        style={{ backgroundColor: "rgba(255,255,255,0.9)", backdropFilter: "blur(8px)" }}
        onClick={() => setCurrent(p => (p + 1) % len)}
      >
        <ChevronRight size={20} />
      </button>
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex gap-2 z-20">
        {banners.map((_, i) => (
          <button
            key={i}
            type="button"
            className="w-2.5 h-2.5 rounded-full transition-all duration-300"
            style={{
              backgroundColor: i === current ? colors.white : "rgba(255,255,255,0.4)",
              transform: i === current ? "scale(1.3)" : "scale(1)",
            }}
            onClick={() => setCurrent(i)}
          />
        ))}
      </div>
    </div>
  );
};

export const ScrollingBanner = ({ text, bgColor }: { text: string; bgColor: string }) => (
  <div className="overflow-hidden h-9 flex items-center" style={{ backgroundColor: bgColor }}>
    <div className="animate-marquee whitespace-nowrap flex">
      {[...Array(2)].map((_, i) => (
        <span key={i} className="text-xs font-medium mx-8 whitespace-pre" style={{ color: "rgba(255,255,255,0.8)" }}>
          {text}
        </span>
      ))}
    </div>
  </div>
);

export const CountdownTimer = ({ endTime }: { endTime: Date }) => {
  const [timeLeft, setTimeLeft] = useState({ h: 0, m: 0, s: 0 });
  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, endTime.getTime() - Date.now());
      setTimeLeft({
        h: Math.floor(diff / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      });
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [endTime]);

  return (
    <div className="flex gap-2">
      {(
        [
          ["h", timeLeft.h],
          ["m", timeLeft.m],
          ["s", timeLeft.s],
        ] as const
      ).map(([l, v]) => (
        <div key={l} className="flex flex-col items-center">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold" style={{ backgroundColor: colors.primary, color: colors.white }}>
            {String(v).padStart(2, "0")}
          </span>
          <span className="text-[10px] mt-0.5 font-medium" style={{ color: colors.gray400 }}>
            {l === "h" ? "HRS" : l === "m" ? "MIN" : "SEC"}
          </span>
        </div>
      ))}
    </div>
  );
};

export const TrustBadges = ({ freeShippingAboveLabel }: { freeShippingAboveLabel: string }) => (
  <section className="py-8 md:py-10">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        { icon: Truck, title: "Free Shipping", desc: `On orders above ${freeShippingAboveLabel}` },
        { icon: Shield, title: "Genuine Products", desc: "100% authentic guarantee" },
        { icon: CreditCard, title: "Secure Payment", desc: "SSL encrypted checkout" },
        { icon: HeadphonesIcon, title: "24/7 Support", desc: "Dedicated help center" },
      ].map(badge => (
        <div
          key={badge.title}
          className="flex items-center gap-3 p-4 rounded-2xl shadow-premium transition-all duration-300 hover:shadow-premium-lg hover:-translate-y-0.5"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
        >
          <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: colors.primaryLight }}>
            <badge.icon size={20} strokeWidth={1.5} style={{ color: colors.primary }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: colors.textPrimary }}>
              {badge.title}
            </p>
            <p className="text-xs" style={{ color: colors.textMuted }}>
              {badge.desc}
            </p>
          </div>
        </div>
      ))}
    </div>
  </section>
);
