import { useState, useEffect } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import colors from "@/constants/colors";
import { STOREFRONT_THEME_META } from "@/constants/theme_constants";
import { BannerCta, type BannerSlide } from "@/pages/home/homeShared";

const meta = STOREFRONT_THEME_META.cosmetic;

/** Beauty-store hero: soft peach wash, pink typography, product-forward imagery. */
export const CosmeticHeroSlider = ({ banners }: { banners: BannerSlide[] }) => {
  const [current, setCurrent] = useState(0);
  const len = Math.max(banners.length, 1);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => setCurrent(p => (p + 1) % len), 5000);
    return () => clearInterval(timer);
  }, [len, banners.length]);

  if (!banners.length) {
    return (
      <div
        className="relative w-full h-[280px] md:h-[380px] flex items-center justify-center"
        style={{ background: `linear-gradient(135deg, ${meta.pastelPeach} 0%, ${meta.pastelBlush} 100%)` }}
      >
        <p className="text-sm font-medium" style={{ color: colors.textMuted }}>
          No banners configured
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[300px] sm:h-[360px] md:h-[440px] overflow-hidden">
      {banners.map((b, i) => {
        const active = i === current;
        return (
          <div
            key={b.id}
            aria-hidden={!active}
            className={`absolute inset-0 transition-opacity duration-700 ${active ? "opacity-100 z-10" : "opacity-0 z-0"}`}
          >
            <img src={b.image || "/placeholder.svg"} alt={b.title} className="w-full h-full object-cover object-center" loading="lazy" />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(105deg, ${meta.pastelPeach}ee 0%, ${meta.pastelBlush}99 38%, transparent 72%)`,
              }}
            />
            <div className="absolute inset-0 flex items-center">
              <div className="max-w-[1280px] mx-auto w-full px-6 md:px-12">
                <p className="text-[10px] md:text-xs font-semibold uppercase tracking-[0.2em] mb-2 md:mb-3" style={{ color: colors.primary }}>
                  New season
                </p>
                <h2
                  className="text-2xl sm:text-4xl md:text-5xl font-bold mb-2 md:mb-4 leading-[1.15] max-w-xl cosmetic-display-title"
                  style={{ color: colors.textPrimary }}
                >
                  {b.title}
                </h2>
                {b.subtitle && (
                  <p className="text-sm md:text-base mb-5 md:mb-6 max-w-md leading-relaxed" style={{ color: colors.textMuted }}>
                    {b.subtitle}
                  </p>
                )}
                <BannerCta
                  linkUrl={b.linkUrl}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs md:text-sm font-bold uppercase tracking-wider transition-transform hover:scale-[1.02]"
                  style={{ backgroundColor: colors.primary, color: colors.white }}
                >
                  {b.cta ?? "Shop now"} <ArrowRight size={16} />
                </BannerCta>
              </div>
            </div>
          </div>
        );
      })}
      {banners.length > 1 && (
        <>
          <button
            type="button"
            className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full items-center justify-center z-20 cosmetic-hero-control"
            onClick={() => setCurrent(p => (p - 1 + len) % len)}
            aria-label="Previous slide"
          >
            <ChevronLeft size={20} style={{ color: colors.primary }} />
          </button>
          <button
            type="button"
            className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full items-center justify-center z-20 cosmetic-hero-control"
            onClick={() => setCurrent(p => (p + 1) % len)}
            aria-label="Next slide"
          >
            <ChevronRight size={20} style={{ color: colors.primary }} />
          </button>
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-20">
            {banners.map((_, i) => (
              <button
                key={i}
                type="button"
                className="h-2 rounded-full transition-all duration-300"
                style={{
                  width: i === current ? 24 : 8,
                  backgroundColor: i === current ? colors.primary : colors.gray300,
                }}
                onClick={() => setCurrent(i)}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
